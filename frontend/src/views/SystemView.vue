<template>
  <section class="route-view route-view--system">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.system')"
      :title="t(resolvedLocale, 'page.systemTitle')"
      :subtitle="t(resolvedLocale, 'page.systemSubtitle')"
      :status="t(resolvedLocale, 'page.systemStatus')"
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
