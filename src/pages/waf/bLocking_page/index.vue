<template>
  <div>
    <t-card class="list-card-container">
      <t-row justify="space-between">
        <div class="left-operation-container">
          <t-button @click="handleAdd">{{ t('page.blocking_page.button_add_blocking_page') }}</t-button>
          <t-button variant="outline" @click="openGlobalResponseDialog('not_match_website')">{{ t('page.blocking_page.unmatched.title') }}</t-button>
          <t-button variant="outline" @click="openGlobalResponseDialog('backend_unavailable')">{{ t('page.blocking_page.backend_unavailable.title') }}</t-button>
        </div>
        <div class="right-operation-container">
          <t-form :data="searchformData" layout="inline" colon :style="{ marginBottom: '8px' }">
            <t-form-item>
              <t-button theme="primary" :style="{ marginLeft: '8px' }" @click="getList()">
                {{ t('common.search') }}
              </t-button>
            </t-form-item>
          </t-form>
        </div>
      </t-row>
      <help-block :summary="t('page.blocking_page.alert_message')" doc="guide/BlockingPage" />
      <div class="table-container">
        <t-table
          :columns="columns"
          :data="data"
          :row-key="rowKey"
          vertical-align="top"
          hover
          :pagination="pagination"
          :loading="dataLoading"
          @page-change="rehandlePageChange"
        >
          <template #host_code="{ row }">
            <span>{{ host_dic[row.host_code] }}</span>
          </template>
          <template #attack_type="{ row }">
            <span>{{ getAttackTypeLabel(row.attack_type) }}</span>
          </template>
          <template #response_code="{ row }">
            <span>{{ row.blocking_type === 'backend_unavailable' ? t('page.blocking_page.backend_unavailable.response_code') : row.response_code }}</span>
          </template>
          <template #content_priority="{ row }">
            <div class="priority-cell">
              <t-tag :theme="getContentPriorityTheme(row)" variant="light" size="small">
                {{ getContentPriorityLabel(getEffectiveContentPriority(row)) }}
              </t-tag>
              <t-tag v-if="isOrigin403OverrideRow(row)" theme="warning" variant="light" size="small">
                {{ t('page.blocking_page.content_priority_warn_403') }}
              </t-tag>
            </div>
          </template>
          <template #response_header="{ row }">
            <span v-for="(header, idx) in parseHeaders(row.response_header)" :key="idx">{{ header.name }}={{ header.value }}&nbsp;</span>
          </template>
          <template #op="slotProps">
            <a class="t-button-link" @click="handleClickEdit(slotProps)">{{ t('common.edit') }}</a>
            <a class="t-button-link" @click="handleClickDelete(slotProps)">{{ t('common.delete') }}</a>
          </template>
        </t-table>
      </div>
    </t-card>

    <t-dialog v-model:visible="addFormVisible" :header="t('common.new')" :width="780" :footer="false">
      <t-form :data="formData" :rules="rules" :label-width="180" @submit="onSubmit">
        <t-form-item :label="t('page.blocking_page.blocking_page_name')" name="blocking_page_name">
          <t-input v-model="formData.blocking_page_name" :style="{ width: '480px' }" />
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.host_code')" name="host_code">
          <t-select v-model="formData.host_code" clearable :style="{ width: '480px' }">
            <t-option v-for="(item, index) in host_dic" :key="index" :value="index" :label="item">
              {{ item }}
            </t-option>
          </t-select>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.attack_type')" name="attack_type">
          <t-select v-model="formData.attack_type" clearable :style="{ width: '480px' }" @change="handleAddAttackTypeChange">
            <t-option v-for="item in attackTypeOptions" :key="item.value" :value="item.value" :label="item.label">
              {{ item.label }}
            </t-option>
          </t-select>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.response_code')" name="response_code">
          <t-input v-model="formData.response_code" :style="{ width: '480px' }" @change="handleAddResponseCodeChange" />
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.content_priority')" name="content_priority">
          <div :style="{ width: '480px' }">
            <t-radio-group v-model="formData.content_priority" :disabled="Boolean(formData.attack_type)" @change="addPriorityTouched = true">
              <t-radio-button v-for="item in contentPriorityOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </t-radio-button>
            </t-radio-group>
            <div class="priority-tip">
              <div v-if="formData.attack_type" class="priority-tip-lock">{{ t('page.blocking_page.content_priority_desc.attack_type_locked') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.waf_only') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.backend') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.samwaf') }}</div>
              <div class="priority-tip-note">{{ t('page.blocking_page.content_priority_desc.note') }}</div>
            </div>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.response_content')" name="response_content">
          <div style="width: 100%">
            <t-radio-group v-model="previewModeAdd" variant="default-filled" size="small" style="margin-bottom: 8px">
              <t-radio-button value="code">{{ t('page.blocking_page.editor_mode.code') }}</t-radio-button>
              <t-radio-button value="preview">{{ t('page.blocking_page.editor_mode.preview') }}</t-radio-button>
            </t-radio-group>
            <div class="priority-tip">{{ t('page.blocking_page.template_variables') }}</div>
            <t-textarea
              v-show="previewModeAdd === 'code'"
              v-model="formData.response_content"
              name="response_content"
              :autosize="{ minRows: 10, maxRows: 11 }"
            />
            <!-- sandbox 置空：预览框内不允许执行脚本、不同源，避免模板里的 JS 在管理端被执行 -->
            <iframe v-show="previewModeAdd === 'preview'" class="preview-frame" sandbox="" :srcdoc="previewHtmlAdd"></iframe>
          </div>
        </t-form-item>
        <t-form-item :label="t('page.blocking_page.response_header')" name="response_header">
          <div style="width: 100%">
            <div style="width: 100%; margin-top: 10px; margin-bottom: 10px">
              <t-button variant="outline" style="width: 100%" @click="addResponseHeader">{{ t('common.add') }}</t-button>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 10px">
              <div v-for="(header, index) in response_header_list" :key="index" style="display: flex; gap: 10px">
                <t-input v-model="header.name" :style="{ width: '220px' }" :placeholder="t('common.http_header.name')" />
                <t-input v-model="header.value" :style="{ width: '220px' }" :placeholder="t('common.http_header.value')" />
              </div>
            </div>
          </div>
        </t-form-item>

        <t-form-item style="float: right">
          <t-button variant="outline" @click="onClickCloseBtn">{{ t('common.close') }}</t-button>
          <t-button theme="primary" type="submit">{{ t('common.confirm') }}</t-button>
        </t-form-item>
      </t-form>
    </t-dialog>

    <t-dialog v-model:visible="editFormVisible" :header="t('common.edit')" :width="780" :footer="false">
      <t-form :data="formEditData" :rules="rules" :label-width="180" @submit="onSubmitEdit">
        <t-form-item :label="t('page.blocking_page.blocking_page_name')" name="blocking_page_name">
          <t-input v-model="formEditData.blocking_page_name" :style="{ width: '480px' }" />
        </t-form-item>
        <t-form-item :label="t('page.blocking_page.host_code')" name="host_code">
          <t-select v-model="formEditData.host_code" clearable :style="{ width: '480px' }">
            <t-option v-for="(item, index) in host_dic" :key="index" :value="index" :label="item">
              {{ item }}
            </t-option>
          </t-select>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.attack_type')" name="attack_type">
          <t-select v-model="formEditData.attack_type" clearable :style="{ width: '480px' }" @change="handleEditAttackTypeChange">
            <t-option v-for="item in attackTypeOptions" :key="item.value" :value="item.value" :label="item.label">
              {{ item.label }}
            </t-option>
          </t-select>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.response_code')" name="response_code">
          <t-input v-model="formEditData.response_code" :style="{ width: '480px' }" />
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.content_priority')" name="content_priority">
          <div :style="{ width: '480px' }">
            <t-radio-group v-model="formEditData.content_priority" :disabled="Boolean(formEditData.attack_type)">
              <t-radio-button v-for="item in contentPriorityOptions" :key="item.value" :value="item.value">
                {{ item.label }}
              </t-radio-button>
            </t-radio-group>
            <div class="priority-tip">
              <div v-if="formEditData.attack_type" class="priority-tip-lock">{{ t('page.blocking_page.content_priority_desc.attack_type_locked') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.waf_only') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.backend') }}</div>
              <div>{{ t('page.blocking_page.content_priority_desc.samwaf') }}</div>
              <div class="priority-tip-note">{{ t('page.blocking_page.content_priority_desc.note') }}</div>
            </div>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.response_content')" name="response_content">
          <div style="width: 100%">
            <t-radio-group v-model="previewModeEdit" variant="default-filled" size="small" style="margin-bottom: 8px">
              <t-radio-button value="code">{{ t('page.blocking_page.editor_mode.code') }}</t-radio-button>
              <t-radio-button value="preview">{{ t('page.blocking_page.editor_mode.preview') }}</t-radio-button>
            </t-radio-group>
            <div class="priority-tip">{{ t('page.blocking_page.template_variables') }}</div>
            <t-textarea
              v-show="previewModeEdit === 'code'"
              v-model="formEditData.response_content"
              name="response_content"
              :autosize="{ minRows: 10, maxRows: 11 }"
            />
            <!-- sandbox 置空：预览框内不允许执行脚本、不同源，避免模板里的 JS 在管理端被执行 -->
            <iframe v-show="previewModeEdit === 'preview'" class="preview-frame" sandbox="" :srcdoc="previewHtmlEdit"></iframe>
          </div>
        </t-form-item>

        <t-form-item :label="t('page.blocking_page.response_header')" name="response_header">
          <div style="width: 100%">
            <div style="width: 100%; margin-top: 10px; margin-bottom: 10px">
              <t-button variant="outline" style="width: 100%" @click="addResponseHeader">{{ t('common.add') }}</t-button>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 10px">
              <div v-for="(header, index) in response_header_list" :key="index" style="display: flex; gap: 10px">
                <t-input v-model="header.name" :style="{ width: '220px' }" :placeholder="t('common.http_header.name')" />
                <t-input v-model="header.value" :style="{ width: '220px' }" :placeholder="t('common.http_header.value')" />
              </div>
            </div>
          </div>
        </t-form-item>
        <t-form-item style="float: right">
          <t-button variant="outline" @click="onClickCloseEditBtn">{{ t('common.close') }}</t-button>
          <t-button theme="primary" type="submit">{{ t('common.confirm') }}</t-button>
        </t-form-item>
      </t-form>
    </t-dialog>

    <t-dialog
      v-model:visible="globalResponseVisible"
      :header="t(`${globalResponseConfig.i18n}.title`)"
      :width="780"
      :footer="false"
      :close-on-overlay-click="!globalResponseSaving"
      :close-on-esc-keydown="!globalResponseSaving"
      :close-btn="!globalResponseSaving"
    >
      <p>{{ t(`${globalResponseConfig.i18n}.description`) }}</p>
      <div style="width: 100%">
        <t-radio-group v-model="globalResponseTab" variant="default-filled" size="small" style="margin-bottom: 8px">
          <t-radio-button value="edit">{{ t('page.blocking_page.editor_mode.code') }}</t-radio-button>
          <t-radio-button value="preview">{{ t('page.blocking_page.editor_mode.preview') }}</t-radio-button>
        </t-radio-group>
        <div class="priority-tip">{{ t(`${globalResponseConfig.i18n}.builtin_tip`) }}</div>
        <div class="priority-tip">{{ t(`${globalResponseConfig.i18n}.variable_tip`) }}</div>
        <p v-if="globalResponseLoadError" role="alert">{{ t('page.blocking_page.global_response.load_failed') }}</p>
        <p v-else-if="builtinLoadError" class="priority-tip" role="alert">
          {{ t(globalResponseConfig.builtinError) }}
        </p>
        <t-textarea
          v-show="globalResponseTab === 'edit'"
          v-model="globalResponseData.response_content"
          :disabled="globalResponseLoading || globalResponseLoadError || globalResponseSaving"
          :placeholder="t('page.blocking_page.global_response.placeholder')"
          :autosize="{ minRows: 12, maxRows: 20 }"
          @change="globalResponseEdited = true"
        />
        <!-- sandbox 置空：预览框内不允许执行脚本、不同源，避免模板里的 JS 在管理端被执行 -->
        <iframe v-show="globalResponseTab === 'preview'" class="global-response-preview-frame" sandbox="" :srcdoc="globalResponsePreviewHtml"></iframe>
      </div>
      <div class="global-response-actions">
        <t-button
          variant="outline"
          :disabled="globalResponseLoading || globalResponseLoadError || globalResponseSaving || !builtinResponseHtml"
          @click="globalResponseData.response_content = builtinResponseHtml"
        >{{ t('page.blocking_page.global_response.clear') }}</t-button>
        <t-button variant="outline" :disabled="globalResponseSaving" @click="globalResponseVisible = false">{{ t('common.close') }}</t-button>
        <t-button
          theme="primary"
          :loading="globalResponseSaving"
          :disabled="!canSaveGlobalResponse"
          @click="saveGlobalResponse"
        >{{ t('common.confirm') }}</t-button>
      </div>
    </t-dialog>

    <t-dialog
      v-model:visible="confirmVisible"
      :header="t('common.confirm_delete')"
      :body="confirmBody"
      :on-cancel="onCancel"
      @confirm="onConfirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import DOMPurify from 'dompurify';
import { useI18n } from 'vue-i18n';
import { MessagePlugin, type FormProps, type PageInfo, type TableProps } from 'tdesign-vue-next';
import { allhost } from '@/apis/host';
import {
  wafBlockingPageListApi,
  wafBlockingPageDelApi,
  wafBlockingPageEditApi,
  wafBlockingPageAddApi,
  wafBlockingPageDetailApi,
  wafBlockingPageUnmatchedBuiltinApi,
  wafBlockingPageBackendUnavailableBuiltinApi,
} from '@/apis/blocking_page';

const INITIAL_DATA = {
  blocking_page_name: '',
  blocking_type: 'other_block',
  attack_type: '',
  host_code: '',
  response_code: '403',
  response_header: '',
  response_content: '',
  content_priority: 'waf_only',
};

const INITIAL_GLOBAL_RESPONSE_DATA = {
  ...INITIAL_DATA,
  id: '',
  response_header: '[]',
};

const GLOBAL_RESPONSES = {
  not_match_website: {
    i18n: 'page.blocking_page.unmatched',
    responseCode: '403',
    loadBuiltin: wafBlockingPageUnmatchedBuiltinApi,
    requiresBuiltin: false,
    builtinError: 'page.blocking_page.global_response.preview_builtin_failed',
  },
  backend_unavailable: {
    i18n: 'page.blocking_page.backend_unavailable',
    responseCode: '503',
    loadBuiltin: wafBlockingPageBackendUnavailableBuiltinApi,
    requiresBuiltin: true,
    builtinError: 'page.blocking_page.backend_unavailable.builtin_failed',
  },
};
type GlobalResponseType = keyof typeof GLOBAL_RESPONSES;

function isGlobalResponseType(type: string): type is GlobalResponseType {
  return Object.prototype.hasOwnProperty.call(GLOBAL_RESPONSES, type);
}

const DEFAULT_HEADER_LIST = [{ name: 'Content-Type', value: 'text/html' }];

// 预览时用来替换模板占位符的演示数据（后端模板分隔符是 [[ ]]，变量形如 [[.SAMWAF_REQ_UUID]]）
const PREVIEW_PLACEHOLDER_VALUES: Record<string, string> = {
  SAMWAF_REQ_UUID: 'PREVIEW-0000-0000-0000',
  SAMWAF_IP: '203.0.113.10',
  SAMWAF_BACKEND_STATUS: '403 Forbidden',
  SAMWAF_BACKEND_CODE: '403',
  SAMWAF_HOST: 'notfound.example.com',
  SAMWAF_BACKEND_BODY: '{"code":403,"message":"forbidden"}',
};

const { t } = useI18n();

const addFormVisible = ref(false);
const editFormVisible = ref(false);
const confirmVisible = ref(false);
const formData = ref<Record<string, any>>({ ...INITIAL_DATA });
const formEditData = ref<Record<string, any>>({ ...INITIAL_DATA });

const globalResponseType = ref<GlobalResponseType>('not_match_website');
const globalResponseConfig = computed(() => GLOBAL_RESPONSES[globalResponseType.value]);
const globalResponseVisible = ref(false);
const globalResponseTab = ref<'edit' | 'preview'>('edit');
const globalResponseLoading = ref(false);
const globalResponseLoaded = ref(false);
const globalResponseLoadError = ref(false);
const globalResponseSaving = ref(false);
const globalResponseEdited = ref(false);
let globalResponseLoadSequence = 0;
const builtinResponseHtml = ref('');
const builtinLoadError = ref(false);
const globalResponseData = ref({ ...INITIAL_GLOBAL_RESPONSE_DATA });
const canSaveGlobalResponse = computed(() =>
  globalResponseVisible.value &&
  globalResponseLoaded.value &&
  !globalResponseLoading.value &&
  !globalResponseLoadError.value &&
  !globalResponseSaving.value &&
  Boolean(globalResponseData.value.host_code) &&
  // 需要确认后端支持该响应类型后才能保存。
  (!globalResponseConfig.value.requiresBuiltin || Boolean(builtinResponseHtml.value)),
);

const rules: FormProps['rules'] = {
  blocking_page_name: [{ required: true, message: t('common.placeholder') + t('page.blocking_page.blocking_page_name'), type: 'error' }],
  blocking_type: [{ required: true, message: t('common.placeholder') + t('page.blocking_page.blocking_type'), type: 'error' }],
  host_code: [{ required: true, message: t('common.placeholder') + t('page.blocking_page.host_code'), type: 'error' }],
};

const dataLoading = ref(false);
const data = ref<Record<string, any>[]>([]);
const rowKey = 'code';

const columns = computed<TableProps['columns']>(() => [
  { title: t('page.blocking_page.blocking_page_name'), width: 200, ellipsis: true, colKey: 'blocking_page_name' },
  { title: t('page.blocking_page.host_code'), width: 200, ellipsis: true, colKey: 'host_code' },
  { title: t('page.blocking_page.attack_type'), width: 150, ellipsis: true, colKey: 'attack_type' },
  { title: t('page.blocking_page.response_code'), width: 200, ellipsis: true, colKey: 'response_code' },
  { title: t('page.blocking_page.content_priority'), width: 260, ellipsis: false, colKey: 'content_priority' },
  { title: t('page.blocking_page.response_header'), width: 200, ellipsis: true, colKey: 'response_header' },
  { align: 'left', fixed: 'right', width: 200, colKey: 'op', title: t('common.op') },
]);

const pagination = reactive({ total: 0, current: 1, pageSize: 10 });
const searchformData = reactive({});
const deleteIdx = ref(-1);
const host_dic = ref<Record<string, string>>({});

// 攻击类型选项
const attackTypeOptions = computed(() => [
  { label: t('page.blocking_page.attack_type_option.default'), value: '' },
  { label: t('page.blocking_page.attack_type_option.cc_attack'), value: 'cc_attack' },
  { label: t('page.blocking_page.attack_type_option.sql_injection'), value: 'sql_injection' },
  { label: t('page.blocking_page.attack_type_option.xss_attack'), value: 'xss_attack' },
  { label: t('page.blocking_page.attack_type_option.scan_tool'), value: 'scan_tool' },
  { label: t('page.blocking_page.attack_type_option.rce_attack'), value: 'rce_attack' },
  { label: t('page.blocking_page.attack_type_option.dir_traversal'), value: 'dir_traversal' },
  { label: t('page.blocking_page.attack_type_option.bot_attack'), value: 'bot_attack' },
  { label: t('page.blocking_page.attack_type_option.sensitive_word'), value: 'sensitive_word' },
  { label: t('page.blocking_page.attack_type_option.ip_blocked'), value: 'ip_blocked' },
  { label: t('page.blocking_page.attack_type_option.url_blocked'), value: 'url_blocked' },
  { label: t('page.blocking_page.attack_type_option.anti_leech'), value: 'anti_leech' },
  { label: t('page.blocking_page.attack_type_option.custom_rule'), value: 'custom_rule' },
  { label: t('page.blocking_page.attack_type_option.owasp_rule'), value: 'owasp_rule' },
  { label: t('page.blocking_page.attack_type_option.plugin_block'), value: 'plugin_block' },
]);

// 内容优先级选项
const contentPriorityOptions = computed(() => [
  { label: t('page.blocking_page.content_priority_option.waf_only'), value: 'waf_only' },
  { label: t('page.blocking_page.content_priority_option.backend'), value: 'backend' },
  { label: t('page.blocking_page.content_priority_option.samwaf'), value: 'samwaf' },
]);
const addPriorityTouched = ref(false);

// 响应内容编辑区模式：code=HTML代码(默认) preview=样式预览
const previewModeAdd = ref<'code' | 'preview'>('code');
const previewModeEdit = ref<'code' | 'preview'>('code');

// 响应 header 编辑列表（新增/编辑共用）
const response_header_list = ref<{ name: string; value: string }[]>([...DEFAULT_HEADER_LIST]);

const confirmBody = computed(() => {
  if (deleteIdx.value > -1) {
    return t('common.data_delete_warning');
  }
  return '';
});

// 把模板占位符替换成演示数据后给预览用
function buildPreviewHtml(content: string, demo: Record<string, string> = {
  ...PREVIEW_PLACEHOLDER_VALUES,
  SAMWAF_BLOCK_INFO: t('page.blocking_page.preview_demo_block_info'),
}) {
  if (!content) {
    return '';
  }
  return DOMPurify.sanitize(content.replace(/\[\[\s*\.([A-Za-z0-9_]+)\s*\]\]/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(demo, key) ? demo[key] : match,
  ));
}

const previewHtmlAdd = computed(() => buildPreviewHtml(formData.value.response_content));
const previewHtmlEdit = computed(() => buildPreviewHtml(formEditData.value.response_content));

const globalResponsePreviewHtml = computed(() => {
  const custom = globalResponseData.value.response_content;
  const hasCustom = Boolean(custom.trim());
  const content = hasCustom ? custom : builtinResponseHtml.value;
  const demo = { SAMWAF_HOST: PREVIEW_PLACEHOLDER_VALUES.SAMWAF_HOST };
  if (globalResponseType.value === 'backend_unavailable') {
    return buildPreviewHtml(content, { ...demo, SAMWAF_STATUS_CODE: globalResponseConfig.value.responseCode });
  }
  return buildPreviewHtml(content, hasCustom ? undefined : demo);
});

function isCurrentGlobalResponseLoad(sequence: number) {
  return sequence === globalResponseLoadSequence && globalResponseVisible.value;
}

async function loadGlobalResponseBuiltin(type: GlobalResponseType, sequence: number) {
  try {
    const res = await GLOBAL_RESPONSES[type].loadBuiltin();
    if (!isCurrentGlobalResponseLoad(sequence)) return;
    if (res.code !== 0 || typeof res.data !== 'string' || !res.data.trim()) {
      builtinLoadError.value = true;
      return;
    }
    builtinResponseHtml.value = res.data;
    if (!globalResponseEdited.value && !globalResponseData.value.response_content.trim()) {
      globalResponseData.value.response_content = res.data;
    }
  } catch {
    if (isCurrentGlobalResponseLoad(sequence)) builtinLoadError.value = true;
  }
}

function findGlobalHostCode(hosts: Record<string, any>[]) {
  const marked = hosts.filter((host) => Number(host.global_host) === 1);
  const candidates = marked.length
    ? marked
    : hosts.filter((host) => host.pre_host === 'global:80' || host.label === 'global:80' || host.label === 'global');
  return candidates.length === 1 && typeof candidates[0].value === 'string' ? candidates[0].value : '';
}

async function openGlobalResponseDialog(type: GlobalResponseType) {
  if (globalResponseSaving.value) return;
  const sequence = ++globalResponseLoadSequence;
  globalResponseType.value = type;
  globalResponseTab.value = 'edit';
  globalResponseLoading.value = true;
  globalResponseLoaded.value = false;
  globalResponseLoadError.value = false;
  globalResponseEdited.value = false;
  builtinResponseHtml.value = '';
  builtinLoadError.value = false;
  globalResponseData.value = {
    ...INITIAL_GLOBAL_RESPONSE_DATA,
    blocking_page_name: t(`${globalResponseConfig.value.i18n}.title`),
    blocking_type: type,
    response_code: globalResponseConfig.value.responseCode,
  };
  globalResponseVisible.value = true;
  void loadGlobalResponseBuiltin(type, sequence);
  try {
    const hosts = await allhost();
    if (!isCurrentGlobalResponseLoad(sequence)) return;
    if (hosts.code !== 0 || !Array.isArray(hosts.data)) throw new Error('Unable to load websites');
    const globalHostCode = findGlobalHostCode(hosts.data);
    if (!globalHostCode) throw new Error('Global website is unavailable');
    globalResponseData.value.host_code = globalHostCode;
    const res = await wafBlockingPageListApi({
      host_code: globalHostCode,
      blocking_type: type,
      pageIndex: 1,
      pageSize: 1,
    });
    if (!isCurrentGlobalResponseLoad(sequence)) return;
    if (res.code !== 0 || !res.data || !(Array.isArray(res.data.list) || (res.data.list === null && res.data.total === 0))) {
      throw new Error('Unable to load response');
    }
    const record = (res.data.list || [])[0];
    if (record) {
      if (!record.id || record.host_code !== globalHostCode || record.blocking_type !== type) {
        throw new Error('Unexpected response record');
      }
      const savedContent = record.response_content || '';
      globalResponseData.value = {
        ...globalResponseData.value,
        ...record,
        // 已存正文为空时保留编辑区预填内容。
        response_content: savedContent.trim() ? savedContent : globalResponseData.value.response_content,
        response_header: record.response_header ?? '[]',
      };
    }
    globalResponseLoaded.value = true;
  } catch {
    if (isCurrentGlobalResponseLoad(sequence)) globalResponseLoadError.value = true;
  } finally {
    if (sequence === globalResponseLoadSequence) globalResponseLoading.value = false;
  }
}

async function saveGlobalResponse() {
  if (!canSaveGlobalResponse.value) return;
  globalResponseSaving.value = true;
  const draft = globalResponseData.value;
  const custom = draft.response_content.trim();
  const builtin = builtinResponseHtml.value.trim();
  const payload = {
    ...draft,
    blocking_type: globalResponseType.value,
    // 与内置页面一致或为空都按内置语义保存，避免无改动保存冻结模板。
    response_content: custom && custom !== builtin ? draft.response_content : '',
    response_code: globalResponseConfig.value.responseCode,
    attack_type: '',
    content_priority: 'samwaf',
  };
  try {
    const res = await (payload.id ? wafBlockingPageEditApi(payload) : wafBlockingPageAddApi(payload));
    if (res.code !== 0) {
      MessagePlugin.warning(res.msg || t('page.blocking_page.global_response.save_failed'));
      return;
    }
    MessagePlugin.success(res.msg);
    globalResponseVisible.value = false;
    pagination.current = 1;
    getList();
  } catch {
    MessagePlugin.warning(t('page.blocking_page.global_response.save_failed'));
  } finally {
    globalResponseSaving.value = false;
  }
}

function getEffectiveContentPriority(row: Record<string, any> | undefined): string {
  if (!row) return 'samwaf';
  if (row.attack_type && String(row.attack_type).trim() !== '') {
    return 'waf_only';
  }
  return row.content_priority || 'samwaf';
}

function getContentPriorityTheme(row: Record<string, any> | undefined): 'success' | 'primary' | 'default' {
  const p = getEffectiveContentPriority(row);
  if (p === 'waf_only') return 'success';
  if (p === 'backend') return 'primary';
  return 'default';
}

function isOrigin403OverrideRow(row: Record<string, any> | undefined): boolean {
  if (!row || isGlobalResponseType(row.blocking_type)) return false;
  if (row.attack_type && String(row.attack_type).trim() !== '') return false;
  if (String(row.response_code || '').trim() !== '403') return false;
  return getEffectiveContentPriority(row) !== 'waf_only';
}

function defaultPriorityForCode(responseCode: unknown): string {
  return String(responseCode ?? '').trim() === '403' ? 'waf_only' : 'backend';
}

function handleAddAttackTypeChange(val: unknown) {
  if (val) {
    formData.value.content_priority = 'waf_only';
  } else if (!addPriorityTouched.value) {
    formData.value.content_priority = defaultPriorityForCode(formData.value.response_code);
  }
}

function handleAddResponseCodeChange(val: unknown) {
  if (formData.value.attack_type) {
    formData.value.content_priority = 'waf_only';
    return;
  }
  if (!addPriorityTouched.value) {
    formData.value.content_priority = defaultPriorityForCode(val);
  }
}

function handleEditAttackTypeChange(val: unknown) {
  if (val) {
    formEditData.value.content_priority = 'waf_only';
  }
}

// 空值按运行态默认的"强制覆盖后端(samwaf)"显示
function getContentPriorityLabel(contentPriority: string) {
  const option = contentPriorityOptions.value.find((opt) => opt.value === (contentPriority || 'samwaf'));
  return option ? option.label : contentPriority;
}

function getAttackTypeLabel(attackType: string) {
  if (!attackType || attackType === '') {
    return t('page.blocking_page.attack_type_option.default');
  }
  const option = attackTypeOptions.value.find((opt) => opt.value === attackType);
  return option ? option.label : attackType;
}

function parseHeaders(headerJson: string): { name: string; value: string }[] {
  try {
    return JSON.parse(headerJson) || [];
  } catch {
    return [];
  }
}

function addResponseHeader() {
  response_header_list.value.push({ name: '', value: '' });
}

function loadHostList() {
  return new Promise<void>((resolve, reject) => {
    allhost()
      .then((res) => {
        if (res.code === 0) {
          (res.data as { value: string; label: string }[]).forEach((item) => {
            host_dic.value[item.value] = item.label;
          });
        }
        resolve();
      })
      .catch((e: Error) => {
        console.log(e);
        reject(e);
      });
  });
}

function getList() {
  dataLoading.value = true;
  wafBlockingPageListApi({
    pageSize: pagination.pageSize,
    pageIndex: pagination.current,
    ...searchformData,
  })
    .then((res) => {
      if (res.code === 0) {
        data.value = res.data.list ?? [];
        pagination.total = res.data.total;
      }
    })
    .catch((e: Error) => {
      console.log(e);
    })
    .finally(() => {
      dataLoading.value = false;
    });
}

function rehandlePageChange(pageInfo: PageInfo) {
  pagination.current = pageInfo.current;
  if (pagination.pageSize !== pageInfo.pageSize) {
    pagination.current = 1;
    pagination.pageSize = pageInfo.pageSize;
  }
  getList();
}

function handleClickEdit(e: { row: Record<string, any> }) {
  const type = e.row.blocking_type;
  if (isGlobalResponseType(type)) {
    openGlobalResponseDialog(type);
    return;
  }
  editFormVisible.value = true;
  previewModeEdit.value = 'code';
  response_header_list.value = parseHeaders(e.row.response_header);
  getDetail(e.row.id);
}

function handleAdd() {
  addFormVisible.value = true;
  previewModeAdd.value = 'code';
  addPriorityTouched.value = false;
  formData.value = { ...INITIAL_DATA };
  response_header_list.value = [...DEFAULT_HEADER_LIST.map((h) => ({ ...h }))];
}

const onSubmit: FormProps['onSubmit'] = ({ firstError }) => {
  if (firstError) {
    MessagePlugin.warning(firstError);
    return;
  }
  response_header_list.value = response_header_list.value.filter((header) => header.name.trim() !== '');
  if (response_header_list.value.length <= 0) {
    MessagePlugin.warning(t('page.blocking_page.header_required'));
    return;
  }
  formData.value.response_header = JSON.stringify(response_header_list.value);
  if (formData.value.attack_type) {
    formData.value.content_priority = 'waf_only';
  }
  wafBlockingPageAddApi({ ...formData.value })
    .then((res) => {
      if (res.code === 0) {
        MessagePlugin.success(res.msg);
        addFormVisible.value = false;
        pagination.current = 1;
        getList();
      } else {
        MessagePlugin.warning(res.msg);
      }
    })
    .catch((e: Error) => console.log(e));
};

const onSubmitEdit: FormProps['onSubmit'] = ({ firstError }) => {
  if (firstError) {
    MessagePlugin.warning(firstError);
    return;
  }
  response_header_list.value = response_header_list.value.filter((header) => header.name.trim() !== '');
  if (response_header_list.value.length <= 0) {
    MessagePlugin.warning(t('page.blocking_page.header_required'));
    return;
  }
  formEditData.value.response_header = JSON.stringify(response_header_list.value);
  if (formEditData.value.attack_type) {
    formEditData.value.content_priority = 'waf_only';
  }
  wafBlockingPageEditApi({ ...formEditData.value })
    .then((res) => {
      if (res.code === 0) {
        MessagePlugin.success(res.msg);
        editFormVisible.value = false;
        getList();
      } else {
        MessagePlugin.warning(res.msg);
      }
    })
    .catch((e: Error) => console.log(e));
};

function onClickCloseBtn() {
  addFormVisible.value = false;
  formData.value = { ...INITIAL_DATA };
}

function onClickCloseEditBtn() {
  editFormVisible.value = false;
  formEditData.value = { ...INITIAL_DATA };
}

function handleClickDelete(e: { rowIndex: number }) {
  deleteIdx.value = e.rowIndex;
  confirmVisible.value = true;
}

function onConfirmDelete() {
  confirmVisible.value = false;
  const { id } = data.value[deleteIdx.value];
  wafBlockingPageDelApi({ id })
    .then((res) => {
      if (res.code === 0) {
        getList();
        MessagePlugin.success(res.msg);
      } else {
        MessagePlugin.warning(res.msg);
      }
    })
    .catch((e: Error) => console.log(e));
  resetIdx();
}

function onCancel() {
  resetIdx();
}

function resetIdx() {
  deleteIdx.value = -1;
}

function getDetail(id: string | number) {
  wafBlockingPageDetailApi({ id })
    .then((res) => {
      if (res.code === 0) {
        formEditData.value = {
          ...res.data,
          // attack_type 为空值时显示为空字符串，匹配"通用"选项
          attack_type: res.data.attack_type || '',
          // 指定攻击类型固定为 waf_only；老数据没有该字段，按运行态的"强制覆盖后端(samwaf)"回填
          content_priority: res.data.attack_type ? 'waf_only' : (res.data.content_priority || 'samwaf'),
        };
      }
    })
    .catch((e: Error) => console.log(e));
}


onMounted(() => {
  loadHostList().then(() => {
    getList();
  });
});
</script>

<style scoped>
.left-operation-container {
  padding: 0 0 6px 0;
  margin-bottom: 16px;
}

.priority-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.priority-tip {
  margin-top: 8px;
  font-size: 12px;
  line-height: 20px;
  color: var(--td-text-color-secondary);
}

.priority-tip-lock {
  margin-bottom: 4px;
  color: var(--td-warning-color);
}

.priority-tip-note {
  margin-top: 4px;
  color: var(--td-text-color-placeholder);
}

.preview-frame {
  width: 100%;
  height: 320px;
  border: 1px solid var(--td-component-border);
  border-radius: var(--td-radius-default);
  background-color: #fff;
}

.global-response-preview-frame {
  width: 100%;
  height: 440px;
  border: 1px solid var(--td-component-border);
  border-radius: var(--td-radius-default);
  background-color: #fff;
}

.global-response-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}
</style>
