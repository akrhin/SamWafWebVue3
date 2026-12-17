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

const i18n = createI18n({
  legacy: false,
  locale: localStorage.getItem('lang') || 'zh_CN',
  fallbackLocale: { ru_RU: ['en_US'], default: ['zh_CN'] },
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

// 后端本地化接口目前只区分 en/zh；俄语界面先取英文，后续单独支持 ru_RU
export function backendLang(lang?: string | null): string {
  const v = String(lang || 'zh_CN');
  return v.toLowerCase().startsWith('ru') ? 'en_US' : v;
}

export default i18n;
