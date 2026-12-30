<template>
  <div v-if="sortedTags.length" class="ip-tag-cell">
    <t-popup placement="bottom-left" :overlay-inner-style="{ padding: '0' }">
      <div class="ip-tag-cell__line">
        <!-- 单元格地方小，触发次数只在悬浮卡里给，这里不占位 -->
        <span class="ip-tag-chip" :class="`is-${leadTag.cat}`" :title="leadTag.ip_tag">
          {{ leadTag.ip_tag }}
        </span>
        <span
          v-if="restCount > 0"
          class="ip-tag-cell__more"
          :title="t('dashboard.ip_rank.tag_more', { count: restCount })"
          >+{{ restCount }}</span
        >
      </div>
      <template #content>
        <div class="ip-tag-pop">
          <div class="ip-tag-pop__head">
            <span class="ip-tag-pop__ip">{{ ip }}</span>
            <span class="ip-tag-pop__sum">
              {{ t('dashboard.ip_rank.tag_summary', { count: sortedTags.length, total: formatNum(totalCnt) }) }}
            </span>
          </div>
          <div class="ip-tag-pop__body">
            <template v-for="group in groups" :key="group.key">
              <div class="ip-tag-pop__group">
                <i class="ip-tag-dot" :class="`is-${group.key}`"></i>
                {{ group.label }} · {{ group.items.length }}
              </div>
              <div v-for="(item, index) in group.items" :key="`${group.key}-${index}`" class="ip-tag-pop__row">
                <span class="ip-tag-pop__name" :title="item.ip_tag">{{ item.ip_tag }}</span>
                <span class="ip-tag-pop__num">{{ formatNum(item.cnt) }}</span>
                <span class="ip-tag-pop__bar">
                  <i :class="`is-${group.key}`" :style="{ width: barWidth(item) }"></i>
                </span>
              </div>
            </template>
          </div>
          <div class="ip-tag-pop__foot">
            <span class="ip-tag-pop__link" @click="emit('view-log', ip)">
              {{ t('dashboard.ip_rank.tag_view_log') }}
            </span>
          </div>
        </div>
      </template>
    </t-popup>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ipTagDisplayLabel, ruleCategory } from '@/utils/wafLabels';

interface RawTag {
  ip_tag: string;
  ip_tag_raw?: string;
  cnt?: number | string;
}
interface CatTag {
  ip_tag: string;
  cnt: number;
  cat: string;
}

const props = withDefaults(
  defineProps<{
    ip?: string;
    tags?: RawTag[];
    // 该行的总计数（放行榜就是放行次数）：tags 为空时用它合成「正常」芯片兜底
    count?: number | string;
  }>(),
  { ip: '', tags: () => [], count: 0 },
);

const emit = defineEmits<{
  (e: 'view-log', ip: string): void;
}>();

const { t } = useI18n();

// 标签按类别归类：标签原文来自后端 weblog 的 RULE 字段（见 waftask/stat_collector.go），
// 命中不了任何前缀/关键字的（比如用户自定义规则的标题）统一落到「其他」。
const CATEGORY_ORDER = ['attack', 'owasp', 'list', 'other', 'pass'];

// 按触发次数倒序，次数相同的按标签名稳定排序。
// ip_tags 不再记「正常」标签：一个只放行过的 IP 标签列表是空的，
// 合成一个「正常」芯片兜底，不然放行榜的标签列会整列空白。
const sortedTags = computed<CatTag[]>(() => {
  const list = (props.tags || [])
    .filter((item) => item && (item.ip_tag_raw || item.ip_tag))
    .map((item) => {
      const raw = item.ip_tag_raw || item.ip_tag;
      return {
        ip_tag: ipTagDisplayLabel(raw),
        cnt: Number(item.cnt) || 0,
        cat: ruleCategory(raw),
      };
    })
    .sort((a, b) => b.cnt - a.cnt || a.ip_tag.localeCompare(b.ip_tag));
  if (list.length === 0 && Number(props.count) > 0) {
    return [{ ip_tag: t('dashboard.ip_rank.tag_normal'), cnt: Number(props.count), cat: 'pass' }];
  }
  return list;
});

// 主标签优先取「非放行」里次数最多的，否则一个正常访问多的攻击 IP 会顶着「正常」上榜
const leadTag = computed(() => sortedTags.value.find((item) => item.cat !== 'pass') || sortedTags.value[0]);
const restCount = computed(() => Math.max(0, sortedTags.value.length - 1));
const totalCnt = computed(() => sortedTags.value.reduce((sum, item) => sum + item.cnt, 0));
const maxCnt = computed(() => sortedTags.value.reduce((max, item) => Math.max(max, item.cnt), 0));

const groups = computed(() => {
  const bucket: Record<string, CatTag[]> = {};
  sortedTags.value.forEach((item) => {
    if (!bucket[item.cat]) bucket[item.cat] = [];
    bucket[item.cat].push(item);
  });
  return CATEGORY_ORDER.filter((key) => bucket[key]).map((key) => ({
    key,
    label: t(`dashboard.ip_rank.tag_cat_${key}`),
    items: bucket[key],
  }));
});

function barWidth(item: CatTag) {
  if (!maxCnt.value) return '0%';
  return `${Math.max(4, Math.round((item.cnt / maxCnt.value) * 100))}%`;
}

function formatNum(num: number) {
  return String(num || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
</script>

<style scoped>
.ip-tag-cell {
  display: flex;
  width: 100%;
  min-width: 0;
}

.ip-tag-cell__line {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  cursor: default;
}

.ip-tag-chip {
  /* min-width:0 必须给：flex 子项默认 min-width:auto 不肯收缩，
     标签一长就把后面的 +N 顶出单元格，被表格裁掉看不见 */
  flex: 0 1 auto;
  min-width: 0;
  max-width: 190px;
  height: 22px;
  padding: 0 8px;
  border-radius: 3px;
  font-size: 12px;
  line-height: 22px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ip-tag-cell__more {
  flex: none;
  height: 22px;
  padding: 0 7px;
  border-radius: 3px;
  border: 1px dashed var(--td-component-border);
  color: var(--td-text-color-secondary);
  font-size: 11px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  cursor: default;
}

.ip-tag-cell__line:hover .ip-tag-cell__more {
  border-style: solid;
  border-color: var(--td-brand-color);
  color: var(--td-brand-color);
}

/* 类别配色：走 TDesign 语义色，暗色主题自动跟随 */
.is-attack {
  background: var(--td-error-color-1);
  color: var(--td-error-color);
}
.is-owasp {
  background: var(--td-brand-color-1);
  color: var(--td-brand-color);
}
.is-list {
  background: var(--td-warning-color-1);
  color: var(--td-warning-color);
}
.is-pass {
  background: var(--td-success-color-1);
  color: var(--td-success-color);
}
.is-other {
  background: var(--td-bg-color-component);
  color: var(--td-text-color-secondary);
}

.ip-tag-pop {
  display: flex;
  flex-direction: column;
  width: 380px;
  max-height: 360px;
}

.ip-tag-pop__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--td-component-stroke);
}

.ip-tag-pop__ip {
  font-size: 13px;
  font-weight: 600;
  color: var(--td-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.ip-tag-pop__sum {
  font-size: 11px;
  color: var(--td-text-color-placeholder);
  white-space: nowrap;
}

.ip-tag-pop__body {
  flex: 1;
  overflow-y: auto;
  padding: 6px 0;
}

.ip-tag-pop__group {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--td-text-color-placeholder);
}

.ip-tag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.ip-tag-dot.is-attack {
  background: var(--td-error-color);
}
.ip-tag-dot.is-owasp {
  background: var(--td-brand-color);
}
.ip-tag-dot.is-list {
  background: var(--td-warning-color);
}
.ip-tag-dot.is-pass {
  background: var(--td-success-color);
}
.ip-tag-dot.is-other {
  background: var(--td-text-color-placeholder);
}

.ip-tag-pop__row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 4px 10px;
  padding: 4px 12px 6px;
}

.ip-tag-pop__name {
  font-size: 12.5px;
  color: var(--td-text-color-primary);
  line-height: 1.4;
  word-break: break-word;
}

.ip-tag-pop__num {
  font-size: 11.5px;
  color: var(--td-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.ip-tag-pop__bar {
  grid-column: 1 / -1;
  height: 3px;
  border-radius: 2px;
  background: var(--td-bg-color-component);
  overflow: hidden;
}

.ip-tag-pop__bar i {
  display: block;
  height: 100%;
  border-radius: 2px;
}

.ip-tag-pop__bar i.is-attack {
  background: var(--td-error-color);
}
.ip-tag-pop__bar i.is-owasp {
  background: var(--td-brand-color);
}
.ip-tag-pop__bar i.is-list {
  background: var(--td-warning-color);
}
.ip-tag-pop__bar i.is-pass {
  background: var(--td-success-color);
}
.ip-tag-pop__bar i.is-other {
  background: var(--td-text-color-placeholder);
}

.ip-tag-pop__foot {
  padding: 8px 12px;
  border-top: 1px solid var(--td-component-stroke);
}

.ip-tag-pop__link {
  font-size: 12px;
  font-weight: 600;
  color: var(--td-brand-color);
  cursor: pointer;
}

.ip-tag-pop__link:hover {
  text-decoration: underline;
}
</style>
