<template>
  <t-alert theme="warning" :message="t('components.pending_migration.message', { moduleName: moduleName || t('components.pending_migration.default_module') })" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

// 跨里程碑页面的临时占位组件：对应模块迁移完成后替换回真实组件
withDefaults(defineProps<{ moduleName?: string }>(), { moduleName: '' });

const { t } = useI18n();
</script>
