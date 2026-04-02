<template>
  <section class="route-view route-view--system">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.system')"
      :title="t(resolvedLocale, 'page.systemTitle')"
      :subtitle="t(resolvedLocale, 'page.systemSubtitle')"
      :status="statusLabel"
    />
    <div class="route-workspace">
      <div class="route-grid route-grid--paired">
        <InterfaceDiscoveryPanel />
        <SystemStatusPanel :runtime-metadata="runtimeMetadata" />
      </div>
      <div class="route-grid route-grid--paired">
        <ConfigFilePanel />
        <MaintenancePanel />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onMounted, ref } from "vue";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import ConfigFilePanel from "../components/system/ConfigFilePanel.vue";
import InterfaceDiscoveryPanel from "../components/system/InterfaceDiscoveryPanel.vue";
import MaintenancePanel from "../components/system/MaintenancePanel.vue";
import SystemStatusPanel from "../components/system/SystemStatusPanel.vue";
import { fetchSystemRuntime } from "../lib/api";
import { useAppStore } from "../stores/app";
import { useLocaleStore } from "../stores/locale";
import type { SystemRuntimeMetadata } from "../types";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
const { error, loading, systemRuntimeSummary } = storeToRefs(appStore);
const runtimeMetadata = ref<SystemRuntimeMetadata | null>(null);

onMounted(() => {
  void appStore.ensureDashboardLoaded();
  void fetchSystemRuntime()
    .then((payload) => {
      runtimeMetadata.value = payload;
    })
    .catch(() => {
      runtimeMetadata.value = null;
    });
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
