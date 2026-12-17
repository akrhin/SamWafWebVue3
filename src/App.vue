<template>
  <t-config-provider :global-config="tdesignLocale">
    <router-view />
    <!-- 升级完成重启后提示（按当前语言渲染富文本更新说明） -->
    <t-dialog
      v-model:visible="showUpgradeResultDialog"
      width="620px"
      :header="t('topNav.update.upgrade_success_title')"
      :confirm-btn="t('topNav.update.confirm_and_reload')"
      :cancel-btn="null"
      @confirm="confirmUpgradeReload"
    >
      <div v-if="upgradeResultVersion" class="upgrade-result-version">
        {{ t('topNav.update.upgrade_success_version', { version: upgradeResultVersion }) }}
      </div>
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-if="upgradeResultHtml" class="release-notes-md" v-html="upgradeResultHtml"></div>
    </t-dialog>
  </t-config-provider>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { DialogPlugin, MessagePlugin } from 'tdesign-vue-next';
import tdesignZhCn from 'tdesign-vue-next/es/locale/zh_CN';
import tdesignEnUs from 'tdesign-vue-next/es/locale/en_US';
import tdesignRuRu from 'tdesign-vue-next/es/locale/ru_RU';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

import websocket from '@/utils/websocket';
import bus from '@/utils/bus';
import { ensureSecSession, currentKeyId, decryptIncoming } from '@/utils/seccrypto';
import { clearLocalStorageExceptPreserved, saveCurrentUrl } from '@/constants';
import { useStatsStore } from '@/store/modules/stats';
import { useNotificationStore } from '@/store/modules/notification';
import { useSettingStore } from '@/store/modules/setting';
import { GetSystemParamsApi } from '@/apis/sysinfo';
import { parseUpgradeResultMessage, renderReleaseNotesHtml } from '@/utils/releaseNotes';

const env = import.meta.env.MODE || 'development';

const statsStore = useStatsStore();
const notificationStore = useNotificationStore();
const router = useRouter();
const { t, locale } = useI18n();

const tdesignLocale = computed(() => {
  const lang = String(locale.value || 'zh_CN');
  if (lang === 'ru_RU') return tdesignRuRu;
  if (lang === 'en_US') return tdesignEnUs;
  return tdesignZhCn;
});

const showUpgradeResultDialog = ref(false);
const upgradeResultVersion = ref('');
const upgradeResultRawNotes = ref('');
const upgradeResultHtml = computed(() =>
  renderReleaseNotesHtml(upgradeResultRawNotes.value, String(locale.value || localStorage.getItem('lang') || 'zh_CN')),
);

function confirmUpgradeReload() {
  showUpgradeResultDialog.value = false;
  window.location.reload();
}

function openLogExportTask(taskId: string) {
  const id = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(taskId) ? taskId : '';
  if (router.currentRoute.value.name === 'WafvisitLog') {
    bus.emit('log-export-open', id);
  } else {
    router.push({ name: 'WafvisitLog', query: { export_task: id || 'tasks' } }).catch(() => {});
  }
}

// WebSocket 断线重连的指数退避参数。
// 后端会主动踢掉写超时(5s)/读超时(90s)的死连接，掉线后固定等 10s 再连的话，
// 这段空窗期内的即时通知(IP封禁、操作结果等)是收不到的——服务端不补发。
// 所以改成 1s 起、每次翻倍、封顶 10s：偶发断开几乎无感，后端真挂了也不会疯狂重试。
const WS_RECONNECT_BASE_DELAY = 1000;
const WS_RECONNECT_MAX_DELAY = 10000;
// 连接活过这个时长才算「连上过」，重连间隔才复位。
// 否则鉴权失败(-999)这类「一连上就被踢」的场景会退化成 1s 一次的死循环。
const WS_STABLE_THRESHOLD = 30000;
// 未登录时的等待间隔：这不是"断线重连"，不该走指数退避，
// 否则登录成功后要干等十几秒才连上。
const WS_TOKEN_WAIT_DELAY = 2000;

let ws: WebSocket | null = null;
// 握手是异步的，期间 ws 还是 null；没有这个标志，两次调用会双双穿过判断各建一条连接
let wsConnecting = false;
let disConnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectDelay = WS_RECONNECT_BASE_DELAY;
let wsOpenedAt = 0;
let wsGeneration = 0;
let tokenWaitTimer: ReturnType<typeof setTimeout> | null = null;
let reloadDialog: ReturnType<typeof DialogPlugin> | null = null;

function getSecurityPath(): string {
  if (window.__SAMWAF_SECURITY_PATH__) return window.__SAMWAF_SECURITY_PATH__;
  try {
    return localStorage.getItem('__samwaf_security_path__') || '';
  } catch {
    return '';
  }
}

// 取当前可用的令牌；取不到或是字面量 null/undefined 都算没有
function currentWsToken(): string {
  try {
    const t = localStorage.getItem('access_token');
    if (!t || t === 'null' || t === 'undefined') return '';
    return t;
  } catch {
    return '';
  }
}

// 未登录期间按固定间隔轻量重试，不发起连接、不动退避间隔
function scheduleTokenWait() {
  if (tokenWaitTimer) return;
  tokenWaitTimer = setTimeout(() => {
    tokenWaitTimer = null;
    initWebSocket();
  }, WS_TOKEN_WAIT_DELAY);
}

async function initWebSocket() {
  if (ws || wsConnecting) return;
  // 没有登录态就不建连接。WebSocket 带不了自定义头，令牌只能放进子协议，
  // 未登录时传空子协议同样连不上，只是白白失败一次并触发重连退避。
  const token = currentWsToken();
  if (!token) {
    scheduleTokenWait();
    return;
  }
  wsConnecting = true;
  try {
    // WebSocket 建连不能带自定义头，会话密钥只能走查询参数；
    // 握手失败(旧后端/网络异常)时 keyid 为空，后端推送回落 legacy 通道。
    await ensureSecSession();
  } finally {
    wsConnecting = false;
  }
  if (ws) return;
  const keyid = currentKeyId();
  const isHttps = window.location.protocol === 'https:';
  const secPath = getSecurityPath();
  let url =
    env === 'development'
      ? `ws://127.0.0.1:26666${secPath}/api/v1/ws`
      : `${isHttps ? 'wss' : 'ws'}://${window.location.host}${secPath}/api/v1/ws`;
  if (keyid) url += `?keyid=${encodeURIComponent(keyid)}`;
  // 代次：本次连接的身份标记。旧连接的事件迟到时靠它识别并丢弃，
  // 否则「已废弃连接的 close 事件」会把 ws（此时已指向新的活连接）置空并再排一次重连，
  // 于是又漏出一条连接——线上就是这样一路裂变出十几条并存连接，
  // 一条广播被同一个页面收 N 次，通知就重复 N 条。
  const gen = ++wsGeneration;
  ws = websocket.useWebSocket(
    url,
    token,
    () => wsOnOpen(gen),
    (e) => wsOnMessage(e, gen),
    () => wsOnClose(gen),
    (e) => wsOnError(e, gen),
    [],
    30000, // 心跳间隔：30秒
    false, // 关闭工具内部重连，统一由 App.vue 控制
  );
}

// 是否为当前连接发来的事件；过期连接的一律忽略
function isCurrentWs(gen: number) {
  return gen === wsGeneration;
}

function wsOnOpen(gen: number) {
  if (!isCurrentWs(gen)) return;
  wsOpenedAt = Date.now();
}

// 统一的重连入口：onerror 与 onclose 都走这里。
// 一次断开通常会先后触发 error 和 close 两个事件，靠 disConnectTimer 去重，
// 避免像以前那样 error 里立刻重连、close 里又排一次，连出两条连接。
function scheduleReconnect(gen: number) {
  if (!isCurrentWs(gen)) return; // 旧连接的迟到事件，不能影响当前连接
  if (disConnectTimer) return;

  // 连接稳定活过一段时间再断，视为偶发掉线，退避间隔复位
  if (wsOpenedAt && Date.now() - wsOpenedAt >= WS_STABLE_THRESHOLD) {
    reconnectDelay = WS_RECONNECT_BASE_DELAY;
  }
  wsOpenedAt = 0;
  // 显式关掉被丢弃的连接：不关的话它在服务端一直活着、继续收广播，
  // 页面里它的监听器也还在，就会把同一条通知重复推进 store。
  // 它迟到的 close 事件会被上面的代次校验挡掉，不会再触发一次重连。
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  ws = null;

  const delay = reconnectDelay;
  console.log(`WebSocket 已断开，${delay}ms 后重连`);
  disConnectTimer = setTimeout(() => {
    disConnectTimer = null;
    initWebSocket();
  }, delay);
  reconnectDelay = Math.min(reconnectDelay * 2, WS_RECONNECT_MAX_DELAY);
}

function wsOnError(e: Event, gen: number) {
  console.log(e, '消息通知错误回调，重新连接');
  scheduleReconnect(gen);
}

function wsOnMessage(e: MessageEvent, gen: number) {
  // 僵尸连接（已被丢弃但服务端还在推）的消息一律丢掉，否则同一条通知会重复入库
  if (!isCurrentWs(gen)) return;
  if (e.data === 'pong') {
    return;
  }
  const wsData = JSON.parse(e.data);
  if (wsData.msg_code === '200') {
    const tmpSrcContent = decryptIncoming(wsData.msg_data);
    const msgData = JSON.parse(tmpSrcContent);
    wsData.msg_data = msgData;
    if (wsData.msg_cmd_type === 'RELOAD_PAGE') {
      if (reloadDialog) {
        reloadDialog.hide();
        reloadDialog = null;
      }
      const parsed = parseUpgradeResultMessage(wsData.msg_data);
      upgradeResultVersion.value = parsed.version;
      upgradeResultRawNotes.value = parsed.releaseNotes;
      showUpgradeResultDialog.value = true;
      return;
    }
    if (wsData.msg_cmd_type === 'LOG_EXPORT_READY') {
      const attach = wsData.msg_data?.message_attach;
      const taskId = attach && typeof attach.task_id === 'string' ? attach.task_id : '';
      const dialog = DialogPlugin.confirm({
        header: t('logExport.title'),
        body: t('logExport.readyNotice'),
        confirmBtn: t('logExport.detail'),
        cancelBtn: t('common.cancel'),
        onConfirm: () => {
          dialog.destroy();
          openLogExportTask(taskId);
        },
        onClose: () => dialog.destroy(),
      });
      return;
    }
    if (wsData.msg_cmd_type === 'DOWNLOAD_LOG') {
      MessagePlugin.warning(t('logExport.oldNotice'));
      return;
    }
    if (wsData.msg_cmd_type === 'SystemStats') {
      // 将统计信息传递给stats store
      if (wsData.msg_data.message_attach) {
        statsStore.addStatsData(wsData.msg_data.message_attach);
      }
      return;
    }
    if (wsData.msg_cmd_type === 'HostGuard') {
      // 主机防爆破封禁：只广播事件，由「远程防爆破」页面自行决定要不要刷新。
      // 不在这里弹通知——IP封禁本来就已经走 Info 通道发过一次了，
      // 再弹一次用户会看到两条一样的消息。
      bus.emit('hostguard-ban', wsData.msg_data.message_attach);
      return;
    }
    notificationStore.addMsgData(wsData.msg_data);
  } else if (wsData.msg_code === '-999') {
    // 保存当前访问的URL
    saveCurrentUrl();
    clearLocalStorageExceptPreserved();
    console.log('鉴权失败');
  }
}

function wsOnClose(gen: number) {
  // 意外关闭之后重新连接（间隔按指数退避，见 scheduleReconnect）
  scheduleReconnect(gen);
}

onMounted(() => {
  // 应用本地保存的页面配置（暗黑模式/主题色）
  useSettingStore().initTheme();
  initWebSocket();
  // 拉取系统参数并缓存应急入口路径，供 utils/request.ts 的「请求超时」通知里的「应急恢复」使用。
  // 提前缓存（登录后即取），确保后端变慢/超时时也能拿到路径。
  if (localStorage.getItem('access_token')) {
    GetSystemParamsApi()
      .then((res: any) => {
        if (res?.code === 0) {
          try {
            localStorage.setItem('__samwaf_emergency_path__', res.data?.emergency_path || '');
          } catch (e) { /* ignore */ }
        }
      })
      .catch(() => { /* 静默失败，不影响主流程 */ });
  }
});
</script>

<style>
.upgrade-result-version {
  font-weight: 600;
  margin-bottom: 10px;
  color: var(--td-text-color-primary);
}
.release-notes-md {
  margin-top: 8px;
  max-height: min(360px, 45vh);
  overflow-y: auto;
  padding: 10px 14px;
  background: var(--td-bg-color-secondarycontainer);
  border: 1px solid var(--td-component-border);
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--td-text-color-primary);
  word-break: break-word;
}
.release-notes-md h3,
.release-notes-md h4 {
  margin: 10px 0 6px;
  font-size: 14px;
  font-weight: 600;
}
.release-notes-md h3:first-child,
.release-notes-md h4:first-child {
  margin-top: 0;
}
.release-notes-md p {
  margin: 6px 0;
}
.release-notes-md ul,
.release-notes-md ol {
  margin: 6px 0;
  padding-left: 20px;
}
.release-notes-md li {
  margin: 3px 0;
}
.release-notes-md blockquote {
  margin: 6px 0;
  padding: 6px 10px;
  border-left: 3px solid var(--td-brand-color);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
}
.release-notes-md code {
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--td-bg-color-component);
  font-size: 12px;
}
</style>
