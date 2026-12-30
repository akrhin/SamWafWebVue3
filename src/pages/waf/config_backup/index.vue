<template>
  <div class="config-backup-page">
    <t-card :bordered="false" class="backup-card">
      <t-alert
        v-if="permissionDenied"
        theme="warning"
        :message="t('page.config_backup.superadmin_only')"
        style="margin-bottom: 16px;"
      />

      <div v-else>
        <!-- 顶层迁移方式二选一：方式一默认选中；选方式二隐藏全部配置 Tab 专注看整机步骤 -->
        <div class="guide-grid">
          <div
            class="guide-card config-mode"
            :class="{ active: migrationWay === 'config' }"
            @click="migrationWay = 'config'"
          >
            <div class="guide-title">
              <t-radio :checked="migrationWay === 'config'">
                <strong>{{ t('page.config_backup.guide_cfg_title') }}</strong>
              </t-radio>
              <t-tag theme="primary" variant="light" size="small">
                {{ t('page.config_backup.guide_cfg_tag') }}
              </t-tag>
            </div>
            <div class="guide-desc">{{ t('page.config_backup.guide_cfg_intro') }}</div>
            <ul class="guide-list">
              <li>{{ t('page.config_backup.guide_cfg_step1') }}</li>
              <li>{{ t('page.config_backup.guide_cfg_step2') }}</li>
              <li>{{ t('page.config_backup.guide_cfg_step3') }}</li>
            </ul>
          </div>

          <div
            class="guide-card dir-mode"
            :class="{ active: migrationWay === 'full_dir' }"
            @click="migrationWay = 'full_dir'"
          >
            <div class="guide-title">
              <t-radio :checked="migrationWay === 'full_dir'">
                <strong>{{ t('page.config_backup.guide_full_title') }}</strong>
              </t-radio>
              <t-tag theme="warning" variant="light" size="small">
                {{ t('page.config_backup.guide_full_tag') }}
              </t-tag>
            </div>
            <div class="guide-desc">{{ t('page.config_backup.guide_full_intro') }}</div>
            <ul class="guide-list">
              <li>{{ t('page.config_backup.guide_full_step1') }}</li>
              <li>{{ t('page.config_backup.guide_full_step2') }}</li>
              <li>{{ t('page.config_backup.guide_full_step3') }}</li>
            </ul>
          </div>
        </div>

        <!-- 方式二专属专注视图：隐藏全部配置 Tab -->
        <div v-if="migrationWay === 'full_dir'" class="full-dir-panel">
          <t-alert
            theme="warning"
            :message="t('page.config_backup.full_dir_alert')"
            style="margin-bottom: 16px;"
          />
          <div class="full-dir-steps">
            <div class="full-step-item">
              <span class="full-step-num">1</span>
              <div>
                <div class="full-step-title">{{ t('page.config_backup.full_dir_s1_title') }}</div>
                <div class="full-step-desc">{{ t('page.config_backup.full_dir_s1_desc') }}</div>
              </div>
            </div>
            <div class="full-step-item">
              <span class="full-step-num">2</span>
              <div>
                <div class="full-step-title">{{ t('page.config_backup.full_dir_s2_title') }}</div>
                <div class="full-step-desc">{{ t('page.config_backup.full_dir_s2_desc') }}</div>
              </div>
            </div>
            <div class="full-step-item">
              <span class="full-step-num">3</span>
              <div>
                <div class="full-step-title">{{ t('page.config_backup.full_dir_s3_title') }}</div>
                <div class="full-step-desc">{{ t('page.config_backup.full_dir_s3_desc') }}</div>
              </div>
            </div>
          </div>
          <div class="full-dir-foot">
            <span class="form-tip" style="margin-left: 0;">{{ t('page.config_backup.full_dir_switch_hint') }}</span>
            <t-button variant="outline" theme="primary" size="small" @click="migrationWay = 'config'">
              {{ t('page.config_backup.btn_switch_to_config') }}
            </t-button>
          </div>
        </div>

        <!-- 方式一工作区：导出配置 / 导入配置 / 本机回滚快照 -->
        <t-tabs v-else v-model="activeTab" @change="onTabChange">
          <!-- Tab 1：导出配置 -->
          <t-tab-panel value="export" :label="t('page.config_backup.tab_export')">
            <t-loading :loading="summaryLoading" size="small">
              <div class="tab-body">
                <div class="section-head">
                  <span class="section-title">{{ t('page.config_backup.step_preset') }}</span>
                </div>
                <div class="preset-grid">
                  <div
                    v-for="p in presets"
                    :key="p.key"
                    class="preset-card"
                    :class="{ active: currentPreset === p.key }"
                    @click="applyPreset(p.key)"
                  >
                    <div class="preset-top">
                      <span>{{ t(p.titleKey) }}</span>
                      <t-tag :theme="p.tagTheme" variant="light" size="small">{{ t(p.tagKey) }}</t-tag>
                    </div>
                    <div class="preset-desc">{{ t(p.descKey) }}</div>
                  </div>
                </div>

                <div class="section-head">
                  <span class="section-title">{{ t('page.config_backup.step_modules') }}</span>
                  <t-space size="small">
                    <t-button size="small" variant="outline" @click="toggleAllExport(true)">
                      {{ t('page.config_backup.select_all') }}
                    </t-button>
                    <t-button size="small" variant="outline" @click="toggleAllExport(false)">
                      {{ t('page.config_backup.clear_all') }}
                    </t-button>
                    <t-button size="small" variant="outline" @click="fetchSummary">
                      {{ t('common.refresh') }}
                    </t-button>
                  </t-space>
                </div>

                <div class="group-grid">
                  <div
                    v-for="g in groupedModules"
                    :key="g.id"
                    class="mod-group"
                    :class="{ sensitive: g.sensitive }"
                  >
                    <div class="mod-group-head">
                      <t-checkbox
                        :checked="isGroupAllChecked(g)"
                        :indeterminate="isGroupIndeterminate(g)"
                        @change="(val: boolean) => toggleGroup(g, val)"
                      >
                        <strong>{{ groupTitle(g) }}</strong>
                      </t-checkbox>
                      <t-tag v-if="g.sensitive" theme="warning" variant="light" size="small">
                        {{ t('page.config_backup.tag_sensitive') }}
                      </t-tag>
                      <t-tag v-else theme="default" variant="light" size="small">
                        {{ g.items.length }} {{ t('page.config_backup.unit_item') }}
                      </t-tag>
                    </div>
                    <div class="mod-list">
                      <div v-for="item in g.items" :key="item.key" class="mod-item">
                        <t-checkbox
                          :checked="selectedModules.includes(item.key)"
                          @change="(val: boolean) => toggleSingleModule(item.key, val)"
                        >
                          {{ moduleName(item.key, item.name) }}
                        </t-checkbox>
                        <span class="mod-cnt">{{ item.count }}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <t-collapse v-model="excludedCollapse" class="excluded-collapse">
                  <t-collapse-panel value="excluded">
                    <template #header>
                      <div class="excluded-header">
                        <span>{{ t('page.config_backup.excluded_title') }}</span>
                        <t-tag theme="default" variant="light" size="small">
                          {{ t('page.config_backup.excluded_badge') }}
                        </t-tag>
                      </div>
                    </template>
                    <div class="excluded-grid">
                      <div
                        v-for="(cat, idx) in summary.excluded_categories"
                        :key="idx"
                        class="excluded-item"
                        :class="{ full: idx === summary.excluded_categories.length - 1 }"
                      >
                        <div class="excluded-item-title">{{ excludedText(cat, 'title', cat.title) }}</div>
                        <div class="excluded-item-summary">{{ excludedText(cat, 'summary', cat.summary) }}</div>
                        <div class="excluded-item-reason">{{ excludedText(cat, 'reason', cat.reason) }}</div>
                      </div>
                    </div>
                  </t-collapse-panel>
                </t-collapse>

                <div class="export-form">
                  <t-form :label-width="130">
                    <t-form-item :label="t('page.config_backup.label_include_secrets')">
                      <t-switch v-model="exportForm.includeSecrets" />
                      <span class="form-tip">{{ t('page.config_backup.tip_include_secrets') }}</span>
                    </t-form-item>
                    <t-form-item :label="t('page.config_backup.label_passphrase')" required-mark>
                      <t-input
                        v-model="exportForm.passphrase"
                        type="password"
                        autocomplete="new-password"
                        :placeholder="t('page.config_backup.placeholder_passphrase')"
                        style="width: 420px;"
                      />
                      <span class="form-tip" :class="{ 'tip-err': exportForm.passphrase && exportForm.passphrase.length < 8 }">
                        {{ t('page.config_backup.tip_passphrase') }}
                      </span>
                    </t-form-item>
                    <t-form-item :label="t('page.config_backup.label_passphrase_confirm')" required-mark>
                      <t-input
                        v-model="exportForm.passphraseConfirm"
                        type="password"
                        autocomplete="new-password"
                        :placeholder="t('page.config_backup.placeholder_passphrase_confirm')"
                        style="width: 420px;"
                      />
                      <span
                        v-if="exportForm.passphraseConfirm && exportForm.passphrase !== exportForm.passphraseConfirm"
                        class="form-tip tip-err"
                      >
                        {{ t('page.config_backup.err_passphrase_mismatch') }}
                      </span>
                    </t-form-item>
                    <t-form-item :label="t('page.config_backup.label_note')">
                      <t-input
                        v-model="exportForm.note"
                        :maxlength="120"
                        :placeholder="t('page.config_backup.placeholder_note')"
                        style="width: 420px;"
                      />
                    </t-form-item>
                  </t-form>
                </div>

                <div class="summary-bar">
                  <div>
                    {{ t('page.config_backup.selected_summary', { mods: selectedModules.length, rows: selectedRowTotal }) }}
                    <t-tag v-if="hasSensitiveSelected" theme="warning" variant="light" size="small" style="margin-left: 8px;">
                      {{ t('page.config_backup.tag_dek_reencrypt') }}
                    </t-tag>
                  </div>
                  <t-button
                    theme="primary"
                    :loading="exporting"
                    :disabled="selectedModules.length === 0"
                    @click="handleExport"
                  >
                    {{ t('page.config_backup.btn_export') }}
                  </t-button>
                </div>
              </div>
            </t-loading>
          </t-tab-panel>

          <!-- Tab 2：导入配置 -->
          <t-tab-panel value="import" :label="t('page.config_backup.tab_import')">
            <div class="tab-body">
              <t-steps :current="importStep" readonly style="margin-bottom: 20px;">
                <t-step-item :title="t('page.config_backup.import_step1')" :content="t('page.config_backup.import_step1_desc')" />
                <t-step-item :title="t('page.config_backup.import_step2')" :content="t('page.config_backup.import_step2_desc')" />
                <t-step-item :title="t('page.config_backup.import_step3')" :content="t('page.config_backup.import_step3_desc')" />
              </t-steps>

              <!-- 步骤 1 -->
              <div v-if="importStep === 0">
                <div class="upload-box">
                  <input
                    ref="fileInputRef"
                    type="file"
                    accept=".samwafconfig"
                    style="display: none;"
                    @change="onFilePicked"
                  />
                  <div class="upload-title">{{ t('page.config_backup.upload_title') }}</div>
                  <div class="upload-sub">{{ t('page.config_backup.upload_sub') }}</div>
                  <t-button theme="primary" variant="outline" :loading="inspecting" @click="triggerPickFile">
                    {{ t('page.config_backup.btn_choose_file') }}
                  </t-button>
                  <div v-if="uploadFile" class="upload-filename">
                    {{ uploadFile.name }} ({{ formatBytes(uploadFile.size) }})
                  </div>
                </div>

                <div v-if="inspectedManifest" class="inspect-card">
                  <div class="section-head">
                    <span class="section-title">{{ t('page.config_backup.manifest_title') }}</span>
                    <t-tag theme="success" variant="light" size="small">{{ t('page.config_backup.manifest_valid') }}</t-tag>
                  </div>
                  <div class="meta-grid">
                    <div>
                      <div class="meta-k">{{ t('page.config_backup.meta_version') }}</div>
                      <div class="meta-v">{{ inspectedManifest.samwaf_version || '-' }}</div>
                    </div>
                    <div>
                      <div class="meta-k">{{ t('page.config_backup.meta_time') }}</div>
                      <div class="meta-v mono">{{ formatIsoTime(inspectedManifest.exported_at) }}</div>
                    </div>
                    <div>
                      <div class="meta-k">{{ t('page.config_backup.meta_modules') }}</div>
                      <div class="meta-v">{{ manifestModuleCount }} / {{ manifestRowCount }}</div>
                    </div>
                    <div>
                      <div class="meta-k">{{ t('page.config_backup.meta_note') }}</div>
                      <div class="meta-v">{{ inspectedManifest.note || '-' }}</div>
                    </div>
                  </div>

                  <t-form :label-width="120" style="margin-top: 14px;">
                    <t-form-item :label="t('page.config_backup.label_passphrase')" required-mark>
                      <t-input
                        v-model="importPassphrase"
                        type="password"
                        autocomplete="off"
                        :placeholder="t('page.config_backup.placeholder_unlock')"
                        style="width: 400px;"
                        @enter="handlePreviewUpload"
                      />
                    </t-form-item>
                  </t-form>

                  <div class="action-end">
                    <t-button variant="outline" @click="resetImport">{{ t('page.config_backup.btn_rechoose') }}</t-button>
                    <t-button theme="primary" :loading="previewing" @click="handlePreviewUpload">
                      {{ t('page.config_backup.btn_unlock_preview') }}
                    </t-button>
                  </div>
                </div>
              </div>

              <!-- 步骤 2 -->
              <div v-if="importStep === 1 && previewData">
                <t-alert
                  theme="info"
                  :message="t('page.config_backup.preview_isolation_note')"
                  style="margin-bottom: 12px;"
                />
                <t-alert
                  v-if="previewData.version_warning"
                  theme="warning"
                  :message="previewData.version_warning"
                  style="margin-bottom: 12px;"
                />
                <t-alert
                  v-if="previewData.total_orphans > 0"
                  theme="error"
                  :message="t('page.config_backup.preview_orphan_warn', { count: previewData.total_orphans })"
                  style="margin-bottom: 12px;"
                />
                <t-alert
                  v-if="previewData.warnings && previewData.warnings.length > 0"
                  theme="warning"
                  style="margin-bottom: 12px;"
                >
                  <template #message>
                    <div>
                      <strong>{{ t('page.config_backup.preview_risk_title') }}</strong>
                      <ul class="warn-ul">
                        <li v-for="(w, i) in previewData.warnings" :key="i">{{ w }}</li>
                      </ul>
                    </div>
                  </template>
                </t-alert>

                <div class="section-head">
                  <span class="section-title">{{ t('page.config_backup.import_mode_title') }}</span>
                </div>
                <div class="mode-grid">
                  <div
                    class="mode-card"
                    :class="{ active: importMode === 'replace' }"
                    @click="changeImportMode('replace')"
                  >
                    <div class="mode-title">
                      <t-radio :checked="importMode === 'replace'">{{ t('page.config_backup.mode_replace') }}</t-radio>
                      <t-tag theme="primary" variant="light" size="small">{{ t('page.config_backup.mode_replace_tag') }}</t-tag>
                    </div>
                    <div class="mode-desc">{{ t('page.config_backup.mode_replace_desc') }}</div>
                  </div>
                  <div
                    class="mode-card"
                    :class="{ active: importMode === 'merge' }"
                    @click="changeImportMode('merge')"
                  >
                    <div class="mode-title">
                      <t-radio :checked="importMode === 'merge'">{{ t('page.config_backup.mode_merge') }}</t-radio>
                    </div>
                    <div class="mode-desc">{{ t('page.config_backup.mode_merge_desc') }}</div>
                    <div v-if="importMode === 'merge'" class="conflict-row" @click.stop>
                      <span>{{ t('page.config_backup.conflict_label') }}</span>
                      <t-radio-group v-model="conflictPolicy" @change="handleRePreview">
                        <t-radio value="skip">{{ t('page.config_backup.conflict_skip') }}</t-radio>
                        <t-radio value="overwrite">{{ t('page.config_backup.conflict_overwrite') }}</t-radio>
                      </t-radio-group>
                    </div>
                  </div>
                </div>

                <div class="section-head" style="margin-top: 14px;">
                  <span class="section-title">{{ t('page.config_backup.preview_table_title') }}</span>
                </div>
                <t-loading :loading="previewing" size="small">
                  <t-table
                    :data="previewTableRows"
                    :columns="previewColumns"
                    row-key="key"
                    bordered
                    size="small"
                  >
                    <template #pick="{ row }">
                      <t-checkbox
                        :checked="importSelectedModules.includes(row.key)"
                        @change="(val: boolean) => toggleImportModule(row.key, val)"
                      />
                    </template>
                    <template #name="{ row }">
                      <span>{{ moduleName(row.key, row.name) }}</span>
                      <t-tag v-if="row.sensitive" theme="warning" variant="light" size="small" style="margin-left: 6px;">
                        {{ t('page.config_backup.tag_sensitive') }}
                      </t-tag>
                    </template>
                    <template #action="{ row }">
                      <t-tag v-if="!importSelectedModules.includes(row.key)" theme="default" variant="light" size="small">
                        {{ t('page.config_backup.act_skip_module') }}
                      </t-tag>
                      <t-tag v-else-if="importMode === 'replace'" theme="danger" variant="light" size="small">
                        {{ t('page.config_backup.act_replace', { cur: row.current_count, bak: row.backup_count }) }}
                      </t-tag>
                      <t-tag v-else :theme="conflictPolicy === 'overwrite' ? 'warning' : 'primary'" variant="light" size="small">
                        {{ t('page.config_backup.act_merge', { add: Math.max(0, row.backup_count - row.conflict_count), conf: row.conflict_count }) }}
                      </t-tag>
                    </template>
                    <template #remark="{ row }">
                      <span class="remark-text">{{ previewRowRemark(row) }}</span>
                    </template>
                  </t-table>
                </t-loading>

                <div class="summary-bar" style="margin-top: 16px;">
                  <div class="form-tip">{{ t('page.config_backup.auto_snapshot_tip') }}</div>
                  <t-space>
                    <t-button variant="outline" @click="importStep = 0">{{ t('page.config_backup.btn_prev_step') }}</t-button>
                    <t-button
                      theme="primary"
                      :disabled="importSelectedModules.length === 0"
                      @click="applyConfirmVisible = true"
                    >
                      {{ t('page.config_backup.btn_confirm_import') }}
                    </t-button>
                  </t-space>
                </div>
              </div>

              <!-- 步骤 3 -->
              <div v-if="importStep === 2 && applyResult">
                <t-alert
                  theme="success"
                  :message="t('page.config_backup.apply_success_banner', { snap: applyResult.snapshot_file || '-', ms: applyResult.elapsed_ms || 0 })"
                  style="margin-bottom: 16px;"
                />

                <div class="section-head">
                  <span class="section-title">{{ t('page.config_backup.reload_status_title') }}</span>
                </div>
                <div class="reload-grid">
                  <div v-for="r in applyResult.reload_results" :key="r.key" class="reload-chip">
                    <span>{{ reloadName(r) }}</span>
                    <t-tag :theme="r.status === 'ok' ? 'success' : 'default'" variant="light" size="small">
                      {{ reloadDetail(r) }}
                    </t-tag>
                  </div>
                </div>

                <div class="section-head" style="margin-top: 16px;">
                  <span class="section-title">{{ t('page.config_backup.result_table_title') }}</span>
                </div>
                <t-table
                  :data="(applyResult.apply && applyResult.apply.module_stats) || []"
                  :columns="resultColumns"
                  row-key="key"
                  bordered
                  size="small"
                >
                  <template #name="{ row }">
                    <span>{{ moduleName(row.key, row.name) }}</span>
                  </template>
                </t-table>

                <t-alert
                  v-if="applyResult.apply && applyResult.apply.warnings && applyResult.apply.warnings.length > 0"
                  theme="warning"
                  style="margin-top: 14px;"
                >
                  <template #message>
                    <div>
                      <strong>{{ t('page.config_backup.result_warnings_title') }}</strong>
                      <ul class="warn-ul">
                        <li v-for="(w, i) in applyResult.apply.warnings" :key="i">{{ w }}</li>
                      </ul>
                    </div>
                  </template>
                </t-alert>

                <div class="action-end" style="margin-top: 16px;">
                  <t-button variant="outline" @click="activeTab = 'snapshots'">
                    {{ t('page.config_backup.btn_view_snapshots') }}
                  </t-button>
                  <t-button theme="primary" @click="finishImport">
                    {{ t('page.config_backup.btn_finish') }}
                  </t-button>
                </div>
              </div>
            </div>
          </t-tab-panel>

          <!-- Tab 3：本机回滚快照 -->
          <t-tab-panel value="snapshots" :label="snapshotTabLabel">
            <div class="tab-body">
              <t-alert
                theme="info"
                :message="t('page.config_backup.snapshots_desc')"
                style="margin-bottom: 14px;"
              />
              <t-table
                :data="summary.snapshots || []"
                :columns="snapshotColumns"
                row-key="file_name"
                bordered
                size="small"
                :empty="t('page.config_backup.snapshots_empty')"
              >
                <template #size="{ row }">
                  <span class="mono">{{ formatBytes(row.size_bytes) }}</span>
                </template>
                <template #stats="{ row }">
                  {{ row.module_count }} / {{ row.total_rows }}
                </template>
                <template #op="{ row }">
                  <t-space size="small">
                    <a class="t-button-link" @click="openRollbackDialog(row)">
                      {{ t('page.config_backup.btn_rollback') }}
                    </a>
                    <t-popconfirm
                      :content="t('page.config_backup.confirm_delete_snap')"
                      @confirm="handleDeleteSnapshot(row.file_name)"
                    >
                      <a class="t-button-link link-danger">{{ t('common.delete') }}</a>
                    </t-popconfirm>
                  </t-space>
                </template>
              </t-table>
            </div>
          </t-tab-panel>
        </t-tabs>
      </div>
    </t-card>

    <!-- 导入二次确认 -->
    <t-dialog
      v-model:visible="applyConfirmVisible"
      :header="t('page.config_backup.confirm_import_title')"
      :confirm-btn="{ content: t('page.config_backup.btn_execute_import'), theme: 'primary', loading: applying }"
      @confirm="handleApplyImport"
    >
      <div class="confirm-body">
        <p>{{ t('page.config_backup.confirm_import_line1', { count: importSelectedModules.length }) }}</p>
        <ul>
          <li>{{ t('page.config_backup.confirm_import_bullet1') }}</li>
          <li>{{ t('page.config_backup.confirm_import_bullet2') }}</li>
          <li>{{ t('page.config_backup.confirm_import_bullet3') }}</li>
        </ul>
      </div>
    </t-dialog>

    <!-- 回滚二次确认 -->
    <t-dialog
      v-model:visible="rollbackConfirmVisible"
      :header="t('page.config_backup.confirm_rollback_title')"
      :confirm-btn="{ content: t('page.config_backup.btn_confirm_rollback'), theme: 'danger', loading: rollingBack }"
      @confirm="handleConfirmRollback"
    >
      <div class="confirm-body">
        <p>{{ t('page.config_backup.confirm_rollback_desc', { file: pendingRollback ? pendingRollback.file_name : '' }) }}</p>
      </div>
    </t-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { MessagePlugin } from 'tdesign-vue-next';
import type { PrimaryTableCol } from 'tdesign-vue-next';
import {
  getConfigBackupSummaryApi,
  exportConfigBackupApi,
  inspectConfigBackupApi,
  previewConfigBackupUploadApi,
  rePreviewConfigBackupApi,
  applyConfigBackupApi,
  rollbackConfigBackupApi,
  deleteConfigBackupSnapshotApi,
  type ConfigBackupSummary,
  type GroupMeta,
  type ModuleSummary,
  type SnapshotInfo,
} from '@/apis/configbackup';

const { t, te } = useI18n();

const migrationWay = ref<'config' | 'full_dir'>('config');
const activeTab = ref('export');
const permissionDenied = ref(false);
const summaryLoading = ref(false);
const summary = ref<ConfigBackupSummary>({
  samwaf_version: '',
  groups: [],
  modules: [],
  excluded_categories: [],
  snapshots: [],
});

const currentPreset = ref('standard');
const selectedModules = ref<string[]>([]);
const excludedCollapse = ref<Array<string | number>>(['excluded']);
const exportForm = reactive({
  includeSecrets: false,
  passphrase: '',
  passphraseConfirm: '',
  note: '',
});
const exporting = ref(false);

const importStep = ref(0);
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadFile = ref<File | null>(null);
const inspecting = ref(false);
const inspectedManifest = ref<any>(null);
const importPassphrase = ref('');
const previewing = ref(false);
const previewToken = ref('');
const previewData = ref<any>(null);
const importMode = ref<'replace' | 'merge'>('replace');
const conflictPolicy = ref<'skip' | 'overwrite'>('skip');
const importSelectedModules = ref<string[]>([]);
const applyConfirmVisible = ref(false);
const applying = ref(false);
const applyResult = ref<any>(null);

const rollbackConfirmVisible = ref(false);
const pendingRollback = ref<SnapshotInfo | null>(null);
const rollingBack = ref(false);

const presets = [
  {
    key: 'standard',
    titleKey: 'page.config_backup.preset_standard',
    descKey: 'page.config_backup.preset_standard_desc',
    tagKey: 'page.config_backup.tag_recommend',
    tagTheme: 'primary' as const,
  },
  {
    key: 'full',
    titleKey: 'page.config_backup.preset_full',
    descKey: 'page.config_backup.preset_full_desc',
    tagKey: 'page.config_backup.tag_with_secrets',
    tagTheme: 'warning' as const,
  },
  {
    key: 'rules',
    titleKey: 'page.config_backup.preset_rules',
    descKey: 'page.config_backup.preset_rules_desc',
    tagKey: 'page.config_backup.tag_template',
    tagTheme: 'default' as const,
  },
  {
    key: 'custom',
    titleKey: 'page.config_backup.preset_custom',
    descKey: 'page.config_backup.preset_custom_desc',
    tagKey: 'page.config_backup.tag_flexible',
    tagTheme: 'default' as const,
  },
];

interface GroupedModule extends GroupMeta {
  items: ModuleSummary[];
}

// 元数据按稳定 id/key 查前端字典；已是当前语言的新后端与旧中文后端都走这里，缺失回退原始名
function labelByKey(key: string, raw: string) {
  return key && te(key) ? t(key) : raw;
}
function groupTitle(g: GroupMeta) {
  return labelByKey(`fe.config_backup.groups.${g.id}`, g.title);
}
function moduleName(key: string, raw: string) {
  return labelByKey(`fe.config_backup.modules.${key}`, raw);
}
// Backend ExcludedCategory has no stable id; map by original title instead of array position.
const EXCLUDED_KEY_BY_TITLE: Record<string, string> = {
  '1. 管理端账号、双因素认证与开放平台 Key': '0',
  '2. 运行态会话、临时封禁与动态快照缓存': '1',
  '3. 异步任务历史、日志标注与个人界面偏好': '2',
  '4. 宿主机应用管理（本地进程）': '3',
  '5. 日志库、统计库与宿主机 conf/config.yml': '4',
};
function excludedText(cat: Record<string, any>, field: 'title' | 'summary' | 'reason', raw: string) {
  const key = EXCLUDED_KEY_BY_TITLE[String(cat?.title ?? '').trim()];
  if (!key) return raw || '';
  return labelByKey(`fe.config_backup.excluded.${key}.${field}`, raw);
}
function reloadName(r: Record<string, any>) {
  return labelByKey(`fe.system.config_backup_reload.${r.key}`, r.name);
}
function reloadDetail(r: Record<string, any>) {
  return labelByKey(`fe.system.config_backup_reload_detail.${r.key}.${r.status}`, r.detail);
}

const groupedModules = computed<GroupedModule[]>(() => {
  const groups = summary.value.groups || [];
  const mods = summary.value.modules || [];
  return groups.map((g) => ({
    ...g,
    items: mods.filter((m) => m.group === g.id),
  }));
});

const selectedRowTotal = computed(() => {
  const set = new Set(selectedModules.value);
  return (summary.value.modules || []).reduce((acc, m) => (set.has(m.key) ? acc + (m.count || 0) : acc), 0);
});

const hasSensitiveSelected = computed(() => {
  if (exportForm.includeSecrets) return true;
  const set = new Set(selectedModules.value);
  return (summary.value.modules || []).some((m) => set.has(m.key) && m.sensitive);
});

const manifestModuleCount = computed(() => {
  if (!inspectedManifest.value?.modules) return 0;
  return Object.keys(inspectedManifest.value.modules).length;
});

const manifestRowCount = computed(() => {
  if (!inspectedManifest.value?.modules) return 0;
  return Object.values(inspectedManifest.value.modules).reduce((a: number, b: any) => a + Number(b || 0), 0);
});

const previewTableRows = computed(() => (previewData.value?.modules as any[]) || []);

const snapshotTabLabel = computed(() => `${t('page.config_backup.tab_snapshots')} (${(summary.value.snapshots || []).length})`);

const previewColumns = computed<PrimaryTableCol[]>(() => [
  { colKey: 'pick', title: '', width: 48 },
  { colKey: 'name', title: t('page.config_backup.col_module'), minWidth: 200 },
  { colKey: 'backup_count', title: t('page.config_backup.col_bak_count'), width: 100 },
  { colKey: 'current_count', title: t('page.config_backup.col_cur_count'), width: 100 },
  { colKey: 'action', title: t('page.config_backup.col_action'), width: 220 },
  { colKey: 'remark', title: t('page.config_backup.col_remark'), minWidth: 220 },
]);

const resultColumns = computed<PrimaryTableCol[]>(() => [
  { colKey: 'name', title: t('page.config_backup.col_module'), minWidth: 200 },
  { colKey: 'mode', title: t('page.config_backup.col_mode'), width: 100 },
  { colKey: 'inserted', title: t('page.config_backup.col_inserted'), width: 100 },
  { colKey: 'updated', title: t('page.config_backup.col_updated'), width: 100 },
  { colKey: 'skipped', title: t('page.config_backup.col_skipped'), width: 100 },
]);

const snapshotColumns = computed<PrimaryTableCol[]>(() => [
  { colKey: 'file_name', title: t('page.config_backup.col_snap_file'), minWidth: 260 },
  { colKey: 'created_at', title: t('page.config_backup.col_snap_time'), width: 170 },
  { colKey: 'note', title: t('page.config_backup.col_snap_note'), minWidth: 200 },
  { colKey: 'stats', title: t('page.config_backup.col_snap_stats'), width: 130 },
  { colKey: 'size', title: t('page.config_backup.col_snap_size'), width: 100 },
  { colKey: 'op', title: t('common.op'), width: 150 },
]);

function onTabChange(val: string | number) {
  if (val === 'export' || val === 'snapshots') {
    fetchSummary();
  }
}

function fetchSummary() {
  summaryLoading.value = true;
  getConfigBackupSummaryApi()
    .then((res: any) => {
      if (res && res.code === -403) {
        permissionDenied.value = true;
        return;
      }
      if (res && res.code === 0 && res.data) {
        permissionDenied.value = false;
        summary.value = res.data;
        if (selectedModules.value.length === 0) {
          applyPreset('standard');
        }
      } else {
        MessagePlugin.error((res && res.msg) || t('page.config_backup.load_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.config_backup.load_failed'));
    })
    .finally(() => {
      summaryLoading.value = false;
    });
}

function applyPreset(preset: string) {
  currentPreset.value = preset;
  if (preset === 'custom') return;
  selectedModules.value = (summary.value.modules || [])
    .filter((m) => Array.isArray(m.presets) && m.presets.includes(preset))
    .map((m) => m.key);
  exportForm.includeSecrets = preset === 'full';
}

function isGroupAllChecked(g: GroupedModule): boolean {
  if (!g.items.length) return false;
  return g.items.every((it) => selectedModules.value.includes(it.key));
}

function isGroupIndeterminate(g: GroupedModule): boolean {
  const n = g.items.filter((it) => selectedModules.value.includes(it.key)).length;
  return n > 0 && n < g.items.length;
}

function toggleGroup(g: GroupedModule, checked: boolean) {
  const set = new Set(selectedModules.value);
  g.items.forEach((it) => (checked ? set.add(it.key) : set.delete(it.key)));
  selectedModules.value = Array.from(set);
  currentPreset.value = 'custom';
}

function toggleSingleModule(key: string, checked: boolean) {
  const set = new Set(selectedModules.value);
  if (checked) set.add(key);
  else set.delete(key);
  selectedModules.value = Array.from(set);
  currentPreset.value = 'custom';
}

function toggleAllExport(checked: boolean) {
  selectedModules.value = checked ? (summary.value.modules || []).map((m) => m.key) : [];
  currentPreset.value = 'custom';
}

async function handleExport() {
  if (selectedModules.value.length === 0) {
    MessagePlugin.warning(t('page.config_backup.err_no_modules'));
    return;
  }
  if (!exportForm.passphrase || exportForm.passphrase.length < 8) {
    MessagePlugin.warning(t('page.config_backup.tip_passphrase'));
    return;
  }
  if (exportForm.passphrase !== exportForm.passphraseConfirm) {
    MessagePlugin.warning(t('page.config_backup.err_passphrase_mismatch'));
    return;
  }
  exporting.value = true;
  try {
    const { blob, fileName } = await exportConfigBackupApi({
      modules: selectedModules.value,
      include_secrets: exportForm.includeSecrets,
      passphrase: exportForm.passphrase,
      note: exportForm.note,
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    MessagePlugin.success(t('page.config_backup.export_success'));
  } catch (e: any) {
    MessagePlugin.error((e && e.message) || t('page.config_backup.export_failed'));
  } finally {
    exporting.value = false;
  }
}

function triggerPickFile() {
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
    fileInputRef.value.click();
  }
}

function onFilePicked(ev: Event) {
  const target = ev.target as HTMLInputElement | null;
  const file = target?.files?.[0];
  if (!file) return;
  uploadFile.value = file;
  inspectedManifest.value = null;
  inspecting.value = true;
  inspectConfigBackupApi(file)
    .then((res: any) => {
      if (res && res.code === 0 && res.data) {
        inspectedManifest.value = res.data;
      } else {
        MessagePlugin.error((res && res.msg) || t('page.config_backup.inspect_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.config_backup.inspect_failed'));
    })
    .finally(() => {
      inspecting.value = false;
    });
}

function resetImport() {
  importStep.value = 0;
  uploadFile.value = null;
  inspectedManifest.value = null;
  importPassphrase.value = '';
  previewToken.value = '';
  previewData.value = null;
  importSelectedModules.value = [];
  applyResult.value = null;
}

function handlePreviewUpload() {
  if (!uploadFile.value) return;
  if (!importPassphrase.value) {
    MessagePlugin.warning(t('page.config_backup.placeholder_unlock'));
    return;
  }
  previewing.value = true;
  previewConfigBackupUploadApi(uploadFile.value, importPassphrase.value)
    .then((res: any) => {
      if (res && res.code === 0 && res.data) {
        previewToken.value = res.data.preview_token;
        previewData.value = res.data.preview;
        importSelectedModules.value = ((res.data.preview && res.data.preview.modules) || []).map((m: any) => m.key);
        importMode.value = 'replace';
        conflictPolicy.value = 'skip';
        importStep.value = 1;
      } else {
        MessagePlugin.error((res && res.msg) || t('page.config_backup.preview_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.config_backup.preview_failed'));
    })
    .finally(() => {
      previewing.value = false;
    });
}

function changeImportMode(mode: 'replace' | 'merge') {
  if (importMode.value === mode) return;
  importMode.value = mode;
  handleRePreview();
}

function toggleImportModule(key: string, checked: boolean) {
  const set = new Set(importSelectedModules.value);
  if (checked) set.add(key);
  else set.delete(key);
  importSelectedModules.value = Array.from(set);
  handleRePreview();
}

function handleRePreview() {
  if (!previewToken.value || importSelectedModules.value.length === 0) return;
  previewing.value = true;
  rePreviewConfigBackupApi({
    preview_token: previewToken.value,
    modules: importSelectedModules.value,
    mode: importMode.value,
    conflict_policy: conflictPolicy.value,
  })
    .then((res: any) => {
      if (res && res.code === 0 && res.data && res.data.preview) {
        const updatedMap: Record<string, any> = {};
        (res.data.preview.modules || []).forEach((m: any) => {
          updatedMap[m.key] = m;
        });
        const mergedRows = ((previewData.value && previewData.value.modules) || []).map((orig: any) =>
          updatedMap[orig.key] ? updatedMap[orig.key] : { ...orig, orphan_count: 0 },
        );
        previewData.value = {
          ...res.data.preview,
          modules: mergedRows,
        };
      }
    })
    .finally(() => {
      previewing.value = false;
    });
}

function previewRowRemark(row: any): string {
  const parts: string[] = [];
  if (row.orphan_count > 0) {
    parts.push(t('page.config_backup.remark_orphan', { count: row.orphan_count }));
  }
  if (row.sanitize_skip > 0) {
    parts.push(t('page.config_backup.remark_sanitize_skip', { count: row.sanitize_skip }));
  }
  if (row.ignored_columns && row.ignored_columns.length > 0) {
    parts.push(t('page.config_backup.remark_ignored_cols', { cols: row.ignored_columns.join(', ') }));
  }
  return parts.join('；') || '-';
}

function handleApplyImport() {
  applying.value = true;
  applyConfigBackupApi({
    preview_token: previewToken.value,
    modules: importSelectedModules.value,
    mode: importMode.value,
    conflict_policy: conflictPolicy.value,
    confirm: true,
  })
    .then((res: any) => {
      if (res && res.code === 0 && res.data) {
        applyConfirmVisible.value = false;
        applyResult.value = res.data;
        importStep.value = 2;
        fetchSummary();
        MessagePlugin.success(t('page.config_backup.apply_success_msg'));
      } else {
        MessagePlugin.error((res && res.msg) || t('page.config_backup.apply_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.config_backup.apply_failed'));
    })
    .finally(() => {
      applying.value = false;
    });
}

function finishImport() {
  resetImport();
  activeTab.value = 'export';
  fetchSummary();
}

function openRollbackDialog(row: SnapshotInfo) {
  pendingRollback.value = row;
  rollbackConfirmVisible.value = true;
}

function handleConfirmRollback() {
  if (!pendingRollback.value) return;
  rollingBack.value = true;
  rollbackConfigBackupApi({
    file_name: pendingRollback.value.file_name,
    confirm: true,
  })
    .then((res: any) => {
      if (res && res.code === 0) {
        rollbackConfirmVisible.value = false;
        MessagePlugin.success(t('page.config_backup.rollback_success'));
        fetchSummary();
      } else {
        MessagePlugin.error((res && res.msg) || t('page.config_backup.rollback_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('page.config_backup.rollback_failed'));
    })
    .finally(() => {
      rollingBack.value = false;
    });
}

function handleDeleteSnapshot(fileName: string) {
  deleteConfigBackupSnapshotApi(fileName)
    .then((res: any) => {
      if (res && res.code === 0) {
        MessagePlugin.success(t('common.delete_success'));
        fetchSummary();
      } else {
        MessagePlugin.error((res && res.msg) || t('common.delete_failed'));
      }
    })
    .catch(() => {
      MessagePlugin.error(t('common.delete_failed'));
    });
}

function formatBytes(n: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatIsoTime(s: string): string {
  if (!s) return '-';
  return s.replace('T', ' ').replace(/\+.+$/, '').replace('Z', '');
}

onMounted(() => {
  fetchSummary();
});
</script>

<style scoped>
.config-backup-page {
  padding: 0;
}
.tab-body {
  padding-top: 16px;
}
.guide-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}
.guide-card {
  border: 1px solid #dcdcdc;
  border-radius: 3px;
  padding: 12px 15px;
  font-size: 13px;
  line-height: 1.6;
  cursor: pointer;
  background: #fff;
  transition: all 0.15s;
}
.guide-card:hover {
  border-color: #0052d9;
}
.guide-card.config-mode.active {
  border-color: #0052d9;
  background: #f5f8ff;
  box-shadow: inset 0 0 0 1px #0052d9;
}
.guide-card.dir-mode.active {
  border-color: #e37318;
  background: #fffaf4;
  box-shadow: inset 0 0 0 1px #e37318;
}
.guide-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.guide-desc {
  color: #333;
}
.guide-list {
  margin: 4px 0 0 18px;
  padding: 0;
  color: #5c626b;
}
.full-dir-panel {
  border: 1px solid #f3d6b8;
  border-radius: 3px;
  padding: 18px 20px;
  background: #fffcf8;
}
.full-dir-steps {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.full-step-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid #f0e4d7;
  border-radius: 3px;
}
.full-step-num {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #e37318;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
}
.full-step-title {
  font-weight: 600;
  font-size: 14px;
  margin-bottom: 4px;
}
.full-step-desc {
  font-size: 13px;
  color: #5c626b;
  line-height: 1.6;
}
.full-dir-foot {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #f0e4d7;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.section-title {
  font-weight: 600;
  font-size: 14px;
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
}
.preset-card {
  border: 1px solid #dcdcdc;
  border-radius: 3px;
  padding: 12px 14px;
  cursor: pointer;
  background: #fff;
  transition: all 0.15s;
}
.preset-card:hover {
  border-color: #0052d9;
}
.preset-card.active {
  border-color: #0052d9;
  background: #f5f8ff;
  box-shadow: inset 0 0 0 1px #0052d9;
}
.preset-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  margin-bottom: 4px;
}
.preset-desc {
  font-size: 12px;
  color: #5c626b;
  line-height: 1.5;
}
.group-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.mod-group {
  border: 1px solid #e7e7e7;
  border-radius: 3px;
  background: #f9fafc;
}
.mod-group.sensitive {
  border-color: #fbd7bc;
  background: #fffbf7;
}
.mod-group-head {
  padding: 9px 12px;
  background: #fff;
  border-bottom: 1px solid #e7e7e7;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.mod-group.sensitive .mod-group-head {
  background: #fff7f0;
}
.mod-list {
  padding: 10px 12px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
}
.mod-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}
.mod-cnt {
  font-size: 12px;
  color: #8b919a;
  font-variant-numeric: tabular-nums;
}
.excluded-collapse {
  margin-bottom: 16px;
}
.excluded-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.excluded-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.excluded-item {
  border: 1px solid #e7e7e7;
  border-radius: 3px;
  background: #fff;
  padding: 9px 12px;
  font-size: 12px;
  line-height: 1.55;
}
.excluded-item.full {
  grid-column: 1 / -1;
}
.excluded-item-title {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 3px;
}
.excluded-item-summary {
  color: #333;
}
.excluded-item-reason {
  color: #8b919a;
  margin-top: 3px;
}
.export-form {
  border-top: 1px solid #e7e7e7;
  padding-top: 16px;
}
.form-tip {
  margin-left: 10px;
  font-size: 12px;
  color: #8b919a;
}
.tip-err {
  color: #d54941;
}
.summary-bar {
  margin-top: 14px;
  padding: 12px 16px;
  background: #f5f8ff;
  border: 1px solid #d4e3fc;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.upload-box {
  border: 2px dashed #dcdcdc;
  border-radius: 3px;
  padding: 28px 20px;
  text-align: center;
  background: #f9fafc;
  margin-bottom: 16px;
}
.upload-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 6px;
}
.upload-sub {
  font-size: 12px;
  color: #8b919a;
  margin-bottom: 14px;
}
.upload-filename {
  margin-top: 10px;
  font-family: Consolas, monospace;
  font-size: 13px;
  color: #0052d9;
}
.inspect-card {
  border: 1px solid #e7e7e7;
  border-radius: 3px;
  padding: 16px;
  background: #fff;
}
.meta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding: 12px;
  background: #f9fafc;
  border: 1px solid #e7e7e7;
  border-radius: 3px;
}
.meta-k {
  font-size: 12px;
  color: #8b919a;
}
.meta-v {
  font-weight: 600;
  margin-top: 2px;
}
.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.mode-card {
  border: 1px solid #dcdcdc;
  border-radius: 3px;
  padding: 12px 14px;
  cursor: pointer;
}
.mode-card.active {
  border-color: #0052d9;
  background: #f5f8ff;
}
.mode-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.mode-desc {
  font-size: 12px;
  color: #5c626b;
  margin-top: 4px;
}
.conflict-row {
  margin-top: 8px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.warn-ul {
  margin: 4px 0 0 18px;
  padding: 0;
}
.reload-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.reload-chip {
  padding: 10px 12px;
  border: 1px solid #b6ebd1;
  background: #f5fcf8;
  border-radius: 3px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}
.action-end {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}
.remark-text {
  font-size: 12px;
  color: #5c626b;
}
.mono {
  font-family: Consolas, monospace;
}
.link-danger {
  color: #d54941 !important;
}
.confirm-body ul {
  margin: 6px 0 0 18px;
  padding: 0;
  line-height: 1.7;
}
@media (max-width: 1100px) {
  .guide-grid,
  .preset-grid,
  .group-grid,
  .excluded-grid,
  .meta-grid,
  .mode-grid,
  .reload-grid {
    grid-template-columns: 1fr;
  }
}
</style>
