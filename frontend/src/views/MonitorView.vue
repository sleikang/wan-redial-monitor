<template>
  <section class="route-view route-view--monitor">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.monitor')"
      :title="t(resolvedLocale, 'app.title')"
      :subtitle="t(resolvedLocale, 'app.subtitle')"
      :status="t(resolvedLocale, 'page.monitorStatus')"
    />
    <MonitorOverview />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import MonitorOverview from "../components/monitor/MonitorOverview.vue";
import { useLocaleStore } from "../stores/locale";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
</script>
