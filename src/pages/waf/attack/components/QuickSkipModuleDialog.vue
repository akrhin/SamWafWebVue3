<template>
  <t-dialog
    v-model:visible="dialogVisible"
    :header="t('page.visit_log.detail.quick_skip.dialog_title')"
    width="660px"
    :confirm-btn="null"
    :cancel-btn="null"
    @close="handleClose"
  >
    <div class="qsm-wrap">
      <t-alert
        theme="info"
        :message="t('page.visit_log.detail.quick_skip.banner_info')"
        class="qsm-alert"
      />
      <t-alert
        v-if="missingContentTypeHint"
        theme="warning"
        :message="t('page.visit_log.detail.quick_skip.no_ct_binary_hint')"
        class="qsm-alert"
      />

      <t-form label-width="110px" :data="form">
        <t-form-item :label="t('page.visit_log.detail.match_detail.label_host')">
          <span class="qsm-host">{{ hostDisplayLabel(hostName) || hostCode }}</span>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.quick_skip.label_method')">
          <t-radio-group v-model="form.method">
            <t-radio v-if="defaultMethod" :value="defaultMethod">{{ defaultMethod }}</t-radio>
            <t-radio value="ANY">{{ t('page.visit_log.detail.quick_skip.method_any') }}</t-radio>
          </t-radio-group>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_match_mode')">
          <t-radio-group v-model="form.match_mode" @change="onMatchModeChange">
            <t-radio value="prefix">{{ t('page.visit_log.detail.match_detail.mode_prefix') }}</t-radio>
            <t-radio value="exact">{{ t('page.visit_log.detail.match_detail.mode_exact') }}</t-radio>
          </t-radio-group>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_path')">
          <div class="qsm-col">
            <t-input v-model="form.url_path" />
            <div class="qsm-help">{{ t('page.visit_log.detail.quick_skip.path_help') }}</div>
            <div v-if="pathError" class="qsm-err">{{ pathError }}</div>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.quick_skip.label_modules')">
          <div class="qsm-col">
            <t-checkbox-group v-model="form.modules" class="qsm-mods">
              <t-checkbox v-for="m in moduleOptions" :key="m.value" :value="m.value">
                {{ m.label }}
              </t-checkbox>
            </t-checkbox-group>
            <div class="qsm-help">{{ t('page.visit_log.detail.quick_skip.modules_help') }}</div>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_rule_name')">
          <div class="qsm-col">
            <t-input v-model="form.rule_name" :maxlength="100" />
            <div class="qsm-help">{{ t('page.visit_log.detail.quick_skip.rule_chain_tip') }}</div>
          </div>
        </t-form-item>
      </t-form>

      <t-collapse v-model="collapseVal" borderless class="qsm-collapse">
        <t-collapse-panel value="grl" :header="t('page.visit_log.detail.match_detail.grl_preview_title')">
          <pre class="qsm-grl">{{ grlPreview }}</pre>
        </t-collapse-panel>
      </t-collapse>

      <div class="qsm-footer">
        <t-button variant="text" theme="default" @click="goUrlWhiteList">
          {{ t('page.visit_log.detail.quick_skip.fallback_url_white') }}
        </t-button>
        <div class="qsm-footer-right">
          <t-button variant="outline" theme="default" @click="handleClose">{{ t('common.cancel') }}</t-button>
          <t-button
            theme="primary"
            :loading="submitting"
            :disabled="!!pathError || form.modules.length === 0"
            @click="handleConfirm"
          >
            {{ t('page.visit_log.detail.quick_skip.confirm_btn') }}
          </t-button>
        </div>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { MessagePlugin } from 'tdesign-vue-next';
import { wafRuleAddApi } from '@/apis/rules';
import { hostDisplayLabel, ruleDisplayLabel } from '@/utils/wafLabels';

const props = withDefaults(
  defineProps<{
    visible?: boolean;
    hostCode?: string;
    hostName?: string;
    rawUrl?: string;
    rawMethod?: string;
    rawHeader?: string;
    ruleTitle?: string;
    matchModule?: string;
  }>(),
  {
    visible: false,
    hostCode: '',
    hostName: '',
    rawUrl: '',
    rawMethod: '',
    rawHeader: '',
    ruleTitle: '',
    matchModule: '',
  },
);

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void;
  (e: 'success'): void;
}>();

const { t } = useI18n();
const router = useRouter();

function escapeGrl(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, '');
}

function genRuleIdent(): string {
  const hex = 'xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
  return `R${hex}`;
}

function inferPrefixPath(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0] || '/';
  const parts = clean.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `/${parts[0]}/`;
  }
  return clean;
}

const submitting = ref(false);
const collapseVal = ref<string[]>(['grl']);
const ruleIdent = ref(genRuleIdent());

const form = reactive({
  method: 'POST',
  match_mode: 'prefix',
  url_path: '/',
  modules: [] as string[],
  rule_name: '',
});

const dialogVisible = computed({
  get: () => props.visible,
  set: (val: boolean) => emit('update:visible', val),
});

const defaultMethod = computed(() => {
  const m = String(props.rawMethod || '').trim().toUpperCase();
  return ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(m) ? m : '';
});

const missingContentTypeHint = computed(() => {
  const m = defaultMethod.value;
  if (!['POST', 'PUT', 'PATCH'].includes(m)) return false;
  return !String(props.rawHeader || '').toLowerCase().includes('content-type:');
});

const moduleOptions = computed(() => [
  { value: 'RCE', label: t('page.visit_log.detail.quick_skip.module_rce') },
  { value: 'SQLI', label: t('page.visit_log.detail.quick_skip.module_sqli') },
  { value: 'OWASP', label: t('page.visit_log.detail.quick_skip.module_owasp') },
  { value: 'XSS', label: t('page.visit_log.detail.quick_skip.module_xss') },
  { value: 'DIR', label: t('page.visit_log.detail.quick_skip.module_dir') },
  { value: 'SCAN', label: t('page.visit_log.detail.quick_skip.module_scan') },
  { value: 'SENSITIVE', label: t('page.visit_log.detail.quick_skip.module_sensitive') },
  { value: 'UPLOAD', label: t('page.visit_log.detail.quick_skip.module_upload') },
]);

const pathError = computed(() => {
  const p = (form.url_path || '').trim();
  if (!p || !p.startsWith('/')) return t('page.visit_log.detail.quick_skip.err_path_slash');
  if (p === '/') return t('page.visit_log.detail.quick_skip.err_path_root');
  if (/[?#\r\n]/.test(p)) return t('page.visit_log.detail.quick_skip.err_path_chars');
  return '';
});

const grlPreview = computed(() => {
  const p = escapeGrl((form.url_path || '').trim());
  const pathCond =
    form.match_mode === 'prefix'
      ? `MF.URL.HasPrefix("${p}")`
      : `(MF.URL == "${p}" || MF.URL.HasPrefix("${p}?"))`;
  const methodCond =
    form.method && form.method !== 'ANY' ? ` && MF.METHOD == "${escapeGrl(form.method)}"` : '';
  const mods = form.modules.map((m) => `"${m}"`).join(', ');
  const ruleName = escapeGrl(form.rule_name || t('page.visit_log.detail.quick_skip.rule_name_default', { path: form.url_path }));
  return `rule ${ruleIdent.value} "${ruleName}" salience 10 {\n    when\n        ${pathCond}${methodCond}\n    then\n        RF.Allow(${mods});\n}`;
});

function initForm() {
  ruleIdent.value = genRuleIdent();
  const cleanPath = (props.rawUrl || '/').split('?')[0] || '/';
  const prefix = inferPrefixPath(cleanPath);
  form.method = defaultMethod.value || 'ANY';
  form.match_mode = prefix !== cleanPath ? 'prefix' : 'exact';
  form.url_path = form.match_mode === 'prefix' ? prefix : cleanPath;

  const mods: string[] = [];
  const mm = String(props.matchModule || '').toUpperCase();
  const rt = String(props.ruleTitle || '');
  if (mm && ['RCE', 'SQLI', 'OWASP', 'XSS', 'DIR', 'SCAN', 'SENSITIVE', 'UPLOAD'].includes(mm)) {
    mods.push(mm);
  } else if (rt.startsWith('OWASP:')) {
    mods.push('OWASP');
  } else if (rt.startsWith('RCE:')) {
    mods.push('RCE');
  } else if (rt.includes('SQL')) {
    mods.push('SQLI');
  } else if (rt.includes('XSS')) {
    mods.push('XSS');
  } else if (/(scanner|сканер|сканирован)/.test(ruleDisplayLabel(rt, undefined, 'en_US').toLowerCase())) {
    mods.push('SCAN');
  }
  if (missingContentTypeHint.value) {
    ['RCE', 'SQLI', 'OWASP'].forEach((k) => {
      if (!mods.includes(k)) mods.push(k);
    });
  }
  if (mods.length === 0) {
    mods.push('RCE', 'SQLI');
  }
  form.modules = mods;
  form.rule_name = t('page.visit_log.detail.quick_skip.rule_name_auto', { mods: mods.join('+'), path: form.url_path }).slice(0, 100);
}

watch(
  () => props.visible,
  (val) => {
    if (val) initForm();
  },
);

function onMatchModeChange() {
  const cleanPath = (props.rawUrl || '/').split('?')[0] || '/';
  form.url_path = form.match_mode === 'prefix' ? inferPrefixPath(cleanPath) : cleanPath;
}

function handleClose() {
  emit('update:visible', false);
}

function goUrlWhiteList() {
  handleClose();
  router.push({ path: '/waf-host/wafurlallow' });
}

function handleConfirm() {
  if (pathError.value || form.modules.length === 0 || !props.hostCode) return;
  submitting.value = true;
  const ruleName = (form.rule_name || t('page.visit_log.detail.quick_skip.rule_name_default', { path: form.url_path })).trim().slice(0, 100);
  const grl = grlPreview.value;
  const ruleJsonObj = {
    is_manual_rule: '1',
    rule_content: grl,
    rule_base: {
      salience: 10,
      rule_name: ruleName,
      rule_domain_code: props.hostCode,
    },
  };
  wafRuleAddApi({
    rule_code: '',
    rule_json: JSON.stringify(ruleJsonObj),
    is_manual_rule: 1,
    rule_content: grl,
    rule_status: 1,
  })
    .then((res: any) => {
      if (res.code === 0) {
        MessagePlugin.success(t('page.visit_log.detail.quick_skip.success_msg'));
        emit('success');
        handleClose();
      } else {
        MessagePlugin.warning(res.msg || t('common.tips.save_fail'));
      }
    })
    .catch((err: any) => {
      MessagePlugin.error(err?.message || t('common.tips.save_fail'));
    })
    .finally(() => {
      submitting.value = false;
    });
}
</script>

<style scoped>
.qsm-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.qsm-alert {
  margin-bottom: 2px;
}
.qsm-host {
  font-weight: 600;
}
.qsm-col {
  width: 100%;
}
.qsm-mods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}
.qsm-help {
  font-size: 12px;
  color: var(--td-text-color-secondary);
  margin-top: 4px;
}
.qsm-err {
  font-size: 12px;
  color: var(--td-error-color);
  margin-top: 4px;
}
.qsm-collapse {
  margin-top: 4px;
}
.qsm-grl {
  margin: 0;
  padding: 10px 12px;
  background: var(--td-bg-color-secondarycontainer);
  border-radius: 3px;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
.qsm-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
}
.qsm-footer-right {
  display: flex;
  gap: 8px;
}
</style>
