<template>
  <div>
    <help-block :summary="t('page.owasp.tuning.alert_message')" doc="guide/Owasp" />
    <t-alert theme="success" style="margin-top: 8px">
      <template #message>
        {{ t('page.owasp.tuning.whitelist_tip') }}
        <t-button variant="text" theme="success" size="small" style="padding: 0 4px" @click="gotoUrlWhitelist">{{
          t('page.owasp.tuning.goto_url_whitelist')
        }}</t-button>
        <span style="color: var(--td-text-color-secondary)">|</span>
        <t-button variant="text" theme="success" size="small" style="padding: 0 4px" @click="gotoIpWhitelist">{{
          t('page.owasp.tuning.goto_ip_whitelist')
        }}</t-button>
      </template>
    </t-alert>

    <!-- 概念说明区：帮助用户理解 Paranoia / Anomaly 等核心术语 -->
    <t-collapse :default-value="['concepts']" expand-mutex expand-icon-placement="right" class="concept-panel">
      <t-collapse-panel :header="t('page.owasp.tuning.concepts_title')" value="concepts">
        <div class="concept-block">
          <div class="concept-title">① Paranoia Level (PL) · {{ t('page.owasp.tuning.concept_paranoia_label') }}</div>
          <div class="concept-body">
            <p>{{ t('page.owasp.tuning.concept_paranoia_desc') }}</p>
            <ul>
              <li><b>PL 1</b> {{ t('page.owasp.tuning.concept_paranoia_pl1') }}</li>
              <li><b>PL 2</b> {{ t('page.owasp.tuning.concept_paranoia_pl2') }}</li>
              <li><b>PL 3</b> {{ t('page.owasp.tuning.concept_paranoia_pl3') }}</li>
              <li><b>PL 4</b> {{ t('page.owasp.tuning.concept_paranoia_pl4') }}</li>
            </ul>
            <p class="hint">{{ t('page.owasp.tuning.concept_paranoia_split') }}</p>
          </div>
        </div>

        <div class="concept-block">
          <div class="concept-title">② Anomaly Score · {{ t('page.owasp.tuning.concept_anomaly_label') }}</div>
          <div class="concept-body">
            <p>{{ t('page.owasp.tuning.concept_anomaly_desc') }}</p>
            <ul>
              <li><t-tag theme="danger" variant="light">CRITICAL</t-tag> +5</li>
              <li><t-tag theme="warning" variant="light">ERROR</t-tag> +4</li>
              <li><t-tag theme="primary" variant="light">WARNING</t-tag> +3</li>
              <li><t-tag theme="default" variant="light">NOTICE</t-tag> +2</li>
            </ul>
            <p>{{ t('page.owasp.tuning.concept_anomaly_threshold') }}</p>
          </div>
        </div>

        <div class="concept-block">
          <div class="concept-title">③ {{ t('page.owasp.tuning.concept_engine_label') }}</div>
          <div class="concept-body">
            <ul>
              <li><b>On</b> {{ t('page.owasp.tuning.concept_engine_on') }}</li>
              <li><b>DetectionOnly</b> {{ t('page.owasp.tuning.concept_engine_detection') }}</li>
              <li><b>Off</b> {{ t('page.owasp.tuning.concept_engine_off') }}</li>
            </ul>
          </div>
        </div>

        <div class="concept-block">
          <div class="concept-title">④ {{ t('page.owasp.tuning.concept_early_label') }}</div>
          <div class="concept-body">
            <p>{{ t('page.owasp.tuning.concept_early_desc') }}</p>
          </div>
        </div>
      </t-collapse-panel>
    </t-collapse>

    <t-form :data="form" :label-width="220" @submit="onSubmit">
      <t-form-item name="rule_engine">
        <template #label>
          <span>{{ t('page.owasp.tuning.rule_engine') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_engine_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-radio-group v-model="form.rule_engine">
          <t-radio value="On">{{ t('page.owasp.tuning.engine_on') }}</t-radio>
          <t-radio value="DetectionOnly">{{ t('page.owasp.tuning.engine_detection') }}</t-radio>
          <t-radio value="Off">{{ t('page.owasp.tuning.engine_off') }}</t-radio>
        </t-radio-group>
      </t-form-item>
      <t-form-item name="blocking_paranoia">
        <template #label>
          <span>{{ t('page.owasp.tuning.blocking_paranoia') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_blocking_pl_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-input-number v-model="form.blocking_paranoia" :min="1" :max="4" />
        <span class="tip">{{ t('page.owasp.tuning.blocking_paranoia_tip') }}</span>
      </t-form-item>
      <t-form-item name="detection_paranoia">
        <template #label>
          <span>{{ t('page.owasp.tuning.detection_paranoia') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_detection_pl_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-input-number v-model="form.detection_paranoia" :min="1" :max="4" />
        <span class="tip">{{ t('page.owasp.tuning.detection_paranoia_tip') }}</span>
      </t-form-item>
      <t-form-item name="inbound_threshold">
        <template #label>
          <span>{{ t('page.owasp.tuning.inbound_threshold') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_inbound_threshold_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-input-number v-model="form.inbound_threshold" :min="1" :max="100" />
        <span class="tip">{{ t('page.owasp.tuning.inbound_threshold_tip') }}</span>
      </t-form-item>
      <t-form-item name="outbound_threshold">
        <template #label>
          <span>{{ t('page.owasp.tuning.outbound_threshold') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_outbound_threshold_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-input-number v-model="form.outbound_threshold" :min="1" :max="100" />
        <span class="tip">{{ t('page.owasp.tuning.outbound_threshold_tip') }}</span>
      </t-form-item>
      <t-form-item>
        <template #label>
          <span>{{ t('page.owasp.tuning.early_blocking') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_early_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <t-switch v-model="earlyBool" @change="(v: any) => (form.early_blocking = v ? 1 : 0)" />
        <span class="tip">{{ t('page.owasp.tuning.early_blocking_tip') }}</span>
      </t-form-item>
      <t-form-item>
        <t-alert theme="warning" :message="t('page.owasp.tuning.request_body_warn')" style="margin: 4px 0 2px" />
      </t-form-item>
      <t-form-item name="request_body_limit">
        <template #label>
          <span>{{ t('page.owasp.tuning.request_body_limit') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_request_body_limit_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <div class="body-limit-field">
          <t-input-number v-model="form.request_body_limit" :min="0" :step="1048576" />
          <div class="quick-presets">
            <t-tag
              v-for="p in bodyLimitPresets"
              :key="p.value"
              :theme="form.request_body_limit === p.value ? 'primary' : 'default'"
              :variant="form.request_body_limit === p.value ? 'light' : 'outline'"
              class="preset-tag"
              @click="form.request_body_limit = p.value"
              >{{ p.label }}</t-tag
            >
          </div>
        </div>
        <template #help>
          <span>{{ t('page.owasp.tuning.request_body_limit_tip') }}</span>
        </template>
      </t-form-item>
      <t-form-item name="request_body_in_memory_limit">
        <template #label>
          <span>{{ t('page.owasp.tuning.request_body_in_memory_limit') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_request_body_in_memory_limit_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <div class="body-limit-field">
          <t-input-number v-model="form.request_body_in_memory_limit" :min="0" :step="131072" />
          <div class="quick-presets">
            <t-tag
              v-for="p in bodyInMemoryLimitPresets"
              :key="p.value"
              :theme="form.request_body_in_memory_limit === p.value ? 'primary' : 'default'"
              :variant="form.request_body_in_memory_limit === p.value ? 'light' : 'outline'"
              class="preset-tag"
              @click="form.request_body_in_memory_limit = p.value"
              >{{ p.label }}</t-tag
            >
          </div>
        </div>
        <template #help>
          <span>{{ t('page.owasp.tuning.request_body_in_memory_limit_tip') }}</span>
        </template>
      </t-form-item>
      <t-form-item
        ref="bodyInspectLimitItem"
        name="body_inspect_limit"
        :class="{ 'highlight-focus': focusField === 'body_inspect_limit' }"
      >
        <template #label>
          <span>{{ t('page.owasp.tuning.body_inspect_limit') }}</span>
          <t-tooltip :content="t('page.owasp.tuning.concept_body_inspect_limit_tooltip')" placement="top-left">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </template>
        <div class="body-limit-field">
          <t-input-number v-model="form.body_inspect_limit" :min="-1" :step="131072" />
          <div class="quick-presets">
            <t-tag
              v-for="p in bodyInspectLimitPresets"
              :key="p.value"
              :theme="form.body_inspect_limit === p.value ? 'primary' : 'default'"
              :variant="form.body_inspect_limit === p.value ? 'light' : 'outline'"
              class="preset-tag"
              @click="form.body_inspect_limit = p.value"
              >{{ p.label }}</t-tag
            >
          </div>
          <t-alert
            v-if="bodyInspectConflictMsg"
            theme="warning"
            :message="bodyInspectConflictMsg"
            style="margin-top: 8px; max-width: 680px"
          />
        </div>
        <template #help>
          <span>{{ t('page.owasp.tuning.body_inspect_limit_tip') }}</span>
        </template>
      </t-form-item>
      <t-form-item>
        <t-button theme="primary" type="submit">{{ t('common.confirm') }}</t-button>
        <t-button variant="outline" @click="getTuning">{{ t('common.refresh') }}</t-button>
      </t-form-item>
    </t-form>

    <!-- CRS 事务变量参数区块 -->
    <t-divider />
    <div class="crs-vars-section">
      <div class="crs-vars-header">
        <span class="crs-vars-title">{{ t('page.owasp.tuning.crs_vars_title') }}</span>
        <t-tooltip :content="t('page.owasp.tuning.crs_vars_tip')" placement="top">
          <help-circle-icon class="label-icon" />
        </t-tooltip>
        <t-button size="small" variant="outline" style="margin-left: auto" @click="onAddVar">
          + {{ t('page.owasp.tuning.crs_vars_add') }}
        </t-button>
      </div>

      <t-alert theme="info" style="margin: 8px 0 12px">
        <template #message>
          <span>{{ t('page.owasp.tuning.crs_vars_hint') }}</span>
          <span style="margin-left: 8px; font-size: 12px; color: var(--td-text-color-secondary)">{{ t('page.owasp.tuning.crs_vars_verify_tip') }}</span>
        </template>
      </t-alert>

      <!-- 常用变量说明表 -->
      <t-collapse :default-value="[]" expand-icon-placement="right" style="margin-bottom: 12px">
        <t-collapse-panel :header="t('page.owasp.tuning.crs_vars_known_title')" value="known">
          <t-table :columns="knownVarColumns" :data="knownVars" row-key="key" size="small">
            <template #action="{ row }">
              <t-button size="small" variant="outline" @click="onSetKnown(row)">
                {{ t('page.owasp.tuning.crs_vars_configure') }}
              </t-button>
            </template>
          </t-table>
        </t-collapse-panel>
      </t-collapse>

      <!-- 已设置的自定义变量 -->
      <t-loading :loading="crsVarsLoading">
        <t-table :columns="crsVarColumns" :data="crsVarRows" row-key="key" size="small" :empty="t('page.owasp.tuning.crs_vars_empty')">
          <template #value="{ row }">
            <code style="word-break: break-all">{{ row.value }}</code>
          </template>
          <template #op="{ row }">
            <t-button size="small" variant="outline" @click="onEditVar(row)">{{ t('common.edit') }}</t-button>
            <t-popconfirm :content="t('page.owasp.tuning.crs_vars_delete_confirm')" @confirm="onDeleteVar(row.key)">
              <t-button size="small" variant="outline" theme="danger" style="margin-left: 6px">{{ t('common.delete') }}</t-button>
            </t-popconfirm>
          </template>
        </t-table>
      </t-loading>
    </div>

    <!-- 新增/编辑变量弹窗 -->
    <t-dialog
      v-model:visible="editVarDialog.visible"
      :header="editVarDialog.isNew ? t('page.owasp.tuning.crs_vars_add') : t('page.owasp.tuning.crs_vars_edit')"
      width="560px"
      :confirm-btn="{ content: t('common.confirm'), loading: editVarDialog.saving }"
      :on-confirm="onSaveVar"
      :on-close="() => (editVarDialog.visible = false)"
    >
      <t-form :data="editVarDialog" label-align="right" :label-width="120">
        <t-form-item :label="t('page.owasp.tuning.crs_var_key')">
          <t-input v-model="editVarDialog.key" :disabled="!editVarDialog.isNew" placeholder="allowed_methods" style="width: 280px" />
          <t-tooltip v-if="editVarDialog.knownDesc" :content="editVarDialog.knownDesc" placement="top">
            <help-circle-icon class="label-icon" />
          </t-tooltip>
        </t-form-item>
        <t-form-item :label="t('page.owasp.tuning.crs_var_value')">
          <t-textarea
            v-model="editVarDialog.value"
            :placeholder="editVarDialog.placeholder || ''"
            :autosize="{ minRows: 2, maxRows: 6 }"
            style="width: 320px"
          />
        </t-form-item>
        <t-form-item v-if="editVarDialog.knownDesc" :label="t('page.owasp.tuning.crs_var_desc')">
          <span style="font-size: 12px; color: var(--td-text-color-secondary)">{{ editVarDialog.knownDesc }}</span>
        </t-form-item>
      </t-form>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { MessagePlugin } from 'tdesign-vue-next';
import type { TableProps } from 'tdesign-vue-next';
import { HelpCircleIcon } from 'tdesign-icons-vue-next';

import { owaspCRSVarDeleteApi, owaspCRSVarSetApi, owaspCRSVarsGetApi, owaspTuningGetApi, owaspTuningSetApi } from '@/apis/owasp';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const focusField = ref('');
const bodyInspectLimitItem = ref<any>(null);

// 内置常用 CRS 事务变量说明（key 不含 tx. 前缀）
//
// 格式说明：
//   - 规则通过 @within 做子串匹配。若规则先将 input 用管道符包裹（如 |utf-8|），
//     则允许列表里每个值也必须用管道符包裹（|val| 空格 |val2|），否则首尾项将被误判。
//   - 规则不包裹 input（如 allowed_methods / allowed_http_versions）时，
//     允许列表用空格分隔即可。
const KNOWN_CRS_VARS = [
  // input 不包裹，空格分隔即可
  { key: 'allowed_methods', default: 'GET HEAD POST OPTIONS PATCH PUT DELETE', desc: 'page.owasp.tuning.crs_var_desc_allowed_methods', rules: '911100' },
  // input 被包裹为 |mime-type|，列表每项也必须用 |...| 包裹，项间空格分隔
  {
    key: 'allowed_request_content_type',
    default:
      '|application/x-www-form-urlencoded| |multipart/form-data| |multipart/related| |text/xml| |application/xml| |application/soap+xml| |application/json| |application/ld+json| |application/x-json| |text/plain| |application/octet-stream|',
    desc: 'page.owasp.tuning.crs_var_desc_allowed_request_content_type',
    rules: '920420',
  },
  // input 被包裹为 |charset|，列表每项也必须用 |...| 包裹
  {
    key: 'allowed_request_content_type_charset',
    default: '|utf-8| |utf-16| |iso-8859-1| |iso-8859-15| |windows-1252| |us-ascii| |gbk| |gb2312| |big5|',
    desc: 'page.owasp.tuning.crs_var_desc_allowed_request_content_type_charset',
    rules: '920480',
  },
  // input 不包裹，空格分隔即可
  {
    key: 'allowed_http_versions',
    default: 'HTTP/1.0 HTTP/1.1 HTTP/2 HTTP/2.0 HTTP/3 HTTP/3.0',
    desc: 'page.owasp.tuning.crs_var_desc_allowed_http_versions',
    rules: '920430',
  },
  { key: 'max_num_args', default: '255', desc: 'page.owasp.tuning.crs_var_desc_max_num_args', rules: '920380' },
  { key: 'arg_name_length', default: '100', desc: 'page.owasp.tuning.crs_var_desc_arg_name_length', rules: '920370' },
  { key: 'arg_length', default: '400', desc: 'page.owasp.tuning.crs_var_desc_arg_length', rules: '920370' },
  { key: 'total_arg_length', default: '64000', desc: 'page.owasp.tuning.crs_var_desc_total_arg_length', rules: '920370' },
  { key: 'max_file_size', default: '1048576', desc: 'page.owasp.tuning.crs_var_desc_max_file_size', rules: '920200' },
  { key: 'max_combined_file_sizes', default: '1048576', desc: 'page.owasp.tuning.crs_var_desc_max_combined_file_sizes', rules: '920210' },
];

const form = reactive({
  rule_engine: 'On',
  blocking_paranoia: 1,
  detection_paranoia: 2,
  inbound_threshold: 7,
  outbound_threshold: 4,
  early_blocking: 0,
  request_body_limit: 0,
  request_body_in_memory_limit: 0,
  body_inspect_limit: 0,
});
const earlyBool = ref(false);

const bodyLimitPresets = computed(() => [
  { label: t('page.owasp.tuning.preset_default'), value: 0 },
  { label: '1 MB', value: 1048576 },
  { label: '5 MB', value: 5242880 },
  { label: '10 MB', value: 10485760 },
  { label: '50 MB', value: 52428800 },
  { label: '100 MB', value: 104857600 },
]);
const bodyInMemoryLimitPresets = computed(() => [
  { label: t('page.owasp.tuning.preset_default'), value: 0 },
  { label: '128 KB', value: 131072 },
  { label: '512 KB', value: 524288 },
  { label: '1 MB', value: 1048576 },
  { label: '5 MB', value: 5242880 },
]);
const bodyInspectLimitPresets = computed(() => [
  { label: t('page.owasp.tuning.preset_default_1mb_recommended'), value: 0 },
  { label: '512 KB', value: 524288 },
  { label: '1 MB', value: 1048576 },
  { label: '4 MB', value: 4194304 },
  { label: t('page.owasp.tuning.preset_unlimited'), value: -1 },
]);

// CRS 变量
const crsVarsLoading = ref(false);
const crsVars = ref<Record<string, string>>({});
const editVarDialog = reactive({
  visible: false,
  isNew: true,
  saving: false,
  key: '',
  value: '',
  placeholder: '',
  knownDesc: '',
});

const knownVarColumns = computed<TableProps['columns']>(() => [
  { title: t('page.owasp.tuning.crs_var_key'), colKey: 'key', width: 260 },
  { title: t('page.owasp.tuning.col_default'), colKey: 'default', ellipsis: true },
  { title: t('page.owasp.tuning.col_desc'), colKey: 'desc', ellipsis: true },
  { title: t('page.owasp.tuning.col_rules'), colKey: 'rules', width: 100 },
  { title: t('common.operation'), colKey: 'action', width: 90 },
]);

const crsVarColumns = computed<TableProps['columns']>(() => [
  { title: t('page.owasp.tuning.crs_var_key'), colKey: 'key', width: 260 },
  { title: t('page.owasp.tuning.col_value'), colKey: 'value', ellipsis: true },
  { title: t('common.operation'), colKey: 'op', width: 150, fixed: 'right' },
]);

const knownVars = computed(() => KNOWN_CRS_VARS.map((v) => ({ ...v, desc: t(v.desc) })));

const crsVarRows = computed(() => Object.entries(crsVars.value).map(([key, value]) => ({ key, value })));

const bodyInspectConflictMsg = computed(() => {
  const inspect = Number(form.body_inspect_limit);
  const reqLimit = Number(form.request_body_limit) > 0 ? Number(form.request_body_limit) : 13107200;
  if (inspect === -1) return t('page.owasp.tuning.body_inspect_unlimited_warn');
  if (inspect > reqLimit) return t('page.owasp.tuning.body_inspect_gt_limit_warn');
  return '';
});

onMounted(() => {
  getTuning();
  getCRSVars();
  const focus = route.query ? String(route.query.focus || '') : '';
  if (focus === 'body_inspect_limit') {
    focusField.value = focus;
    nextTick(() => {
      const dom = bodyInspectLimitItem.value?.$el || bodyInspectLimitItem.value;
      if (dom && typeof dom.scrollIntoView === 'function') {
        dom.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setTimeout(() => {
        focusField.value = '';
      }, 3000);
    });
  }
});

function gotoUrlWhitelist() {
  router.push({ name: 'WafUrlWhiteList' });
}

function gotoIpWhitelist() {
  router.push({ name: 'WafIpWhiteList' });
}

function getTuning() {
  owaspTuningGetApi().then((res) => {
    if (res.code === 0 && res.data) {
      const d = res.data;
      form.rule_engine = d.rule_engine || 'On';
      form.blocking_paranoia = d.blocking_paranoia_level || 1;
      form.detection_paranoia = d.detection_paranoia_level || 2;
      form.inbound_threshold = d.inbound_anomaly_score_threshold || 7;
      form.outbound_threshold = d.outbound_anomaly_score_threshold || 4;
      form.early_blocking = d.early_blocking || 0;
      form.request_body_limit = d.request_body_limit || 0;
      form.request_body_in_memory_limit = d.request_body_in_memory_limit || 0;
      form.body_inspect_limit = typeof d.body_inspect_limit === 'number' ? d.body_inspect_limit : 0;
      earlyBool.value = form.early_blocking === 1;
    }
  });
}

function onSubmit() {
  const payload = {
    rule_engine: form.rule_engine,
    blocking_paranoia_level: form.blocking_paranoia,
    detection_paranoia_level: form.detection_paranoia,
    inbound_anomaly_score_threshold: form.inbound_threshold,
    outbound_anomaly_score_threshold: form.outbound_threshold,
    early_blocking: form.early_blocking,
    request_body_limit: form.request_body_limit,
    request_body_in_memory_limit: form.request_body_in_memory_limit,
    body_inspect_limit: form.body_inspect_limit,
  };
  owaspTuningSetApi(payload).then((res) => {
    if (res.code === 0) {
      MessagePlugin.success(res.msg);
      getTuning();
    } else {
      MessagePlugin.warning(res.msg);
    }
  });
}

function getCRSVars() {
  crsVarsLoading.value = true;
  owaspCRSVarsGetApi()
    .then((res) => {
      if (res.code === 0 && res.data) {
        crsVars.value = res.data.vars || {};
      }
    })
    .finally(() => {
      crsVarsLoading.value = false;
    });
}

function onAddVar() {
  Object.assign(editVarDialog, { visible: true, isNew: true, saving: false, key: '', value: '', placeholder: '', knownDesc: '' });
}

function onSetKnown(row: Record<string, any>) {
  const existing = crsVars.value[row.key] || '';
  Object.assign(editVarDialog, {
    visible: true,
    isNew: !existing,
    saving: false,
    key: row.key,
    value: existing || row.default,
    placeholder: row.default,
    knownDesc: t('page.owasp.tuning.known_desc_full', { desc: row.desc, default: row.default, rules: row.rules }),
  });
}

function onEditVar(row: Record<string, any>) {
  const known = KNOWN_CRS_VARS.find((k) => k.key === row.key);
  Object.assign(editVarDialog, {
    visible: true,
    isNew: false,
    saving: false,
    key: row.key,
    value: row.value,
    placeholder: known ? known.default : '',
    knownDesc: known ? t('page.owasp.tuning.known_desc_short', { desc: t(known.desc), default: known.default }) : '',
  });
}

function onSaveVar() {
  const key = (editVarDialog.key || '').trim().replace(/^tx\./, '');
  const { value } = editVarDialog;
  if (!key) {
    MessagePlugin.warning(t('page.owasp.tuning.crs_var_key_required'));
    return;
  }
  editVarDialog.saving = true;
  owaspCRSVarSetApi({ key, value })
    .then((res) => {
      if (res.code === 0) {
        MessagePlugin.success(res.msg || t('page.owasp.tuning.crs_var_saved'));
        editVarDialog.visible = false;
        getCRSVars();
      } else {
        MessagePlugin.error(res.msg || t('page.owasp.tuning.crs_var_set_fail'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.owasp.tuning.request_fail'));
    })
    .finally(() => {
      editVarDialog.saving = false;
    });
}

function onDeleteVar(key: string) {
  owaspCRSVarDeleteApi(key)
    .then((res) => {
      if (res.code === 0) {
        MessagePlugin.success(t('page.owasp.tuning.crs_var_deleted'));
        getCRSVars();
      } else {
        MessagePlugin.error(res.msg || t('page.owasp.tuning.crs_var_delete_fail'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.owasp.tuning.request_fail'));
    });
}
</script>

<style scoped>
.tip {
  margin-left: 12px;
  color: var(--td-text-color-secondary);
  font-size: 12px;
}

.body-limit-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.quick-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preset-tag {
  cursor: pointer;
  user-select: none;
}

.label-icon {
  margin-left: 4px;
  color: var(--td-text-color-placeholder);
  cursor: help;
  vertical-align: -2px;
}

.concept-panel {
  margin: 8px 0 16px;
}

.concept-block {
  padding: 6px 0 10px;
  border-bottom: 1px dashed var(--td-component-border);
}

.concept-block:last-child {
  border-bottom: none;
}

.concept-title {
  font-weight: 600;
  margin-bottom: 4px;
  color: var(--td-text-color-primary);
}

.concept-body {
  color: var(--td-text-color-secondary);
  font-size: 13px;
}

.concept-body p {
  margin: 4px 0;
}

.concept-body ul {
  margin: 4px 0 4px 18px;
  padding: 0;
}

.concept-body li {
  margin: 2px 0;
}

.concept-body .hint {
  color: var(--td-warning-color);
}

.crs-vars-section {
  margin-top: 4px;
}
.highlight-focus {
  background: var(--td-brand-color-light);
  border-radius: 3px;
  padding: 8px 6px;
  transition: background 0.3s ease;
}

.crs-vars-header {
  display: flex;
  align-items: center;
  margin-bottom: 4px;
}

.crs-vars-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--td-text-color-primary);
}
</style>
