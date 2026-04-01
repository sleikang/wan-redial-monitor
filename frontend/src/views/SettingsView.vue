<template>
  <section class="route-view route-view--settings">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.settings')"
      :title="t(resolvedLocale, 'page.settingsTitle')"
      :subtitle="t(resolvedLocale, 'page.settingsSubtitle')"
      :status="t(resolvedLocale, 'page.settingsStatus')"
    />
    <WanSettingsWorkspace />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { onMounted } from "vue";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import WanSettingsWorkspace from "../components/settings/WanSettingsWorkspace.vue";
import { useAppStore } from "../stores/app";
import { useLocaleStore } from "../stores/locale";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

onMounted(() => {
  void appStore.ensureDashboardLoaded();
});
</script>
