<template>
  <section class="route-view route-view--logs">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.logs')"
      :title="t(resolvedLocale, 'page.logsTitle')"
      :subtitle="t(resolvedLocale, 'page.logsSubtitle')"
      :status="t(resolvedLocale, 'page.logsStatus')"
    />

    <div class="logs-workspace">
      <LogFilters />
      <div class="logs-workspace__grid">
        <LogList />
        <LogDetailPanel />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import LogDetailPanel from "../components/logs/LogDetailPanel.vue";
import LogFilters from "../components/logs/LogFilters.vue";
import LogList from "../components/logs/LogList.vue";
import { useLocaleStore } from "../stores/locale";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
</script>

<style scoped>
.logs-workspace {
  display: grid;
  gap: 18px;
}

.logs-workspace__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.9fr);
  gap: 18px;
}

@media (max-width: 900px) {
  .logs-workspace__grid {
    grid-template-columns: 1fr;
  }
}
</style>
