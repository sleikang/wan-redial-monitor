<template>
  <section class="route-view route-view--settings">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.settings')"
      :title="t(resolvedLocale, 'page.settingsTitle')"
      :subtitle="t(resolvedLocale, 'page.settingsSubtitle')"
      :status="statusLabel"
    />
    <WanSettingsWorkspace />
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
const { error, loading } = storeToRefs(appStore);

onMounted(() => {
  void appStore.ensureDashboardLoaded();
});

const statusLabel = computed(() => {
  if (loading.value) {
    return t(resolvedLocale.value, "status.syncing");
  }

  if (error.value) {
    return t(resolvedLocale.value, "status.streamError");
  }

  return t(resolvedLocale.value, "page.settingsStatus");
});
</script>
