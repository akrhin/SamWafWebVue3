<template>
  <div class="in-coder-panel">
    <codemirror
      v-model="code"
      :style="{ height: '220px', width: '100%' }"
      :autofocus="false"
      :indent-with-tab="true"
      :tab-size="4"
      :extensions="extensions"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Codemirror } from 'vue-codemirror';
import { basicSetup } from 'codemirror';
import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';

// ============ SamWaf 规则自动补全词库（中英双语） ============
// 与规则编辑页的字段/函数保持一致，用户写规则时按 . 或 Ctrl+空格即可弹出提示，无需记忆。
// 每一项: text=插入的代码；dispZh/dispEn/dispRu=下拉显示名(缺省用 text)；zh/en/ru=解释；textEn/textRu=非中文插入示例。
type VocabItem = {
  text: string;
  dispZh?: string;
  dispEn?: string;
  dispRu?: string;
  zh?: string;
  en?: string;
  ru?: string;
  textEn?: string;
  textRu?: string;
};

// MF.<字段> —— 当前请求的信息
const MF_FIELDS: VocabItem[] = [
  { text: 'HOST', zh: '请求域名', en: 'Request host', ru: 'Домен запроса' },
  { text: 'URL', zh: '请求地址(含路径)', en: 'Request URL (with path)', ru: 'URL запроса (с путём)' },
  { text: 'REFERER', zh: '来源页 Referer', en: 'Referer header', ru: 'Заголовок Referer' },
  { text: 'USER_AGENT', zh: '浏览器标识 UA', en: 'User-Agent', ru: 'User-Agent браузера' },
  { text: 'METHOD', zh: '请求方法 GET/POST...', en: 'HTTP method GET/POST...', ru: 'HTTP-метод GET/POST...' },
  { text: 'COOKIES', zh: '请求 Cookie', en: 'Request cookies', ru: 'Cookie запроса' },
  { text: 'BODY', zh: '请求体内容', en: 'Request body', ru: 'Тело запроса' },
  { text: 'PORT', zh: '访问端口(数值)', en: 'Port (number)', ru: 'Порт (число)' },
  { text: 'SRC_IP', zh: '访客来源IP', en: 'Client source IP', ru: 'IP-адрес клиента' },
  { text: 'COUNTRY', zh: '国家(如 中国)', en: 'Country (e.g. China)', ru: 'Страна (например, Китай)' },
  { text: 'PROVINCE', zh: '省份', en: 'Province', ru: 'Регион' },
  { text: 'CITY', zh: '城市', en: 'City', ru: 'Город' },
];
// MF 上的方法
const MF_METHODS: VocabItem[] = [
  { text: 'GetHeaderValue("")', dispZh: 'GetHeaderValue(头名)', dispEn: 'GetHeaderValue(name)', dispRu: 'GetHeaderValue(имя)', zh: '取指定请求头的值', en: 'Get a request header value', ru: 'Получить значение указанного заголовка запроса' },
  { text: 'GetIPFailureCount(5)', dispZh: 'GetIPFailureCount(分钟)', dispEn: 'GetIPFailureCount(minutes)', dispRu: 'GetIPFailureCount(минуты)', zh: '近N分钟内该IP失败次数', en: 'IP failure count in last N minutes', ru: 'Число ошибок IP за последние N минут' },
  { text: 'IsSafeBot()', zh: '是否搜索引擎等安全爬虫', en: 'Is a known safe bot (search engine)', ru: 'Безопасный поисковый робот (например, поисковые системы)' },
];
// 字符串字段(如 MF.URL)上的方法
const STR_METHODS: VocabItem[] = [
  { text: 'Contains("")', dispZh: 'Contains(子串)', dispEn: 'Contains(substr)', dispRu: 'Contains(подстрока)', zh: '包含指定子串', en: 'Contains substring', ru: 'Содержит указанную подстроку' },
  { text: 'HasPrefix("")', dispZh: 'HasPrefix(前缀)', dispEn: 'HasPrefix(prefix)', dispRu: 'HasPrefix(префикс)', zh: '以指定前缀开头', en: 'Starts with prefix', ru: 'Начинается с указанного префикса' },
  { text: 'HasSuffix("")', dispZh: 'HasSuffix(后缀)', dispEn: 'HasSuffix(suffix)', dispRu: 'HasSuffix(суффикс)', zh: '以指定后缀结尾', en: 'Ends with suffix', ru: 'Заканчивается указанным суффиксом' },
];
// RF.<函数> —— 规则函数与命中动作（动作用在 then 里，必须以分号结尾，grule 语法要求）
const RF_FUNCS: VocabItem[] = [
  { text: 'Deny();', dispZh: 'Deny()', dispEn: 'Deny()', dispRu: 'Deny()', zh: '动作：命中即拦截(默认)', en: 'Action: block on match (default)', ru: 'Действие: блокировать при совпадении (по умолчанию)' },
  { text: 'Drop();', dispZh: 'Drop()', dispEn: 'Drop()', dispRu: 'Drop()', zh: '动作：直接断开连接(444，不返回响应；H2/H3 降级 403)', en: 'Action: drop connection immediately (444, no response; H2/H3 falls back to 403)', ru: 'Действие: немедленно разорвать соединение (444, без ответа; H2/H3 — резервный 403)' },
  { text: 'Allow();', dispZh: 'Allow()', dispEn: 'Allow()', dispRu: 'Allow()', zh: '动作：放行(后续检测照常)', en: 'Action: allow (later checks still run)', ru: 'Действие: пропустить (последующие проверки продолжаются)' },
  { text: 'Allow("CC");', dispZh: 'Allow(模块...)', dispEn: 'Allow(modules...)', dispRu: 'Allow(модули...)', zh: '动作：放行并跳过指定检测(CC/AI/SQLI...)', en: 'Action: allow and skip given checks', ru: 'Действие: пропустить и отключить указанные проверки (CC/AI/SQLI...)' },
  { text: 'AllowAll();', dispZh: 'AllowAll()', dispEn: 'AllowAll()', dispRu: 'AllowAll()', zh: '动作：放行并跳过后续所有检测', en: 'Action: allow and skip all later checks', ru: 'Действие: пропустить и отключить все последующие проверки' },
  { text: 'Log();', dispZh: 'Log()', dispEn: 'Log()', dispRu: 'Log()', zh: '动作：仅记录不拦截', en: 'Action: log only, do not block', ru: 'Действие: только записать в журнал, не блокировать' },
  { text: 'Ban(10);', dispZh: 'Ban(分钟)', dispEn: 'Ban(minutes)', dispRu: 'Ban(минуты)', zh: '动作：拦截并临时封禁该IP，无需单独开启', en: 'Action: block and temporarily ban this IP; no separate switch required', ru: 'Действие: блокировать и временно заблокировать IP; отдельный переключатель не нужен' },
  { text: 'IsPrivateIP(MF.SRC_IP) == false', dispZh: 'IsPrivateIP(ip)', dispEn: 'IsPrivateIP(ip)', dispRu: 'IsPrivateIP(ip)', zh: '是否为内网/回环/保留IP（按地区拦截建议配合 == false 排除内网）', en: 'Whether IP is private/loopback/reserved (use == false with geo-blocking)', ru: 'Является ли IP внутренним/loopback/зарезервированным (для геоблокировки используйте == false, чтобы исключить внутренние сети)' },
  { text: 'IPInRange(MF.SRC_IP, "", "")', dispZh: 'IPInRange(ip,起,止)', dispEn: 'IPInRange(ip,start,end)', dispRu: 'IPInRange(ip,начало,конец)', zh: 'IP是否在起止区间内', en: 'IP within start-end range', ru: 'Находится ли IP в диапазоне от начало до конец' },
  { text: 'IPInRanges(MF.SRC_IP, "")', dispZh: 'IPInRanges(ip,区间...)', dispEn: 'IPInRanges(ip,ranges...)', dispRu: 'IPInRanges(ip,диапазоны...)', zh: 'IP是否在多个区间/CIDR之一', en: 'IP in any range/CIDR', ru: 'Находится ли IP в любом из диапазонов/CIDR' },
  { text: 'IPInCIDR(MF.SRC_IP, "")', dispZh: 'IPInCIDR(ip,cidr)', dispEn: 'IPInCIDR(ip,cidr)', dispRu: 'IPInCIDR(ip,cidr)', zh: 'IP是否在CIDR网段内', en: 'IP within CIDR', ru: 'Находится ли IP в CIDR-подсети' },
  { text: 'IPEquals(MF.SRC_IP, "")', dispZh: 'IPEquals(ip1,ip2)', dispEn: 'IPEquals(ip1,ip2)', dispRu: 'IPEquals(ip1,ip2)', zh: '两个IP是否相等', en: 'Two IPs equal', ru: 'Равны ли два IP' },
  { text: 'In(MF.METHOD, "")', dispZh: 'In(值,列表...)', dispEn: 'In(value,list...)', dispRu: 'In(значение,список...)', zh: '值是否等于列表中任意一个', en: 'Value in list', ru: 'Равно ли значение любому элементу списка' },
  { text: 'InIgnoreCase(MF.METHOD, "")', dispZh: 'InIgnoreCase(值,列表...)', dispEn: 'InIgnoreCase(value,list...)', dispRu: 'InIgnoreCase(значение,список...)', zh: '同 In，忽略大小写', en: 'In, case-insensitive', ru: 'Как In, без учёта регистра' },
  { text: 'ContainsAny(MF.URL, "")', dispZh: 'ContainsAny(串,子串...)', dispEn: 'ContainsAny(str,subs...)', dispRu: 'ContainsAny(строка,подстроки...)', zh: '包含任意一个子串', en: 'Contains any substring', ru: 'Содержит любую из подстрок' },
  { text: 'ContainsAnyIgnoreCase(MF.USER_AGENT, "")', dispZh: 'ContainsAnyIgnoreCase(串,子串...)', dispEn: 'ContainsAnyIgnoreCase(str,subs...)', dispRu: 'ContainsAnyIgnoreCase(строка,подстроки...)', zh: '包含任意一个(忽略大小写)', en: 'Contains any, case-insensitive', ru: 'Содержит любую из подстрок без учёта регистра' },
  { text: 'ContainsAll(MF.URL, "")', dispZh: 'ContainsAll(串,子串...)', dispEn: 'ContainsAll(str,subs...)', dispRu: 'ContainsAll(строка,подстроки...)', zh: '同时包含全部子串', en: 'Contains all substrings', ru: 'Содержит все подстроки одновременно' },
  { text: 'StartsWithAny(MF.URL, "")', dispZh: 'StartsWithAny(串,前缀...)', dispEn: 'StartsWithAny(str,prefixes...)', dispRu: 'StartsWithAny(строка,префиксы...)', zh: '以任意一个前缀开头', en: 'Starts with any prefix', ru: 'Начинается с любого из префиксов' },
  { text: 'EndsWithAny(MF.URL, "")', dispZh: 'EndsWithAny(串,后缀...)', dispEn: 'EndsWithAny(str,suffixes...)', dispRu: 'EndsWithAny(строка,суффиксы...)', zh: '以任意一个后缀结尾', en: 'Ends with any suffix', ru: 'Заканчивается любым из суффиксов' },
  { text: 'IntInRange(MF.PORT, 0, 0)', dispZh: 'IntInRange(数,min,max)', dispEn: 'IntInRange(n,min,max)', dispRu: 'IntInRange(число,min,max)', zh: '整数是否在区间内', en: 'Integer within range', ru: 'Целое число находится в диапазоне' },
  { text: 'IntIn(MF.PORT, 0)', dispZh: 'IntIn(数,列表...)', dispEn: 'IntIn(n,list...)', dispRu: 'IntIn(число,список...)', zh: '整数是否等于列表中任意一个', en: 'Integer in list', ru: 'Целое число равно любому элементу списка' },
  { text: 'Not()', zh: '逻辑取反', en: 'Logical NOT', ru: 'Логическое НЕ' },
  { text: 'IsEmpty()', zh: '字符串是否为空', en: 'String is empty', ru: 'Строка пуста' },
  { text: 'IsNotEmpty()', zh: '字符串是否非空', en: 'String is not empty', ru: 'Строка не пуста' },
  { text: 'LengthBetween(MF.URL, 0, 0)', dispZh: 'LengthBetween(串,min,max)', dispEn: 'LengthBetween(str,min,max)', dispRu: 'LengthBetween(строка,min,max)', zh: '长度是否在区间内', en: 'Length within range', ru: 'Длина находится в диапазоне' },
];
// 顶层关键字
const TOPLEVEL: VocabItem[] = [
  {
    text: 'rule R00000000 "规则描述" salience 10 {\n    when\n        \n    then\n        RF.Deny();\n}',
    textEn: 'rule R00000000 "rule description" salience 10 {\n    when\n        \n    then\n        RF.Deny();\n}',
    textRu: 'rule R00000000 "Описание правила" salience 10 {\n    when\n        \n    then\n        RF.Deny();\n}',
    dispZh: 'rule 规则骨架',
    dispEn: 'rule skeleton',
    dispRu: 'Скелет правила',
    zh: '插入一条完整规则模板',
    en: 'Insert a full rule template',
    ru: 'Вставить полный шаблон правила',
  },
  { text: 'when', zh: '条件开始', en: 'condition block', ru: 'начало условия' },
  { text: 'then', zh: '动作开始', en: 'action block', ru: 'начало действия' },
  { text: 'salience', zh: '优先级(数值越大越先命中)', en: 'priority (higher wins first)', ru: 'приоритет (чем больше число, тем раньше срабатывает)' },
  { text: 'MF.', zh: '当前请求信息(字段/方法)', en: 'current request (fields/methods)', ru: 'информация о запросе (поля/методы)' },
  { text: 'RF.', zh: '规则函数与命中动作', en: 'rule functions & actions', ru: 'функции правил и действия при совпадении' },
];

const props = withDefaults(defineProps<{ valuecontent?: string }>(), { valuecontent: '' });
const emit = defineEmits<{ (e: 'edtinput', content: string): void }>();

const { locale } = useI18n();
const code = ref(props.valuecontent || '');

function wafLang(): 'zh' | 'en' | 'ru' {
  const v = String(locale.value || '').toLowerCase();
  if (v.indexOf('ru') === 0) return 'ru';
  if (v.indexOf('en') === 0) return 'en';
  return 'zh';
}
function wafDisp(it: VocabItem) {
  const lang = wafLang();
  if (lang === 'ru') return it.dispRu || it.ru || it.text;
  if (lang === 'en') return it.dispEn || it.en || it.text;
  return it.dispZh || it.zh || it.text;
}
function wafDesc(it: VocabItem) {
  const lang = wafLang();
  if (lang === 'ru') return it.ru || '';
  if (lang === 'en') return it.en || '';
  return it.zh || '';
}
function wafInsertText(it: VocabItem) {
  const lang = wafLang();
  if (lang === 'ru') return it.textRu || it.textEn || it.text;
  if (lang === 'en') return it.textEn || it.text;
  return it.text;
}

// 上下文感知的补全：按 . 之前的上下文给出字段/方法/函数
function wafCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const textBefore = line.text.slice(0, context.pos - line.from);
  const m = /[\w.]*$/.exec(textBefore);
  const token = m ? m[0] : '';
  const tokenStart = context.pos - token.length;

  let items: VocabItem[];
  let fromPos: number;
  if (/MF\.\w+\.\w*$/.test(token)) {
    items = STR_METHODS;
    fromPos = tokenStart + token.lastIndexOf('.') + 1;
  } else if (/MF\.\w*$/.test(token)) {
    items = MF_FIELDS.concat(MF_METHODS);
    fromPos = tokenStart + token.lastIndexOf('.') + 1;
  } else if (/RF\.\w*$/.test(token)) {
    items = RF_FUNCS;
    fromPos = tokenStart + token.lastIndexOf('.') + 1;
  } else {
    items = TOPLEVEL;
    fromPos = tokenStart;
  }

  // 非显式触发且无前缀时不弹（顶层场景避免噪音）
  if (!context.explicit && token === '') return null;

  const options = items.map((it) => ({
    label: wafDisp(it),
    detail: wafDesc(it),
    apply: wafInsertText(it),
    type: 'keyword',
  }));
  return { from: fromPos, options, filter: true };
}

const extensions = [basicSetup, autocompletion({ override: [wafCompletions], activateOnTyping: true })];

// 父组件内容变化时同步到编辑器
watch(
  () => props.valuecontent,
  (newVal) => {
    if (newVal !== code.value) {
      code.value = newVal ?? '';
    }
  },
);

// 编辑器内容变化时通知父组件
watch(code, (newVal) => {
  emit('edtinput', newVal);
});
</script>

<style scoped>
.in-coder-panel {
  border-radius: 5px;
  flex-grow: 1;
  display: flex;
  position: relative;
  border: 1px solid var(--td-component-stroke);
}

.in-coder-panel :deep(.cm-editor) {
  flex-grow: 1;
  font-size: 13px;
}
</style>

<!-- 补全下拉浮层渲染在 body 上，scoped 不生效，用全局选择器让解释文字更清晰 -->
<style>
.cm-tooltip-autocomplete ul li[aria-selected] {
  background: var(--td-brand-color);
}

.cm-completionDetail {
  color: var(--td-text-color-placeholder);
  font-style: normal;
  margin-left: 12px;
  font-size: 12px;
}
</style>
