import { watch } from 'vue';
import { createI18n } from 'vue-i18n';
// 语言包按语言拆分（zh_CN / en_US / ru_RU），键名与 Vue2 版本保持一致以便页面平迁
import zhCn from '@/locales/zh_CN';
import enUs from '@/locales/en_US';
import ruRu from '@/locales/ru_RU';

export function htmlLang(lang?: string | null): string {
  const v = String(lang || 'zh_CN').toLowerCase();
  if (v.startsWith('ru')) return 'ru';
  if (v.startsWith('en')) return 'en';
  return 'zh-CN';
}

export function normalizeLang(value?: string | null): string | null {
  const v = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (v === 'ru' || v.startsWith('ru-')) return 'ru_RU';
  if (v === 'en' || v.startsWith('en-')) return 'en_US';
  if (v === 'zh' || v.startsWith('zh-')) return 'zh_CN';
  return null;
}

export function initialLang(): string {
  try {
    const saved = normalizeLang(localStorage.getItem('lang'));
    if (saved) return saved;
    const nav = normalizeLang(navigator.language);
    if (nav) return nav;
    return 'en_US';
  } catch {
    return 'zh_CN';
  }
}

const i18n = createI18n({
  legacy: false,
  locale: initialLang(),
  fallbackLocale: { ru_RU: ['en_US'], default: ['en_US'] },
  // 老语言包存在少量占位符格式差异，关闭编译告警噪音
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    zh_CN: zhCn,
    en_US: enUs,
    ru_RU: ruRu,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = htmlLang(i18n.global.locale.value);
  watch(i18n.global.locale, (v) => {
    document.documentElement.lang = htmlLang(v);
  });
}

// 后端 NormalizeLang 支持 zh_CN/en_US/ru_RU
export function backendLang(lang?: string | null): string {
  return normalizeLang(lang) || 'zh_CN';
}

export default i18n;
