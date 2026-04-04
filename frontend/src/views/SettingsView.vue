<template>
  <section class="route-view route-view--settings">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.settings')"
      :title="t(resolvedLocale, 'page.settingsTitle')"
      :subtitle="t(resolvedLocale, 'page.settingsSubtitle')"
      :status="statusLabel"
    />
    <div class="route-workspace route-workspace--fill">
      <WanSettingsWorkspace />
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onMounted } from "vue";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import WanSettingsWorkspace from "../components/settings/WanSettingsWorkspace.vue";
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

  return t(resolvedLocale.value, "page.settingsStatus");
});
</script>

<style scoped>
.route-workspace--fill {
  min-height: 0;
}

@media (max-width: 1180px) {
  .route-view--settings {
    contain: layout paint;
    transform: translateZ(0);
    backface-visibility: hidden;
  }

  .route-workspace--fill {
    overflow: hidden;
  }
}
</style>
