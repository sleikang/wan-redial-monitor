<template>
  <section class="route-view route-view--settings">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.settings')"
      :title="t(resolvedLocale, 'page.settingsTitle')"
      :subtitle="t(resolvedLocale, 'page.settingsSubtitle')"
      :status="t(resolvedLocale, 'page.settingsStatus')"
    />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import { useLocaleStore } from "../stores/locale";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
</script>
