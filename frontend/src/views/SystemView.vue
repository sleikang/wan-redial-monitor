<template>
  <section class="route-view route-view--system">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.system')"
      :title="t(resolvedLocale, 'page.systemTitle')"
      :subtitle="t(resolvedLocale, 'page.systemSubtitle')"
      :status="statusLabel"
    />
    <div class="route-workspace route-workspace--fill system-view__scroll panel-scroll-y">
      <div class="system-view__stack">
        <div class="route-grid route-grid--paired system-view__row">
          <InterfaceDiscoveryPanel />
          <SystemStatusPanel />
        </div>
        <div class="route-grid route-grid--paired system-view__row">
          <ConfigFilePanel />
          <MaintenancePanel />
        </div>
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
.route-workspace--fill {
  min-height: 0;
}

.system-view__scroll {
  overflow: auto;
  padding-right: 4px;
}

.system-view__stack {
  display: grid;
  gap: var(--compact-gap);
  align-content: start;
}

.system-view__row {
  align-items: stretch;
}

.system-view__row > * {
  height: 100%;
}

@media (max-width: 720px) {
  .system-view__row {
    grid-template-columns: 1fr;
  }
}
</style>
