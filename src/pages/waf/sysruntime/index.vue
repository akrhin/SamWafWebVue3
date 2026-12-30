<template>
  <div>
    <t-card class="list-card-container">
      <t-list :split="true">
        <t-list-item v-for="(runtime, index) in localizedRuntimes" :key="index">
          <t-list-item-meta :title="runtime.name">
            <template #description>
              <pre>{{ runtime.value }}</pre>
            </template>
          </t-list-item-meta>
        </t-list-item>
      </t-list>
    </t-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { wafStatRuntimeSysinfoapi } from '@/apis/stats';

const { t, te } = useI18n();

const runtimes = ref<{ name: string; value: string }[]>([]);

const runtimeMetricKeys: Record<string, string> = {
  '最后处理log时间': 'last_process_log_time',
  'Goroutine数量': 'goroutine_count',
  '系统类型': 'os_type',
  '系统架构': 'os_arch',
  '操作系统': 'os_name',
  '内核版本': 'kernel_version',
  '运行环境': 'runtime_env',
  '编译器版本': 'compiler_version',
  'Win7内核': 'win7_kernel',
  '系统已运行时长': 'system_uptime',
  '程序已运行时长': 'program_uptime',
  '软件版本': 'software_version',
  '软件版本Code': 'software_version_code',
  '当前QPS': 'current_qps',
  '当前队列数': 'current_queue_count',
  '当前日志队列处理QPS': 'log_queue_qps',
  '当前web端口使用列表': 'web_ports',
  '当前隧道端口使用列表': 'tunnel_ports',
};

function tKey(key: string, fallback: string) {
  return te(key) ? t(key) : fallback;
}

function localizeMetricName(name: string) {
  const slug = runtimeMetricKeys[name];
  return slug ? tKey(`fe.runtime.metric.${slug}`, name) : name;
}

function formatUptime(value: string) {
  const m = value.match(/^(\d+)\s*天\s*(\d+)\s*时\s*(\d+)\s*分\s*(\d+)\s*秒$/);
  if (!m) return value;
  return ['day', 'hour', 'minute', 'second']
    .map((unit, i) => `${m[i + 1]} ${tKey(`fe.runtime.unit.${unit}`, '')}`.trim())
    .join(' ');
}

function localizeRuntimeValue(slug: string, value: string) {
  if (slug === 'runtime_env') {
    const parts = value.split(' / ').map((part) => {
      const env = part.match(/^(容器|虚拟化)\((.+)\)$/);
      if (!env) return part;
      const [key, genericKey] =
        env[1] === '容器'
          ? ['fe.runtime.value.runtime_env_docker', 'fe.system.runtime.env_container']
          : ['fe.runtime.value.runtime_env_virtualization_docker', 'fe.system.runtime.env_virtualization'];
      if (env[2] === 'docker' && te(key)) return t(key);
      return tKey(genericKey, part).replace('{type}', env[2]);
    });
    return parts.join(' / ');
  }
  if (slug === 'win7_kernel') {
    if (value === '是') return t('fe.runtime.value.win7_yes');
    if (value === '否') return t('fe.runtime.value.win7_no');
    return value;
  }
  if (slug === 'system_uptime' || slug === 'program_uptime') {
    return formatUptime(value);
  }
  if (slug === 'current_queue_count') {
    const m = value.match(/^主数据：\s*(\d+)\s+日志数据：\s*(\d+)\s+统计数据：\s*(\d+)\s+消息队列：\s*(\d+)$/);
    if (m) return t('fe.runtime.value.queue_summary', { master: m[1], log: m[2], stats: m[3], msg: m[4] });
    return value;
  }
  return value;
}

const localizedRuntimes = computed(() => runtimes.value.map((row) => {
  const slug = runtimeMetricKeys[row.name] || '';
  return {
    name: localizeMetricName(row.name),
    value: slug ? localizeRuntimeValue(slug, String(row.value ?? '')) : row.value,
  };
}));

onMounted(() => {
  loadRunTimeSysinfo();
});

function loadRunTimeSysinfo() {
  wafStatRuntimeSysinfoapi()
    .then((res) => {
      runtimes.value = res.data;
    })
    .catch((e: Error) => {
      console.log(e);
    });
}
</script>

<style scoped>
.list-card-container {
  padding: 16px;
}
</style>
