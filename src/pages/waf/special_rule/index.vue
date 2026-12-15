<template>
  <div>
    <t-card :bordered="false" class="list-card-container">
      <special-rule-panel :prop-host-code="routeHostCode" />
    </t-card>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import SpecialRulePanel from './components/SpecialRulePanel.vue';

defineOptions({ name: 'WafSpecialRule' });

const route = useRoute();
const routeHostCode = computed(() =>
  route.query && route.query.host_code ? String(route.query.host_code) : '',
);
</script>
