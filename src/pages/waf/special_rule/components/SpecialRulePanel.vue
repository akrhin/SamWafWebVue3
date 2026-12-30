<template>
  <div>
    <div class="header-bar">
      <div>
        <span v-if="!embed" class="page-title">{{ t('page.special_rule.title') }}</span>
        <t-tag theme="primary" variant="light" size="small" :style="embed ? '' : 'margin-left: 10px'">
          {{ t('page.special_rule.pack_version', { version: packVersion || 'builtin' }) }}
        </t-tag>
        <t-tag v-if="locked" theme="warning" variant="light" size="small" style="margin-left: 6px">
          {{ t('page.special_rule.locked_tag') }}
        </t-tag>
        <t-button
          theme="default"
          variant="outline"
          size="small"
          style="margin-left: 8px"
          :loading="checkingUpdate"
          @click="handleCheckUpdate"
        >
          {{ t('page.special_rule.check_update') }}
        </t-button>
        <t-button
          v-if="locked"
          theme="default"
          variant="text"
          size="small"
          style="margin-left: 4px"
          :loading="reloading"
          @click="handleReloadDisk"
        >
          {{ t('page.special_rule.reload') }}
        </t-button>
      </div>
      <div class="header-actions">
        <t-button theme="default" size="small" @click="batchSetObserve">{{ t('page.special_rule.batch_observe') }}</t-button>
        <t-button theme="default" size="small" @click="handleReset">
          {{ isSite ? t('page.special_rule.reset_follow_global') : t('page.special_rule.reset_recommended') }}
        </t-button>
        <t-button theme="primary" size="small" :loading="saving" @click="handleSave">
          {{ t('page.special_rule.save_apply') }}
        </t-button>
      </div>
    </div>

    <t-alert
      theme="info"
      style="margin-bottom: 12px"
      :message="t('page.special_rule.alert_desc')"
    />

    <div class="toolbar">
      <div class="toolbar-left">
        <template v-if="!lockedSite">
          <span class="scope-label">{{ t('page.special_rule.scope_label') }}</span>
          <t-select
            v-model="selectedHostCode"
            style="width: 260px"
            filterable
            @change="onScopeChange"
          >
            <t-option value="" :label="t('page.special_rule.scope_global_default')" />
            <t-option
              v-for="h in hostOptions"
              :key="h.value"
              :value="h.value"
              :label="t('page.special_rule.scope_site', { name: h.label })"
            />
          </t-select>
        </template>

        <t-select v-model="categoryFilter" style="width: 185px" @change="resetPage">
          <t-option value="all" :label="t('page.special_rule.category_all')" />
          <t-option value="10" :label="t('page.special_rule.category_10')" />
          <t-option value="20" :label="t('page.special_rule.category_20')" />
          <t-option value="30" :label="t('page.special_rule.category_30')" />
        </t-select>

        <t-input
          v-model="keyword"
          clearable
          :placeholder="t('page.special_rule.search_placeholder')"
          style="width: 220px"
          @change="resetPage"
        />

        <t-select v-model="effectiveFilter" style="width: 135px" @change="resetPage">
          <t-option value="all" :label="t('page.special_rule.effective_all')" />
          <t-option value="block" :label="t('page.special_rule.effective_block')" />
          <t-option value="observe" :label="t('page.special_rule.effective_observe')" />
          <t-option value="off" :label="t('page.special_rule.mode_off')" />
        </t-select>

        <t-select v-model="actionSettingFilter" style="width: 145px" @change="resetPage">
          <t-option value="all" :label="t('page.special_rule.action_filter_all')" />
          <t-option v-if="isSite" value="override" :label="t('page.special_rule.action_filter_override')" />
          <t-option v-if="isSite" value="inherit" :label="t('page.special_rule.follow_global')" />
          <t-option value="block" :label="t('page.special_rule.action_filter_block')" />
          <t-option value="observe" :label="t('page.special_rule.action_filter_observe')" />
          <t-option value="off" :label="t('page.special_rule.action_filter_off')" />
        </t-select>
      </div>

      <div v-if="!isSite" class="toolbar-right">
        <span class="scope-label">{{ t('page.special_rule.upgrade_policy_label') }}</span>
        <t-select v-model="upgradePolicy" style="width: 185px">
          <t-option value="recommended" :label="t('page.special_rule.policy_recommended')" />
          <t-option value="observe" :label="t('page.special_rule.policy_observe')" />
          <t-option value="off" :label="t('page.special_rule.policy_off')" />
        </t-select>
      </div>
    </div>

    <div class="stats-row">
      <div
        class="stat-box clickable"
        :class="{ 'is-active': effectiveFilter === 'block' }"
        @click="toggleEffectiveStat('block')"
      >
        <div class="stat-label">{{ t('page.special_rule.stat_block') }}</div>
        <div class="stat-val danger">{{ stats.block }}</div>
      </div>
      <div
        class="stat-box clickable"
        :class="{ 'is-active': effectiveFilter === 'observe' }"
        @click="toggleEffectiveStat('observe')"
      >
        <div class="stat-label">{{ t('page.special_rule.stat_observe') }}</div>
        <div class="stat-val warn">{{ stats.observe }}</div>
      </div>
      <div
        class="stat-box clickable"
        :class="{ 'is-active': effectiveFilter === 'off' }"
        @click="toggleEffectiveStat('off')"
      >
        <div class="stat-label">{{ t('page.special_rule.stat_off') }}</div>
        <div class="stat-val muted">{{ stats.off }}</div>
      </div>
      <div
        class="stat-box"
        :class="{ clickable: isSite, 'is-active': isSite && actionSettingFilter === 'override' }"
        @click="isSite && toggleOverrideStat()"
      >
        <div class="stat-label">{{ isSite ? t('page.special_rule.stat_override') : t('page.special_rule.stat_total') }}</div>
        <div class="stat-val primary">{{ isSite ? stats.override : rules.length }}</div>
      </div>
    </div>

    <div class="rule-table-wrap">
    <t-table
      row-key="id"
      :data="pagedRules"
      :columns="tableColumns"
      :loading="loading"
      :pagination="tablePagination"
      :filter-value="tableFilterValue"
      hover
      size="medium"
      @page-change="onPageChange"
      @filter-change="onTableFilterChange"
    >
      <template #id="{ row }">
        <div class="rule-id-text">{{ row.id }}</div>
        <t-tag size="small" variant="light" theme="default">{{ row.since }}</t-tag>
      </template>

      <template #name="{ row }">
        <div class="rule-name">{{ row.name }}</div>
        <div v-if="row.cves && row.cves.length" class="cve-row">
          <t-tag
            v-for="cve in row.cves"
            :key="cve"
            size="small"
            variant="outline"
            theme="default"
            style="margin-right: 4px; font-family: monospace"
          >
            {{ cve }}
          </t-tag>
        </div>
        <div class="rule-summary">{{ row.summary }}</div>
      </template>

      <template #phase_label="{ row }">
        <t-tag size="small" theme="primary" variant="light">{{ row.phase_label }}</t-tag>
      </template>

      <template #risk_level="{ row }">
        <t-tag
          size="small"
          variant="light"
          :theme="row.risk_level >= 3 ? 'danger' : 'warning'"
        >
          {{ row.risk_level >= 3 ? t('page.special_rule.risk_critical') : t('page.special_rule.risk_medium') }}
        </t-tag>
      </template>

      <template #effective="{ row }">
        <t-tag
          size="small"
          variant="light"
          :theme="effectiveTheme(calcEffective(row))"
        >
          {{ effectiveLabel(calcEffective(row), row.phase === 'response') }}
        </t-tag>
        <div v-if="isSite" class="inherit-hint">
          {{ editActions[row.id] === 'inherit' ? t('page.special_rule.follow_global') : t('page.special_rule.site_overridden') }}
        </div>
      </template>

      <template #action_ctrl="{ row }">
        <t-radio-group
          v-model="editActions[row.id]"
          variant="default-filled"
          size="small"
        >
          <t-radio-button v-if="isSite" value="inherit">{{ t('page.special_rule.follow_global') }}</t-radio-button>
          <t-radio-button value="off">{{ t('page.special_rule.mode_off') }}</t-radio-button>
          <t-radio-button value="observe">{{ t('page.special_rule.mode_observe') }}</t-radio-button>
          <t-radio-button value="block">
            {{ row.phase === 'response' ? t('page.special_rule.action_mask_block_short') : t('page.special_rule.mode_block') }}
          </t-radio-button>
        </t-radio-group>
      </template>

      <template #op="{ row }">
        <t-link theme="primary" hover="color" @click="openDetail(row)">{{ t('page.special_rule.detail') }}</t-link>
      </template>
    </t-table>
    </div>

    <t-drawer
      v-model:visible="drawerVisible"
      :header="currentRule ? currentRule.id + ' · ' + currentRule.name : t('page.special_rule.detail_title')"
      size="min(480px, 100vw)"
      :footer="false"
      :z-index="3000"
    >
      <div v-if="currentRule" class="drawer-content">
        <div class="kv-row">
          <span class="kv-key">{{ t('page.special_rule.rule_code_label') }}</span>
          <code>{{ currentRule.id }}</code>{{ t('page.special_rule.rule_code_hint') }}
        </div>
        <div class="kv-row">
          <span class="kv-key">{{ t('page.special_rule.related_cve_label') }}</span>
          <template v-if="currentRule.cves && currentRule.cves.length">
            <t-tag
              v-for="c in currentRule.cves"
              :key="c"
              size="small"
              variant="outline"
              style="margin-right: 4px"
            >
              {{ c }}
            </t-tag>
          </template>
          <span v-else class="muted-text">{{ t('page.special_rule.no_cve') }}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">{{ t('page.special_rule.category_label') }}</span>
          <span>{{ t('page.special_rule.category_segment', { category: currentRule.category, name: currentRule.category_name }) }}</span>
        </div>
        <div class="kv-row">
          <span class="kv-key">{{ t('page.special_rule.phase_label') }}</span>
          <t-tag size="small" theme="primary" variant="light">{{ currentRule.phase_label }}</t-tag>
        </div>
        <div class="kv-row">
          <span class="kv-key">{{ t('page.special_rule.log_tag_label') }}</span>
          <code>{{ t('page.special_rule.log_tag_value', { code: currentRule.id, name: currentRule.short_name }) }}</code>
        </div>
        <t-divider />
        <div class="detail-section-title">{{ t('page.special_rule.detail_section_principle') }}</div>
        <p class="detail-text">{{ currentRule.detail }}</p>
        <div class="detail-section-title">{{ t('page.special_rule.detail_section_fp') }}</div>
        <t-alert theme="info" :message="currentRule.fp_tip" />
      </div>
    </t-drawer>

    <t-dialog
      v-model:visible="upgradeDialogVisible"
      :header="t('page.special_rule.upgrade_dialog_title')"
      width="min(760px, calc(100vw - 32px))"
      :footer="false"
      :z-index="3000"
    >
      <div v-if="upgradeInfo" class="upgrade-box">
        <div class="upgrade-meta">
          <span>{{ t('page.special_rule.current_version_label') }}<strong>{{ upgradeInfo.current_version }}</strong></span>
          <span style="margin-left: 18px">{{ t('page.special_rule.latest_version_label') }}<strong>{{ upgradeInfo.latest_version }}</strong></span>
          <t-tag theme="success" variant="light" size="small" style="margin-left: 12px">
            {{ t('page.special_rule.signature_verified', { key: upgradeInfo.key_id }) }}
          </t-tag>
        </div>

        <t-alert
          v-if="upgradeInfo.locked"
          theme="warning"
          style="margin-bottom: 12px"
          :message="t('page.special_rule.locked_alert')"
        />
        <t-alert
          v-else-if="!upgradeInfo.need_update"
          theme="success"
          style="margin-bottom: 12px"
          :message="t('page.special_rule.latest_alert')"
        />
        <t-alert
          v-else
          theme="info"
          style="margin-bottom: 12px"
          :message="upgradeInfo.changelog || t('page.special_rule.changelog_fallback')"
        />

        <div v-if="upgradeInfo.changes && upgradeInfo.changes.length" class="changes-section">
          <div class="changes-title">{{ t('page.special_rule.changes_title', { count: upgradeInfo.changes.length }) }}</div>
          <div class="changes-list">
            <div v-for="c in upgradeInfo.changes" :key="c.id + c.change_type" class="change-item">
              <div class="change-head">
                <t-tag
                  size="small"
                  variant="light"
                  :theme="c.change_type === 'added' ? 'success' : (c.change_type === 'deprecated' ? 'default' : 'primary')"
                >
                  {{ c.change_type === 'added' ? t('page.special_rule.change_added') : (c.change_type === 'deprecated' ? t('page.special_rule.change_deprecated') : t('page.special_rule.change_optimized')) }}
                </t-tag>
                <code class="change-id">{{ c.id }}</code>
                <strong>{{ c.name }}</strong>
                <t-tag
                  v-for="cve in (c.cves || [])"
                  :key="cve"
                  size="small"
                  variant="outline"
                  theme="default"
                  style="font-family: monospace"
                >
                  {{ cve }}
                </t-tag>
              </div>
              <div v-if="c.summary" class="change-summary">{{ c.summary }}</div>
            </div>
          </div>
        </div>

        <div class="upgrade-footer">
          <t-button theme="default" @click="upgradeDialogVisible = false">{{ t('page.special_rule.close') }}</t-button>
          <t-button
            v-if="upgradeInfo.need_update && !upgradeInfo.locked"
            theme="primary"
            :loading="applyingUpdate"
            @click="handleApplyUpdate"
          >
            {{ t('page.special_rule.apply_update') }}
          </t-button>
        </div>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { MessagePlugin } from 'tdesign-vue-next';
import { useI18n } from 'vue-i18n';
import { allhost } from '@/apis/host';
import { hostDisplayLabel } from '@/utils/wafLabels';
import {
  wafSpecialRuleListApi,
  wafSpecialRuleSaveApi,
  wafSpecialRuleResetApi,
  wafSpecialRuleUpdateCheckApi,
  wafSpecialRuleUpdateApplyApi,
  wafSpecialRuleReloadApi,
} from '@/apis/special_rule';

const props = withDefaults(
  defineProps<{
    propHostCode?: string;
    lockedSite?: boolean;
    embed?: boolean;
  }>(),
  {
    propHostCode: '',
    lockedSite: false,
    embed: false,
  },
);

const emit = defineEmits<{
  (e: 'saved'): void;
}>();

const { t, te, locale } = useI18n();

// Built-in rule metadata comes from the backend in Chinese; for known ids
// substitute localized fields, while new/unknown rules are shown as delivered.
function localizeBuiltinRule(rule: any) {
  if (!rule || !rule.id) return rule;
  // New backend sets localized=true and already returns fields in the request language (incl. new rules).
  if (rule.localized === true) return rule;
  if (String(locale.value || '').toLowerCase().startsWith('zh')) return rule;
  const id = String(rule.id).replace(/-/g, '_');
  const f = (field: string, fallback: any) => {
    const key = `page.special_rule.builtin.${id}.${field}`;
    return te(key) ? t(key) : fallback;
  };
  return {
    ...rule,
    short_name: f('short_name', rule.short_name),
    name: f('name', rule.name),
    category_name: f('category_name', rule.category_name),
    phase_label: f('phase_label', rule.phase_label),
    detail: f('detail', rule.detail),
    fp_tip: f('fp_tip', rule.fp_tip),
    summary: f('summary', rule.summary),
  };
}

const loading = ref(false);
const saving = ref(false);
const checkingUpdate = ref(false);
const applyingUpdate = ref(false);
const reloading = ref(false);
const locked = ref(false);
const upgradeDialogVisible = ref(false);
const upgradeInfo = ref<any>(null);
const packVersion = ref('');
const upgradePolicy = ref('recommended');
const selectedHostCode = ref('');
const hostOptions = ref<Array<{ label: string; value: string }>>([]);
const categoryFilter = ref('all');
const effectiveFilter = ref('all');
const actionSettingFilter = ref('all');
const keyword = ref('');
const rules = ref<any[]>([]);
const editActions = ref<Record<string, string>>({});
const pageCurrent = ref(1);
const pageSize = ref(10);
const drawerVisible = ref(false);
const currentRule = ref<any>(null);

const isSite = computed(() => selectedHostCode.value !== '');

const tableColumns = computed<any[]>(() => {
  const actionFilterList = isSite.value
    ? [
        { label: t('page.special_rule.action_filter_override'), value: 'override' },
        { label: t('page.special_rule.follow_global'), value: 'inherit' },
        { label: t('page.special_rule.action_filter_block'), value: 'block' },
        { label: t('page.special_rule.action_filter_observe'), value: 'observe' },
        { label: t('page.special_rule.action_filter_off'), value: 'off' },
      ]
    : [
        { label: t('page.special_rule.action_filter_block'), value: 'block' },
        { label: t('page.special_rule.action_filter_observe'), value: 'observe' },
        { label: t('page.special_rule.action_filter_off'), value: 'off' },
      ];
  return [
    { colKey: 'id', title: t('page.special_rule.col_rule_code'), width: 150 },
    { colKey: 'name', title: t('page.special_rule.col_rule_name'), minWidth: 230 },
    { colKey: 'phase_label', title: t('page.special_rule.col_phase'), width: 140 },
    { colKey: 'risk_level', title: t('page.special_rule.col_risk'), width: 110 },
    {
      colKey: 'effective',
      title: t('page.special_rule.col_effective'),
      width: 160,
      filter: {
        type: 'single',
        resetValue: 'all',
        list: [
          { label: t('page.special_rule.effective_block'), value: 'block' },
          { label: t('page.special_rule.effective_observe'), value: 'observe' },
          { label: t('page.special_rule.mode_off'), value: 'off' },
        ],
      },
    },
    {
      colKey: 'action_ctrl',
      title: t('page.special_rule.col_action'),
      width: 255,
      filter: {
        type: 'single',
        resetValue: 'all',
        list: actionFilterList,
      },
    },
    { colKey: 'op', title: t('page.special_rule.col_op'), width: 100 },
  ];
});

const tableFilterValue = computed<Record<string, any>>(() => ({
  effective: effectiveFilter.value === 'all' ? undefined : effectiveFilter.value,
  action_ctrl: actionSettingFilter.value === 'all' ? undefined : actionSettingFilter.value,
}));

function calcEffective(row: any): string {
  const val = editActions.value[row.id];
  if (!isSite.value) return val || row.global_action;
  if (!val || val === 'inherit') return row.global_action;
  return val;
}

const filteredRules = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return rules.value.filter((r) => {
    if (categoryFilter.value !== 'all' && r.category !== categoryFilter.value) {
      return false;
    }
    const eff = calcEffective(r);
    if (effectiveFilter.value !== 'all' && eff !== effectiveFilter.value) {
      return false;
    }
    const actSetting = editActions.value[r.id] || (isSite.value ? 'inherit' : r.global_action);
    if (actionSettingFilter.value !== 'all') {
      if (actionSettingFilter.value === 'override') {
        if (!isSite.value || actSetting === 'inherit') return false;
      } else if (actSetting !== actionSettingFilter.value) {
        return false;
      }
    }
    if (kw) {
      const cveText = (r.cves || []).join(' ').toLowerCase();
      const hit =
        (r.id || '').toLowerCase().includes(kw) ||
        (r.name || '').toLowerCase().includes(kw) ||
        (r.summary || '').toLowerCase().includes(kw) ||
        cveText.includes(kw);
      if (!hit) return false;
    }
    return true;
  });
});

const tablePagination = computed(() => {
  const total = filteredRules.value.length;
  const maxPage = Math.max(1, Math.ceil(total / pageSize.value));
  const safeCurrent = Math.min(pageCurrent.value, maxPage);
  return {
    current: safeCurrent,
    pageSize: pageSize.value,
    total,
    pageSizeOptions: [10, 20, 50, 100],
    showJumper: true,
  };
});

const pagedRules = computed(() => {
  const { current, pageSize: ps } = tablePagination.value;
  const start = (current - 1) * ps;
  return filteredRules.value.slice(start, start + ps);
});

const stats = computed(() => {
  let block = 0;
  let observe = 0;
  let off = 0;
  let override = 0;
  rules.value.forEach((r) => {
    const eff = calcEffective(r);
    if (eff === 'block') block++;
    else if (eff === 'observe') observe++;
    else off++;
    if (isSite.value && editActions.value[r.id] && editActions.value[r.id] !== 'inherit') {
      override++;
    }
  });
  return { block, observe, off, override };
});

// Old backend labels the global site as 全局网站:0; new backend may send it localized.
function isGlobalHost(h: any): boolean {
  if (!h) return true;
  if (h.global_host === 1 || h.pre_host === '全局网站:0') return true;
  const lbl = String(h.label || '').trim();
  if (!lbl) return false;
  const globalLabel = hostDisplayLabel('全局网站:0');
  return (
    lbl === '全局网站:0' ||
    lbl.startsWith('全局网站') ||
    (!!globalLabel && (lbl === globalLabel || lbl.startsWith(globalLabel))) ||
    /^(Global site|All sites)/i.test(lbl)
  );
}

async function loadHosts() {
  try {
    const res: any = await allhost({});
    if (res && res.code === 0 && Array.isArray(res.data)) {
      hostOptions.value = res.data
        .filter((h: any) => h && h.value && h.value !== '0' && !isGlobalHost(h))
        .map((h: any) => ({ value: h.value, label: hostDisplayLabel(h.label || '') }));
    }
  } catch {
    // ignore
  }
}

async function loadRules() {
  loading.value = true;
  try {
    const res: any = await wafSpecialRuleListApi({ host_code: selectedHostCode.value });
    if (res && res.code === 0 && res.data) {
      packVersion.value = res.data.pack_version || '';
      locked.value = !!res.data.locked;
      upgradePolicy.value = res.data.upgrade_policy || 'recommended';
      rules.value = (res.data.rules || []).map(localizeBuiltinRule);
      const nextMap: Record<string, string> = {};
      rules.value.forEach((r: any) => {
        nextMap[r.id] = isSite.value ? r.site_action || 'inherit' : r.global_action || 'observe';
      });
      editActions.value = nextMap;
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_load_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_load_error'));
  } finally {
    loading.value = false;
  }
}

function onScopeChange() {
  pageCurrent.value = 1;
  effectiveFilter.value = 'all';
  actionSettingFilter.value = 'all';
  loadRules();
}

function resetPage() {
  pageCurrent.value = 1;
}

function toggleEffectiveStat(val: string) {
  effectiveFilter.value = effectiveFilter.value === val ? 'all' : val;
  pageCurrent.value = 1;
}

function toggleOverrideStat() {
  actionSettingFilter.value = actionSettingFilter.value === 'override' ? 'all' : 'override';
  pageCurrent.value = 1;
}

function onTableFilterChange(filters: Record<string, any>) {
  effectiveFilter.value = filters && filters.effective ? filters.effective : 'all';
  actionSettingFilter.value = filters && filters.action_ctrl ? filters.action_ctrl : 'all';
  pageCurrent.value = 1;
}

function onPageChange(pageInfo: { current: number; pageSize: number }) {
  pageCurrent.value = pageInfo.current;
  pageSize.value = pageInfo.pageSize;
}

function effectiveTheme(act: string): 'danger' | 'warning' | 'default' {
  if (act === 'block') return 'danger';
  if (act === 'observe') return 'warning';
  return 'default';
}

function effectiveLabel(act: string, isResp: boolean): string {
  if (act === 'block') return isResp ? t('page.special_rule.effective_label_mask_block') : t('page.special_rule.mode_block');
  if (act === 'observe') return t('page.special_rule.mode_observe');
  return t('page.special_rule.mode_off');
}

function batchSetObserve() {
  const next: Record<string, string> = { ...editActions.value };
  rules.value.forEach((r) => {
    next[r.id] = 'observe';
  });
  editActions.value = next;
  MessagePlugin.info(t('page.special_rule.msg_batch_observe'));
}

async function handleSave() {
  saving.value = true;
  try {
    const res: any = await wafSpecialRuleSaveApi({
      host_code: selectedHostCode.value,
      actions: editActions.value,
      upgrade_policy: isSite.value ? '' : upgradePolicy.value,
    });
    if (res && res.code === 0) {
      MessagePlugin.success(res.msg || t('page.special_rule.msg_save_success'));
      await loadRules();
      emit('saved');
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_save_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_save_error'));
  } finally {
    saving.value = false;
  }
}

async function handleReset() {
  try {
    const res: any = await wafSpecialRuleResetApi({ host_code: selectedHostCode.value });
    if (res && res.code === 0) {
      MessagePlugin.success(res.msg || t('page.special_rule.msg_reset_success'));
      await loadRules();
      emit('saved');
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_reset_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_reset_error'));
  }
}

function openDetail(row: any) {
  currentRule.value = row;
  drawerVisible.value = true;
}

async function handleCheckUpdate() {
  checkingUpdate.value = true;
  try {
    const res: any = await wafSpecialRuleUpdateCheckApi();
    if (res && res.code === 0 && res.data) {
      const info = { ...res.data };
      if (Array.isArray(info.changes)) {
        info.changes = info.changes.map((c: any) => ({
          ...c,
          name: localizeBuiltinRule(c).name || c.name,
        }));
      }
      upgradeInfo.value = info;
      locked.value = !!res.data.locked;
      upgradeDialogVisible.value = true;
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_check_update_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_check_update_error'));
  } finally {
    checkingUpdate.value = false;
  }
}

async function handleApplyUpdate() {
  applyingUpdate.value = true;
  try {
    const res: any = await wafSpecialRuleUpdateApplyApi();
    if (res && res.code === 0) {
      MessagePlugin.success(res.msg || t('page.special_rule.msg_upgrade_success'));
      upgradeDialogVisible.value = false;
      await loadRules();
      emit('saved');
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_upgrade_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_upgrade_error'));
  } finally {
    applyingUpdate.value = false;
  }
}

async function handleReloadDisk() {
  reloading.value = true;
  try {
    const res: any = await wafSpecialRuleReloadApi();
    if (res && res.code === 0) {
      MessagePlugin.success(res.msg || t('page.special_rule.msg_reload_success'));
      await loadRules();
      emit('saved');
    } else {
      MessagePlugin.error((res && res.msg) || t('page.special_rule.msg_reload_failed'));
    }
  } catch {
    MessagePlugin.error(t('page.special_rule.msg_reload_error'));
  } finally {
    reloading.value = false;
  }
}

watch(
  () => props.propHostCode,
  (val) => {
    const nextCode = val ? String(val) : '';
    if (nextCode !== selectedHostCode.value || rules.value.length === 0) {
      selectedHostCode.value = nextCode;
      pageCurrent.value = 1;
      loadRules();
    }
  },
  { immediate: true },
);

watch(locale, () => {
  loadRules();
});

onMounted(() => {
  if (!props.lockedSite) {
    loadHosts();
  }
});
</script>

<style scoped>
.header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 10px;
}
.page-title {
  font-size: 16px;
  font-weight: 600;
}
.header-actions {
  display: flex;
  gap: 8px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}
.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.scope-label {
  font-weight: 500;
  color: var(--td-text-color-secondary);
}
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 12px;
}
.stat-box {
  background: var(--td-bg-color-secondarycontainer);
  border: 1px solid var(--td-component-border);
  border-radius: 3px;
  padding: 10px 14px;
  transition: border-color 0.15s, background-color 0.15s;
}
.stat-box.clickable {
  cursor: pointer;
}
.stat-box.clickable:hover {
  border-color: #0052d9;
}
.stat-box.is-active {
  border-color: #0052d9;
  background: #ecf2fe;
}
.stat-label {
  font-size: 12px;
  color: var(--td-text-color-secondary);
}
.stat-val {
  font-size: 20px;
  font-weight: 700;
  margin-top: 2px;
}
.stat-val.danger {
  color: #d54941;
}
.stat-val.warn {
  color: #e37318;
}
.stat-val.muted {
  color: rgba(0, 0, 0, 0.5);
}
.stat-val.primary {
  color: #0052d9;
}
.rule-id-text {
  font-family: Consolas, Monaco, monospace;
  font-weight: 600;
  color: #003cab;
  margin-bottom: 4px;
}
.rule-name {
  font-weight: 600;
}
.cve-row {
  margin-top: 4px;
}
.rule-summary {
  font-size: 12px;
  color: var(--td-text-color-secondary);
  margin-top: 3px;
}
.inherit-hint {
  font-size: 11px;
  color: var(--td-text-color-placeholder);
  margin-top: 2px;
}
.drawer-content {
  font-size: 13px;
}
.drawer-content .kv-row {
  margin-bottom: 10px;
}
.drawer-content .kv-key {
  color: var(--td-text-color-secondary);
  display: inline-block;
  width: 100px;
}
.drawer-content .muted-text {
  color: var(--td-text-color-placeholder);
}
.drawer-content .detail-section-title {
  font-weight: 600;
  margin: 12px 0 6px;
}
.drawer-content .detail-text {
  color: var(--td-text-color-secondary);
  line-height: 1.6;
}
.upgrade-box {
  font-size: 13px;
}
.upgrade-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.changes-title {
  font-weight: 600;
  margin-bottom: 8px;
}
.changes-list {
  max-height: 300px;
  overflow-y: auto;
  border: 1px solid var(--td-component-border);
  border-radius: 3px;
  padding: 8px 12px;
  background: var(--td-bg-color-secondarycontainer);
}
.change-item {
  padding: 6px 0;
  border-bottom: 1px dashed var(--td-component-border);
}
.change-item:last-child {
  border-bottom: none;
}
.change-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.change-id {
  font-family: Consolas, Monaco, monospace;
  color: #003cab;
  font-weight: 600;
}
.change-summary {
  font-size: 12px;
  color: var(--td-text-color-secondary);
  margin-top: 3px;
}
.upgrade-footer {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.rule-table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}
.rule-table-wrap :deep(.t-table__content) {
  overflow-x: auto;
}
@media (max-width: 767px) {
  .header-bar > div {
    max-width: 100%;
  }
  .header-actions {
    flex-wrap: wrap;
  }
  .toolbar-left,
  .toolbar-right {
    width: 100%;
  }
  .toolbar-right .scope-label {
    width: 100%;
  }
  .toolbar-left :deep(.t-select),
  .toolbar-left :deep(.t-input),
  .toolbar-right :deep(.t-select) {
    width: 100% !important;
    max-width: 100%;
  }
  .stats-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .drawer-content .kv-key {
    display: block;
    width: auto;
  }
  .drawer-content code {
    word-break: break-all;
  }
  .upgrade-footer {
    flex-wrap: wrap;
  }
}
@media (max-width: 480px) {
  .stats-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
