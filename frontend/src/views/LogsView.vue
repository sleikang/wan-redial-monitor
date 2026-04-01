<template>
  <section class="route-view route-view--logs">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.logs')"
      :title="t(resolvedLocale, 'page.logsTitle')"
      :subtitle="t(resolvedLocale, 'page.logsSubtitle')"
      :status="t(resolvedLocale, 'page.logsStatus')"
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
