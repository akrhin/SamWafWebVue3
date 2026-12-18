<template>
  <div>
    <t-card class="list-card-container">
      <t-row justify="space-between">
        <div class="left-operation-container">
          <t-tag theme="warning" variant="light">{{ t('page.data_retention.tip_readonly') }}</t-tag>
        </div>
        <div class="right-operation-container">
          <t-form ref="searchForm" :data="searchformData" layout="inline" :style="{ marginBottom: '8px' }">
            <t-form-item>
              <t-button theme="primary" @click="getList">{{ t('common.search') }}</t-button>
            </t-form-item>
          </t-form>
        </div>
      </t-row>

      <help-block :summary="t('page.data_retention.alert_message')" doc="guide/DataRetention" />

      <!-- 统计库容量状态与大库告警 -->
      <t-alert
        v-if="statsStatus && statsStatus.large_db_warning"
        theme="warning"
        :title="t('page.data_retention.large_db_alert_title')"
        :message="statsStatus.warning_reason"
        style="margin-bottom: 12px"
      />

      <div v-if="statsStatus" class="stats-status-bar">
        <div class="stats-status-metrics">
          <t-tag theme="primary" variant="light">
            {{ t('page.data_retention.db_engine') }}: {{ statsStatus.db_engine }}
          </t-tag>
          <t-tag :theme="statsStatus.large_db_warning ? 'warning' : 'default'" variant="light">
            {{ t('page.data_retention.current_size') }}: {{ formatSizeMB(statsStatus.file_size_mb) }}
          </t-tag>
          <t-tag v-if="statsStatus.db_engine === 'sqlite'" theme="default" variant="light">
            {{ t('page.data_retention.reclaimable_size') }}: {{ formatSizeMB(statsStatus.reclaimable_mb) }}
            <span v-if="statsStatus.reclaimable_ratio > 0">({{ Math.round(statsStatus.reclaimable_ratio * 100) }}%)</span>
          </t-tag>
          <t-tag v-if="statsStatus.db_engine === 'sqlite' && statsStatus.wal_size_mb > 0" theme="default" variant="light">
            {{ t('page.data_retention.wal_size') }}: {{ formatSizeMB(statsStatus.wal_size_mb) }}
          </t-tag>
          <t-tag v-if="statsStatus.db_engine === 'sqlite' && statsStatus.free_disk_mb > 0" theme="default" variant="light">
            {{ t('page.data_retention.free_disk') }}: {{ formatSizeMB(statsStatus.free_disk_mb) }}
          </t-tag>
          <span v-if="statsStatus.last_op_error" class="stats-last-err">
            {{ t('page.data_retention.last_maint_failed', { err: statsStatus.last_op_error }) }}
          </span>
          <span v-else-if="statsStatus.last_op_time" class="stats-last-info">
            {{ t('page.data_retention.last_maint_done', { op: statsStatus.last_op, time: statsStatus.last_op_time }) }}
            <template v-if="statsStatus.last_op === 'cleanup'">
              · {{ t('page.data_retention.last_maint_cleanup_detail', { rows: statsStatus.last_deleted_rows }) }}
            </template>
            <template v-if="statsStatus.last_reclaimed_mb > 0">
              · {{ t('page.data_retention.last_maint_vacuum_detail', { mb: statsStatus.last_reclaimed_mb }) }}
            </template>
          </span>
        </div>
        <div class="stats-status-actions">
          <t-button
            theme="warning"
            variant="outline"
            :loading="statsStatus.maint_running && statsStatus.maint_mode === 'cleanup'"
            :disabled="statsStatus.maint_running"
            @click="handleRunAllCleanup"
          >
            {{
              statsStatus.maint_running && statsStatus.maint_mode === 'cleanup'
                ? t('page.data_retention.running_cleanup')
                : t('page.data_retention.btn_run_cleanup')
            }}
          </t-button>
          <t-tooltip :content="statsStatus.vacuum_note || ''">
            <t-button
              theme="primary"
              variant="outline"
              :loading="statsStatus.maint_running && statsStatus.maint_mode === 'vacuum'"
              :disabled="statsStatus.maint_running || !statsStatus.supports_vacuum"
              @click="handleVacuumStats"
            >
              {{
                statsStatus.maint_running && statsStatus.maint_mode === 'vacuum'
                  ? t('page.data_retention.running_vacuum')
                  : t('page.data_retention.btn_vacuum')
              }}
            </t-button>
          </t-tooltip>
        </div>
      </div>

      <div class="table-container">
        <t-table :columns="columns" :data="data" row-key="id" vertical-align="top" hover :loading="dataLoading">
          <template #clean_enabled="{ row }">
            <t-tag :theme="row.clean_enabled === 1 ? 'success' : 'default'" variant="light">
              {{ row.clean_enabled === 1 ? t('page.data_retention.enabled') : t('page.data_retention.disabled') }}
            </t-tag>
          </template>

          <template #op="slotProps">
            <a class="t-button-link" @click="handleClickEdit(slotProps)">{{ t('common.edit') }}</a>
            <a class="t-button-link" style="margin-left: 8px" @click="handleCleanTableNow(slotProps.row)">{{
              t('page.data_retention.btn_clean_table_now')
            }}</a>
          </template>
        </t-table>
      </div>
    </t-card>

    <!-- 编辑对话框 -->
    <t-dialog v-model:visible="editFormVisible" :header="t('common.edit')" :width="580" :footer="false">
      <t-form ref="editForm" :data="formEditData" :rules="rules" :label-width="120" @submit="onSubmitEdit">
        <t-form-item :label="t('page.data_retention.table_name')" name="table_name">
          <t-input v-model="formEditData.table_name" :style="{ width: '380px' }" disabled />
        </t-form-item>

        <t-form-item :label="t('page.data_retention.db_type')" name="db_type">
          <t-tag theme="primary" variant="light">{{ formEditData.db_type || 'stats' }}</t-tag>
        </t-form-item>

        <t-form-item :label="t('page.data_retention.retain_days')" name="retain_days">
          <t-input-number v-model="formEditData.retain_days" :style="{ width: '200px' }" :min="0" :step="1" />
          <span style="margin-left: 8px; color: var(--td-text-color-secondary)">{{ t('page.data_retention.days_unit') }}</span>
        </t-form-item>

        <t-form-item :label="t('page.data_retention.retain_rows')" name="retain_rows">
          <t-input-number v-model="formEditData.retain_rows" :style="{ width: '200px' }" :min="0" :step="10000" />
          <span style="margin-left: 8px; color: var(--td-text-color-secondary)">{{ t('page.data_retention.rows_unit') }}</span>
        </t-form-item>

        <t-form-item :label="t('page.data_retention.clean_enabled')" name="clean_enabled">
          <t-switch
            v-model="cleanEnabledBool"
            :label="[t('page.data_retention.enabled'), t('page.data_retention.disabled')]"
            @change="onCleanEnabledChange"
          />
        </t-form-item>

        <t-form-item :label="t('page.data_retention.remarks')" name="remarks">
          <t-input v-model="formEditData.remarks" :style="{ width: '380px' }" />
        </t-form-item>

        <!-- 只读信息 -->
        <t-form-item :label="t('page.data_retention.last_clean_time')">
          <span style="color: var(--td-text-color-secondary)">
            {{ formEditData.last_clean_time || t('page.data_retention.never_cleaned') }}
          </span>
        </t-form-item>

        <t-form-item :label="t('page.data_retention.last_clean_rows')">
          <span style="color: var(--td-text-color-secondary)">{{ formEditData.last_clean_rows }}</span>
        </t-form-item>

        <t-form-item style="float: right">
          <t-button variant="outline" @click="onClickCloseEditBtn">{{ t('common.close') }}</t-button>
          <t-button theme="primary" type="submit">{{ t('common.confirm') }}</t-button>
        </t-form-item>
      </t-form>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { DialogPlugin, MessagePlugin } from 'tdesign-vue-next';
import type { FormProps, TableProps } from 'tdesign-vue-next';

import {
  wafDataRetentionDetailApi,
  wafDataRetentionEditApi,
  wafDataRetentionListApi,
  wafDataRetentionRunCleanupApi,
  wafDataRetentionStatsStatusApi,
  wafDataRetentionVacuumApi,
} from '@/apis/data_retention';

const { t } = useI18n();

const INITIAL_EDIT_DATA = {
  id: '',
  table_name: '',
  retain_days: 90,
  retain_rows: 100000,
  day_field: '',
  day_field_type: '',
  row_order_field: '',
  row_order_dir: '',
  clean_enabled: 1,
  last_clean_time: '',
  last_clean_rows: 0,
  remarks: '',
};

const editFormVisible = ref(false);
const formEditData = ref<Record<string, any>>({ ...INITIAL_EDIT_DATA });
const cleanEnabledBool = ref(true);

const rules: FormProps['rules'] = {
  retain_days: [{ required: true, type: 'error', message: t('common.placeholder') + t('page.data_retention.retain_days') }],
  retain_rows: [{ required: true, type: 'error', message: t('common.placeholder') + t('page.data_retention.retain_rows') }],
};

const dataLoading = ref(false);
const data = ref<Record<string, any>[]>([]);
const statsStatus = ref<Record<string, any> | null>(null);
const wasMaintRunning = ref(false);
let pollTimer: ReturnType<typeof setInterval> | null = null;
const searchformData = reactive({});

const columns = computed<TableProps['columns']>(() => [
  { title: t('page.data_retention.table_name'), colKey: 'table_name', width: 180, ellipsis: true },
  { title: t('page.data_retention.db_type'), colKey: 'db_type', width: 90 },
  { title: t('page.data_retention.retain_days'), colKey: 'retain_days', width: 110 },
  { title: t('page.data_retention.retain_rows'), colKey: 'retain_rows', width: 120 },
  { title: t('page.data_retention.day_field'), colKey: 'day_field', width: 130, ellipsis: true },
  { title: t('page.data_retention.clean_enabled'), colKey: 'clean_enabled', width: 100 },
  { title: t('page.data_retention.last_clean_time'), colKey: 'last_clean_time', width: 180, ellipsis: true },
  { title: t('page.data_retention.last_clean_rows'), colKey: 'last_clean_rows', width: 120 },
  { title: t('page.data_retention.remarks'), colKey: 'remarks', ellipsis: true },
  { align: 'left', fixed: 'right', width: 140, colKey: 'op', title: t('common.op') },
]);

onMounted(() => {
  getList();
  loadStatsStatus();
});

onBeforeUnmount(() => {
  stopPolling();
});

function formatSizeMB(mb: number) {
  if (!mb || mb <= 0) return '0 MB';
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${Number(mb).toFixed(2)} MB`;
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    loadStatsStatus();
  }, 2000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function loadStatsStatus() {
  wafDataRetentionStatsStatusApi()
    .then((res) => {
      if (res && res.code === 0 && res.data) {
        const running = Boolean(res.data.maint_running);
        statsStatus.value = res.data;
        if (running) {
          wasMaintRunning.value = true;
          startPolling();
        } else {
          stopPolling();
          if (wasMaintRunning.value) {
            wasMaintRunning.value = false;
            getList();
            if (res.data.last_op_error) {
              MessagePlugin.warning(res.data.last_op_error);
            } else {
              MessagePlugin.success(
                t('page.data_retention.last_maint_done', {
                  op: res.data.last_op,
                  time: res.data.last_op_time,
                }),
              );
            }
          }
        }
      }
    })
    .catch(() => {});
}

function handleRunAllCleanup() {
  const dialog = DialogPlugin.confirm({
    header: t('page.data_retention.confirm_run_cleanup_title'),
    body: t('page.data_retention.confirm_run_cleanup_desc'),
    theme: 'warning',
    onConfirm: () => {
      dialog.hide();
      wafDataRetentionRunCleanupApi({ table_name: '' }).then((res) => {
        if (res && res.code === 0) {
          MessagePlugin.success(res.msg);
          wasMaintRunning.value = true;
          loadStatsStatus();
          startPolling();
        } else {
          MessagePlugin.warning((res && res.msg) || t('page.data_retention.operation_failed'));
        }
      });
    },
  });
}

function handleCleanTableNow(row: Record<string, any>) {
  if (statsStatus.value && statsStatus.value.maint_running) {
    MessagePlugin.warning(t('page.data_retention.running_cleanup'));
    return;
  }
  const dialog = DialogPlugin.confirm({
    header: t('page.data_retention.confirm_clean_table_title'),
    body: t('page.data_retention.confirm_clean_table_desc', {
      table: row.table_name,
      days: row.retain_days,
      rows: row.retain_rows,
    }),
    theme: 'warning',
    onConfirm: () => {
      dialog.hide();
      wafDataRetentionRunCleanupApi({ table_name: row.table_name }).then((res) => {
        if (res && res.code === 0) {
          MessagePlugin.success(res.msg);
          wasMaintRunning.value = true;
          loadStatsStatus();
          startPolling();
        } else {
          MessagePlugin.warning((res && res.msg) || t('page.data_retention.operation_failed'));
        }
      });
    },
  });
}

function handleVacuumStats() {
  const isPG = statsStatus.value && statsStatus.value.db_engine === 'postgres';
  const dialog = DialogPlugin.confirm({
    header: t('page.data_retention.confirm_vacuum_title'),
    body: isPG ? t('page.data_retention.confirm_vacuum_pg_desc') : t('page.data_retention.confirm_vacuum_desc'),
    theme: 'warning',
    onConfirm: () => {
      dialog.hide();
      wafDataRetentionVacuumApi().then((res) => {
        if (res && res.code === 0) {
          MessagePlugin.success(res.msg);
          wasMaintRunning.value = true;
          loadStatsStatus();
          startPolling();
        } else {
          MessagePlugin.warning((res && res.msg) || t('page.data_retention.operation_failed'));
        }
      });
    },
  });
}

function getList() {
  dataLoading.value = true;
  wafDataRetentionListApi({ pageSize: 20, pageIndex: 1 })
    .then((res) => {
      if (res.code === 0) {
        data.value = res.data.list ?? [];
      }
    })
    .catch((e: Error) => {
      console.log(e);
    })
    .finally(() => {
      dataLoading.value = false;
    });
}

function handleClickEdit(e: { row: Record<string, any> }) {
  const { id } = e.row;
  editFormVisible.value = true;
  getDetail(id);
}

function getDetail(id: string | number) {
  wafDataRetentionDetailApi({ id })
    .then((res) => {
      if (res.code === 0) {
        formEditData.value = { ...res.data };
        cleanEnabledBool.value = formEditData.value.clean_enabled === 1;
      }
    })
    .catch((e: Error) => {
      console.log(e);
    });
}

function onCleanEnabledChange(val: any) {
  formEditData.value.clean_enabled = val ? 1 : 0;
}

const onSubmitEdit: FormProps['onSubmit'] = ({ firstError }) => {
  if (!firstError) {
    wafDataRetentionEditApi({ ...formEditData.value })
      .then((res) => {
        if (res.code === 0) {
          MessagePlugin.success(res.msg);
          editFormVisible.value = false;
          getList();
        } else {
          MessagePlugin.warning(res.msg);
        }
      })
      .catch((e: Error) => {
        console.log(e);
      });
  } else {
    MessagePlugin.warning(firstError);
  }
};

function onClickCloseEditBtn() {
  editFormVisible.value = false;
  formEditData.value = { ...INITIAL_EDIT_DATA };
}
</script>

<style scoped>
.left-operation-container {
  padding: 0 0 6px 0;
  margin-bottom: 16px;
}

.t-button + .t-button {
  margin-left: 8px;
}

.stats-status-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 6px;
  background: var(--td-bg-color-secondarycontainer);
  border: 1px solid var(--td-component-border);
}

.stats-status-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.stats-status-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stats-last-info {
  font-size: 12px;
  color: var(--td-text-color-secondary);
}

.stats-last-err {
  font-size: 12px;
  color: var(--td-error-color);
}
</style>
