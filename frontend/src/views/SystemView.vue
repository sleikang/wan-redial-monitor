<template>
  <section class="route-view route-view--system">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.system')"
      :title="t(resolvedLocale, 'page.systemTitle')"
      :subtitle="t(resolvedLocale, 'page.systemSubtitle')"
      :status="statusLabel"
    />
    <div class="system-workspace">
      <div class="system-workspace__row">
        <InterfaceDiscoveryPanel />
        <SystemStatusPanel />
      </div>
      <div class="system-workspace__row">
        <ConfigFilePanel />
        <MaintenancePanel />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onMounted } from "vue";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import ConfigFilePanel from "../components/system/ConfigFilePanel.vue";
import InterfaceDiscoveryPanel from "../components/system/InterfaceDiscoveryPanel.vue";
import MaintenancePanel from "../components/system/MaintenancePanel.vue";
import SystemStatusPanel from "../components/system/SystemStatusPanel.vue";
import { useAppStore } from "../stores/app";
import { useLocaleStore } from "../stores/locale";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
const { error, loading, systemRuntimeSummary } = storeToRefs(appStore);

onMounted(() => {
  void appStore.ensureDashboardLoaded();
});

const statusLabel = computed(() => {
  if (loading.value) {
    return t(resolvedLocale.value, "status.syncing");
  }

  if (systemRuntimeSummary.value.streamStatus === "connected") {
    return t(resolvedLocale.value, "status.live");
  }

  if (systemRuntimeSummary.value.streamStatus === "connecting") {
    return t(resolvedLocale.value, "status.connecting");
  }

  if (systemRuntimeSummary.value.streamStatus === "error" || error.value) {
    return t(resolvedLocale.value, "status.streamError");
  }

  return t(resolvedLocale.value, "page.systemStatus");
});
</script>

<style scoped>
.system-workspace {
  display: grid;
  gap: 18px;
}

.system-workspace__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

@media (max-width: 920px) {
  .system-workspace__row {
    grid-template-columns: 1fr;
  }
}
</style>
