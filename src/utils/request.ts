import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { API_HOST } from '@/config/host';
import router from '@/router';
import { AesDecrypt, AesEncrypt } from '@/utils/crypto';
import {
  ensureSecSession,
  currentKeyId,
  secEncrypt,
  secDecrypt,
  isSecPayload,
  resetSecSession,
} from '@/utils/seccrypto';
import { clearLocalStorageExceptPreserved, saveCurrentUrl } from '@/constants';
import { getRequestTimeout, DEFAULT_REQUEST_TIMEOUT } from '@/config/requestTimeout';
import { h } from 'vue';
import { NotifyPlugin, DialogPlugin, MessagePlugin, Button as TButton } from 'tdesign-vue-next';
import { pushLocalNotice, resetLocalNoticeOnLogout } from '@/utils/localnotice';
import i18n, { backendLang } from '@/i18n';

const t = (key: string, params?: Record<string, unknown>) => (i18n.global as unknown as { t: (k: string, p?: Record<string, unknown>) => string }).t(key, params || {});

// 扩展 axios 配置：请求失败要不要弹提示由这两个标记（连同请求方法）决定，
// 见 SamWafTechDoc/开发规则规范/2026-08-28-前端全局提示与铃铛消息.md
declare module 'axios' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface AxiosRequestConfig {
    /** 强制当作后台请求：失败只进小铃铛，不弹通知 */
    background?: boolean;
    /** 强制当作前台请求：失败照常弹通知（GET 默认不弹时用它覆盖） */
    foreground?: boolean;
    /** 路由切换时保留该请求不被自动取消 */
    keepOnRouteChange?: boolean;
  }
}

// 路由切换时可自动中止的只读请求取消令牌集合，避免慢查询占满浏览器 HTTP/1.1 并发槽位
const ROUTE_CANCEL_REASON = '__SAMWAF_ROUTE_CHANGE_CANCEL__';
const pendingReadCancelSources = new Set<any>();

// 仅对可能扫描大库（统计聚合/日志列表/数据分析）的重只读接口启用路由切换自动取消，
// 避免误伤轻量配置/监控页在 <keep-alive> 下的表单初始化与 loading 状态。
const HEAVY_CANCELLABLE_PATHS = [
  'wafstatsumday',
  'wafstatsumdayrange',
  'wafstatsumdaytopiprange',
  'wafstatsiteoverview',
  'wafstatsitedetail',
  'waflog/attack/list',
  'analysis/',
];

function isCancellableReadRequest(cfg: any): boolean {
  if (!cfg || cfg.keepOnRouteChange === true || cfg.signal || cfg.cancelToken) return false;
  const url = String(cfg.url || '').toLowerCase();
  return HEAVY_CANCELLABLE_PATHS.some((p) => url.includes(p));
}

export function cancelPendingReadRequests(): void {
  if (pendingReadCancelSources.size === 0) return;
  const sources = Array.from(pendingReadCancelSources);
  pendingReadCancelSources.clear();
  sources.forEach((source) => {
    try {
      source.cancel(ROUTE_CANCEL_REASON);
    } catch (e) {
      /* ignore */
    }
  });
}

// 连接失败(网络/跨域)提示：每次页面加载最多提示一次，避免刷屏
let netErrNotified = false;

// 页面自动发起的请求（轮询、进页面就跑的检查）失败时不弹通知，只进小铃铛：
// 无外网环境下这类请求会持续失败，弹出来就是一条条把右侧堆满。
// 用户亲手点出来的请求仍然弹，但改为自动消失并按同一窗口节流。
// 详见 SamWafTechDoc/开发规则规范/2026-08-28-前端全局提示与铃铛消息.md
const TIMEOUT_NOTIFY_DURATION = 10000;
// 「无法连接后端」信息量更大（带解决办法入口），给长一点，但同样会自己消失
const NETERR_NOTIFY_DURATION = 15000;
// 连续超时的计数窗口：超过这个间隔没再超时就重新从 1 数起
const TIMEOUT_COUNT_WINDOW = 60000;
let lastTimeoutNotifyAt = 0;
let lastTimeoutAt = 0;
let timeoutCount = 0;

// 判断一个失败要不要弹出来打扰用户。
//
// 全站有几百个请求，靠逐个打 background 标记必然漏（页面 mounted 里的列表加载最典型），
// 所以改成按语义给默认值：
//   GET / HEAD  —— 读取展示类，失败了页面自己会是空状态，弹卡片只会糊屏 → 只进铃铛
//   POST 等写操作 —— 用户提交了东西，必须让他知道没成功 → 弹
// 需要反过来的地方用 background / foreground 显式覆盖。
function isBackgroundRequest(cfg: any): boolean {
  if (!cfg) return true;
  if (cfg.background === true) return true;
  if (cfg.foreground === true) return false;
  const method = String(cfg.method || 'get').toLowerCase();
  return method === 'get' || method === 'head';
}

// 弹出"解决办法"详情对话框（内容较长，用对话框保证完整可读，不被通知截断）
function showNetErrDetail(origin: string) {
  let dialog: any;
  dialog = DialogPlugin.alert({
    header: t('request.neterr_title'),
    body: t('request.neterr_body', { origin }),
    confirmBtn: t('request.neterr_confirm'),
    onConfirm: () => dialog.hide(),
  });
}

// 超时后“重试”：重新发起同一请求（请求拦截器会刷新 X-Request-Time/X-Request-Id，不会触发防重放）。
// 仅重发这一条请求，不刷新整页，避免丢失表单等状态。
function retryTimedOutRequest(config: any) {
  if (!config) return;
  instance
    .request(config)
    .then(() => MessagePlugin.success(t('request.retry_success')))
    .catch(() => { /* 再次失败会由拦截器再次提示，无需重复处理 */ });
}

// 应急恢复入口：仅在后端配置了应急入口（App.vue 启动时拉取并缓存到 localStorage）时可用。
function getEmergencyPath(): string {
  try {
    return localStorage.getItem('__samwaf_emergency_path__') || '';
  } catch (e) {
    return '';
  }
}
function showEmergencyRecovery() {
  const path = getEmergencyPath();
  if (!path) {
    MessagePlugin.warning(t('request.emergency_disabled'));
    return;
  }
  let dialog: any;
  dialog = DialogPlugin.confirm({
    header: t('request.emergency_title'),
    body: t('request.emergency_body'),
    confirmBtn: t('request.emergency_confirm'),
    cancelBtn: t('request.emergency_cancel'),
    onConfirm: () => {
      window.location.href = path + '?back=' + encodeURIComponent(window.location.href);
      dialog.hide();
    },
    onCancel: () => dialog.hide(),
  });
}

export const CODE = {
  REQUEST_SUCCESS: 0,
  AUTH_FAILURE: -999,
  NEED_OTP_CODE: -2,
  NEED_BIND_2FA: -3,
  NEED_CHANGE_PWD: -4,
  NEED_REHANDSHAKE: -5,
  // 后端存储本次不可用：登录状态没问题，保留登录态稍后重试，不能当鉴权失败处理
  BACKEND_UNAVAILABLE: -6,
} as const;

// 首屏会并发十来个请求，后端不可用时会一起回来，同类提示只保留一条
let lastBackendUnavailableAt = 0;

/** 后端统一响应结构（data 在拦截器内已解密并反序列化） */
export interface ApiResponse<T = any> {
  code: number;
  msg: string;
  data: T;
}

const instance = axios.create({
  baseURL: API_HOST,
  // 不在此写死超时：改到请求拦截器里按 localStorage 动态取（getRequestTimeout），
  // 这样"设置抽屉-常规设置"改完立即生效，无需刷新；单条请求也可自带更长超时（如 AI 生成）。
  timeout: 0,
  withCredentials: true,
  transformRequest: [
    (data) => {
      // 请求体加密：有会话密钥走 v2(swt2)，否则回落 legacy。
      // 握手已在请求拦截器里完成，这里是同步的（tweetnacl 无异步接口）。
      if (data && typeof data === 'object') {
        const plain = JSON.stringify(data);
        return secEncrypt(plain) ?? AesEncrypt(plain);
      }
      return data;
    },
  ],
});

instance.interceptors.request.use(async (config: any) => {
  // 先确保本标签页有可用的会话密钥；握手失败(旧后端没有该接口等)就回落 legacy 通道。
  // 放在拦截器里 await，后面的 transformRequest 才能同步拿到密钥。
  await ensureSecSession();
  const keyId = currentKeyId();
  if (keyId) {
    config.headers['X-Sec-Ver'] = '2';
    config.headers['X-Key-Id'] = keyId;
  }
  // 留一份未加密的报文：会话密钥失效需要重发时，得用新密钥重新加密，
  // 而 config.data 此刻之后就会被 transformRequest 换成密文字符串。
  if (config.__rawData === undefined) config.__rawData = config.data;

  const token = localStorage.getItem('access_token') || '';
  if (token) {
    config.headers['X-Token'] = token;
  }
  // 后端按 X-Lang 本地化响应（NormalizeLang 支持 zh_CN/en_US/ru_RU）
  config.headers['X-Lang'] = backendLang(i18n.global.locale.value);
  // 防重放校验所需的时间戳与请求唯一标识
  config.headers['X-Request-Time'] = Math.floor(Date.now() / 1000).toString();
  config.headers['X-Request-Id'] = uuidv4();
  // 未显式指定超时的请求，按当前 localStorage 配置动态套用（0/未设都视为未指定）；
  // 单条请求自带的超时（如 AI 生成的长超时）保持不变。
  if (!config.timeout) {
    config.timeout = getRequestTimeout();
  }
  if (isCancellableReadRequest(config)) {
    const source = axios.CancelToken.source();
    config.cancelToken = source.token;
    config.__routeCancelSource = source;
    pendingReadCancelSources.add(source);
  }
  return config;
});

instance.interceptors.response.use(
  (response) => {
    const respCfg: any = response && response.config;
    if (respCfg && respCfg.__routeCancelSource) {
      pendingReadCancelSources.delete(respCfg.__routeCancelSource);
    }
    const data = response.data as ApiResponse;
    if (data.code === CODE.REQUEST_SUCCESS) {
      if (typeof data.data === 'string' && data.data !== '') {
        // v2 报文优先；服务端会话失效时会回落 legacy，这里同样兜底解一次
        const plain = secDecrypt(data.data);
        if (plain === null) {
          if (isSecPayload(data.data)) {
            // 是 v2 报文但本地解不开(keyid 对不上)：丢掉密钥下次重新握手
            resetSecSession();
            return data as any;
          }
          data.data = JSON.parse(AesDecrypt(data.data));
        } else {
          data.data = JSON.parse(plain);
        }
      }
      return data as any;
    }
    if (data.code === CODE.NEED_REHANDSHAKE) {
      // 服务端没有本次会话密钥(多为重启或过期)：重新握手后重发这一条请求。
      // 只重试一次——握手完还是 -5 说明是服务端侧的问题，再重发只会转圈。
      const cfg: any = response.config || {};
      if (!cfg.__secRetried) {
        cfg.__secRetried = true;
        cfg.data = cfg.__rawData;
        resetSecSession();
        return ensureSecSession().then(() => instance.request(cfg)) as any;
      }
    }
    if (data.code === CODE.AUTH_FAILURE) {
      // 保存当前页面以便重新登录后回跳，并清理登录态（保留语言等白名单项）
      saveCurrentUrl();
      clearLocalStorageExceptPreserved();
      // 并发请求会一起返回「令牌过期」，人已经被踢回登录页，这些回声没有信息量：
      // 清掉已投递的本地提示，并在短窗口内丢弃后到的同类（见 messageguard）。
      // 但「为什么被踢出来」要留一条，由登录页在表单上方显示一次。
      resetLocalNoticeOnLogout('auth');
      router.replace({ path: '/login' });
    } else if (data.code === CODE.NEED_BIND_2FA) {
      router.replace({ path: '/account/otp' });
    } else if (data.code === CODE.BACKEND_UNAVAILABLE) {
      // 登录态不受影响：不保存返回地址、不清本地存储、不跳登录页
      const now = Date.now();
      if (now - lastBackendUnavailableAt > 3000) {
        lastBackendUnavailableAt = now;
        MessagePlugin.warning(data.msg || t('request.backend_unavailable'));
      }
    } else if (data.code === CODE.NEED_CHANGE_PWD) {
      // 服务端强制改密门：令牌未改密即访问其他接口时触发，引导回登录重新进入强制改密流程
      saveCurrentUrl();
      clearLocalStorageExceptPreserved();
      resetLocalNoticeOnLogout();
      router.replace({ path: '/login' });
    }
    return data as any;
  },
  (err) => {
    const errCfg: any = err && err.config;
    if (errCfg && errCfg.__routeCancelSource) {
      pendingReadCancelSources.delete(errCfg.__routeCancelSource);
    }
    if (axios.isCancel(err) && err.message === ROUTE_CANCEL_REASON) {
      // 路由切换主动中止重查询：必须 reject 让 <keep-alive> 页面的 .finally() 正常关闭 loading，且拦截器不弹任何提示
      return Promise.reject(err);
    }
    // 调用方主动取消（如弹窗关闭中止健康测试）：不是故障，直接透传不弹任何提示
    if (axios.isCancel(err)) return Promise.reject(err);
    // 超时：后端“可达但响应过慢”（或网络慢），并非连不上/跨域。axios 超时表现为 code=ECONNABORTED 且无 response，
    // 若不单独处理会落入下面的「无法连接后端(CORS)」分支造成误导。这里单独提示（含超时秒数）并提供“重试”。
    const isTimeout =
      err.code === 'ECONNABORTED' ||
      (typeof err.message === 'string' && err.message.indexOf('timeout') !== -1);
    if (isTimeout) {
      try {
        const seconds = Math.round((((err.config && err.config.timeout) || DEFAULT_REQUEST_TIMEOUT)) / 1000);
        const cfg = err.config;
        // 无论前台后台都在铃铛里留一条，用户手滑关掉通知后仍能回看
        pushLocalNotice(t('request.timeout_notice', { url: (cfg && cfg.url) || '', seconds }));
        // 后台请求到此为止，不弹通知
        if (isBackgroundRequest(cfg)) {
          return Promise.reject(err);
        }
        const now = Date.now();
        timeoutCount = now - lastTimeoutAt > TIMEOUT_COUNT_WINDOW ? 1 : timeoutCount + 1;
        lastTimeoutAt = now;
        // 上一条通知还在屏幕上就不再弹，避免连点/并发请求堆成一列
        if (now - lastTimeoutNotifyAt < TIMEOUT_NOTIFY_DURATION) {
          return Promise.reject(err);
        }
        lastTimeoutNotifyAt = now;
        const repeatTip = timeoutCount > 1 ? t('request.timeout_repeat', { count: timeoutCount }) : '';
        {
          NotifyPlugin.warning({
            title: t('request.timeout_title'),
            content: t('request.timeout_content', { seconds, repeat: repeatTip }),
            footer: () => {
              const hasEmergency = !!getEmergencyPath();
              return h(
                'div',
                { style: 'display:flex;gap:8px;justify-content:flex-end' },
                [
                  h(
                    TButton,
                    {
                      theme: 'primary',
                      variant: 'base',
                      size: 'small',
                      onClick: () => retryTimedOutRequest(cfg),
                    },
                    () => t('request.retry'),
                  ),
                  hasEmergency
                    ? h(
                        TButton,
                        {
                          theme: 'default',
                          variant: 'outline',
                          size: 'small',
                          onClick: () => showEmergencyRecovery(),
                        },
                        () => t('request.emergency'),
                      )
                    : null,
                ],
              );
            },
            duration: TIMEOUT_NOTIFY_DURATION,
            closeBtn: true,
          });
        }
      } catch (e) { /* ignore */ }
      return Promise.reject(err);
    }
    // 无响应(网络失败/跨域被拦截)：明确告知改哪个 yml 字段、填什么值。回环/本机应被后端始终放行，
    // 故非回环来源无响应大概率是 CORS 被拦。超时已在上方 return，不会走到这里。
    if (err.code === 'ERR_NETWORK' || !err.response || err.response.status === 0) {
      try {
        pushLocalNotice(t('request.neterr_notice', { url: (err.config && err.config.url) || '' }));
        if (isBackgroundRequest(err.config)) {
          return Promise.reject(err);
        }
        if (!netErrNotified) {
          netErrNotified = true;
          const origin = window.location.origin || '';
          NotifyPlugin.error({
            title: t('request.neterr_toast_title'),
            content: t('request.neterr_toast_content'),
            footer: () =>
              h(
                TButton,
                {
                  theme: 'primary',
                  variant: 'base',
                  size: 'small',
                  onClick: () => showNetErrDetail(origin),
                },
                () => t('request.neterr_view_solution'),
              ),
            duration: NETERR_NOTIFY_DURATION,
            closeBtn: true,
          });
        }
      } catch (e) { /* ignore */ }
    }
    return Promise.reject(err);
  },
);

/** 业务请求统一入口：返回值为已解密的 ApiResponse */
export default function request<T = any>(config: Parameters<typeof instance.request>[0]): Promise<ApiResponse<T>> {
  return instance.request(config) as unknown as Promise<ApiResponse<T>>;
}
