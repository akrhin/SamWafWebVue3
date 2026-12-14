<template>
  <t-dialog
    v-model:visible="dialogVisible"
    :header="t('page.visit_log.detail.match_detail.dialog_title')"
    width="660px"
    :confirm-btn="null"
    :cancel-btn="null"
    @close="handleClose"
  >
    <div class="qaf-wrap">
      <t-alert
        v-if="previewData.mode === 'merge'"
        theme="warning"
        :message="t('page.visit_log.detail.match_detail.banner_merge')"
        class="qaf-alert"
      />
      <t-alert
        v-else-if="previewData.mode === 'noop'"
        theme="success"
        :message="t('page.visit_log.detail.match_detail.banner_noop')"
        class="qaf-alert"
      />
      <t-alert
        v-else
        theme="info"
        :message="t('page.visit_log.detail.match_detail.banner_create')"
        class="qaf-alert"
      />

      <div v-if="previewData.rule_chain_mode === 0" class="qaf-rcm-box">
        <t-alert
          theme="warning"
          :message="t('page.visit_log.detail.match_detail.rule_chain_mode_warn')"
          class="qaf-alert-sm"
        />
        <t-checkbox v-model="enableRulePriority">
          {{ t('page.visit_log.detail.match_detail.enable_rule_priority_label') }}
        </t-checkbox>
      </div>

      <t-form label-width="105px" :data="form">
        <t-form-item :label="t('page.visit_log.detail.match_detail.label_host')">
          <span class="qaf-host">{{ hostName || hostCode }}</span>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_match_mode')">
          <t-radio-group v-model="form.match_mode" @change="schedulePreview">
            <t-radio value="exact">{{ t('page.visit_log.detail.match_detail.mode_exact') }}</t-radio>
            <t-radio value="prefix">{{ t('page.visit_log.detail.match_detail.mode_prefix') }}</t-radio>
          </t-radio-group>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_path')">
          <div class="qaf-field-col">
            <t-input v-model="form.url_path" @change="schedulePreview" />
            <div class="qaf-help">{{ t('page.visit_log.detail.match_detail.path_help') }}</div>
            <div v-if="pathError" class="qaf-err">{{ pathError }}</div>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_module')">
          <t-tag theme="primary" variant="light">{{ form.module }}</t-tag>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_fields')">
          <div class="qaf-tags">
            <t-tag
              v-for="f in existingFields"
              :key="'ex-' + f"
              theme="default"
              variant="light"
            >
              {{ t('page.visit_log.detail.match_detail.existing_field') }}：{{ f }}
            </t-tag>
            <t-tag
              v-for="f in form.fields"
              :key="'new-' + f"
              theme="success"
              variant="light"
            >
              {{ t('page.visit_log.detail.match_detail.new_field') }}：{{ f }}
            </t-tag>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.visit_log.detail.match_detail.label_rule_name')">
          <div class="qaf-field-col">
            <t-input
              v-model="form.rule_name"
              :disabled="previewData.mode === 'merge' || previewData.mode === 'noop'"
              @change="schedulePreview"
            />
            <div class="qaf-help">
              {{
                previewData.mode === 'merge'
                  ? t('page.visit_log.detail.match_detail.rule_name_help_merge')
                  : t('page.visit_log.detail.match_detail.rule_name_help_create')
              }}
            </div>
          </div>
        </t-form-item>
      </t-form>

      <t-collapse v-model="collapseVal" borderless class="qaf-collapse">
        <t-collapse-panel value="grl" :header="t('page.visit_log.detail.match_detail.grl_preview_title')">
          <div v-if="previewLoading" class="qaf-preview-loading">
            <t-loading size="small" />
          </div>
          <pre v-else class="qaf-grl">{{ previewData.grl_preview || previewError || '—' }}</pre>
        </t-collapse-panel>
      </t-collapse>

      <div class="qaf-footer">
        <t-button variant="outline" theme="default" @click="handleClose">{{ t('common.cancel') }}</t-button>
        <t-button
          theme="primary"
          :loading="submitting"
          :disabled="!!pathError || previewLoading || !!previewError"
          @click="handleConfirm"
        >
          {{ confirmText }}
        </t-button>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { MessagePlugin } from 'tdesign-vue-next';
import { wafRuleQuickAllowFieldApi } from '@/apis/rules';

interface Props {
  visible?: boolean;
  hostCode?: string;
  hostName?: string;
  reqUuid?: string;
  rawUrl?: string;
  matchDetail?: Record<string, any> | null;
}

const props = withDefaults(defineProps<Props>(), {
  visible: false,
  hostCode: '',
  hostName: '',
  reqUuid: '',
  rawUrl: '',
  matchDetail: () => ({}),
});

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void;
  (e: 'saved', data: any): void;
}>();

const { t } = useI18n();

const form = reactive({
  match_mode: 'exact',
  url_path: '',
  module: '',
  fields: [] as string[],
  rule_name: '',
});

const collapseVal = ref<string[]>(['grl']);
const previewLoading = ref(false);
const previewError = ref('');
const previewData = ref<Record<string, any>>({
  mode: 'create',
  rule_code: '',
  rule_name: '',
  existing_fields: [] as string[],
  merged_fields: [] as string[],
  grl_preview: '',
  already_covered: false,
  rule_chain_mode: 1,
  switched_rule_chain_mode: false,
});
const enableRulePriority = ref(true);
const submitting = ref(false);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

function stripQueryFromUrl(rawUrl: string): string {
  if (!rawUrl) return '/';
  const s = String(rawUrl).trim();
  const qIdx = s.indexOf('?');
  const hIdx = s.indexOf('#');
  let end = s.length;
  if (qIdx >= 0 && qIdx < end) end = qIdx;
  if (hIdx >= 0 && hIdx < end) end = hIdx;
  const path = s.slice(0, end);
  return path.startsWith('/') ? path : '/' + path;
}

const dialogVisible = computed({
  get: () => props.visible,
  set: (val: boolean) => emit('update:visible', val),
});

const pathError = computed(() => {
  const p = (form.url_path || '').trim();
  if (!p || !p.startsWith('/') || p === '/' || p.includes('?') || p.includes('#')) {
    return t('page.visit_log.detail.match_detail.path_invalid');
  }
  return '';
});

const existingFields = computed<string[]>(() =>
  Array.isArray(previewData.value.existing_fields) ? previewData.value.existing_fields : [],
);

const confirmText = computed(() => {
  if (previewData.value.mode === 'merge') {
    return t('page.visit_log.detail.match_detail.btn_confirm_merge');
  }
  if (previewData.value.mode === 'noop') {
    if (previewData.value.rule_chain_mode === 0 && enableRulePriority.value) {
      return t('page.visit_log.detail.match_detail.btn_confirm_switch_only');
    }
    return t('page.visit_log.detail.match_detail.btn_confirm_noop');
  }
  return t('page.visit_log.detail.match_detail.btn_confirm_create');
});

function fetchPreview() {
  if (pathError.value || !props.hostCode || !form.module || form.fields.length === 0) {
    previewData.value.grl_preview = '';
    return;
  }
  previewLoading.value = true;
  previewError.value = '';
  wafRuleQuickAllowFieldApi({
    req_uuid: props.reqUuid,
    host_code: props.hostCode,
    match_mode: form.match_mode,
    url_path: form.url_path.trim(),
    module: form.module,
    fields: form.fields,
    rule_name: form.rule_name.trim(),
    dry_run: true,
  })
    .then((res: any) => {
      if (res && res.code === 0 && res.data) {
        previewData.value = res.data;
        if (!form.rule_name || res.data.mode === 'merge' || res.data.mode === 'noop') {
          form.rule_name = res.data.rule_name || form.rule_name;
        }
      } else {
        previewError.value = (res && res.msg) || 'Preview failed';
        previewData.value.grl_preview = '';
      }
    })
    .catch((err: any) => {
      previewError.value = (err && err.message) || 'Preview failed';
      previewData.value.grl_preview = '';
    })
    .finally(() => {
      previewLoading.value = false;
    });
}

function schedulePreview() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    fetchPreview();
  }, 220);
}

function initAndPreview() {
  const md = props.matchDetail || {};
  form.match_mode = 'exact';
  form.url_path = stripQueryFromUrl(props.rawUrl || '');
  form.module = String(md.module || '').toUpperCase();
  form.fields = md.field ? [String(md.field)] : [];
  form.rule_name = '';
  enableRulePriority.value = true;
  previewError.value = '';
  fetchPreview();
}

watch(
  () => props.visible,
  (val) => {
    if (val) {
      initAndPreview();
    } else if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  },
);

function handleClose() {
  dialogVisible.value = false;
}

function handleConfirm() {
  const needSwitchRcm = previewData.value.rule_chain_mode === 0 && enableRulePriority.value;
  if (previewData.value.mode === 'noop' && !needSwitchRcm) {
    handleClose();
    return;
  }
  if (pathError.value) return;
  submitting.value = true;
  wafRuleQuickAllowFieldApi({
    req_uuid: props.reqUuid,
    host_code: props.hostCode,
    match_mode: form.match_mode,
    url_path: form.url_path.trim(),
    module: form.module,
    fields: form.fields,
    rule_name: form.rule_name.trim(),
    dry_run: false,
    enable_rule_priority: needSwitchRcm,
  })
    .then((res: any) => {
      if (res && res.code === 0 && res.data) {
        const mode = res.data.mode;
        const msgKey = res.data.switched_rule_chain_mode
          ? 'page.visit_log.detail.match_detail.toast_saved_and_switched'
          : mode === 'merge'
          ? 'page.visit_log.detail.match_detail.toast_merged'
          : mode === 'noop'
          ? 'page.visit_log.detail.match_detail.toast_noop'
          : 'page.visit_log.detail.match_detail.toast_created';
        MessagePlugin.success(t(msgKey));
        emit('saved', res.data);
        handleClose();
      } else {
        MessagePlugin.error((res && res.msg) || 'Failed');
      }
    })
    .catch((err: any) => {
      MessagePlugin.error((err && err.message) || 'Failed');
    })
    .finally(() => {
      submitting.value = false;
    });
}
</script>

<style scoped>
.qaf-alert {
  margin-bottom: 14px;
}
.qaf-rcm-box {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid var(--td-warning-color-3, #ffd9c2);
  background: var(--td-warning-color-1, #fff1e9);
}
.qaf-alert-sm {
  margin-bottom: 8px;
}
.qaf-host {
  font-weight: 600;
  color: var(--td-text-color-primary);
}
.qaf-field-col {
  width: 100%;
}
.qaf-help {
  font-size: 12px;
  color: var(--td-text-color-placeholder);
  margin-top: 4px;
}
.qaf-err {
  font-size: 12px;
  color: var(--td-error-color);
  margin-top: 4px;
}
.qaf-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.qaf-collapse {
  margin-top: 8px;
}
.qaf-preview-loading {
  padding: 12px;
  text-align: center;
}
.qaf-grl {
  margin: 0;
  padding: 10px 12px;
  border-radius: 4px;
  background: var(--td-bg-color-secondarycontainer);
  color: var(--td-text-color-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
.qaf-footer {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
