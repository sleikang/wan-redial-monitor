<template>
  <nav class="app-navigation" :aria-label="t(resolvedLocale, 'nav.primary')">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="app-navigation__link"
      active-class="app-navigation__link--active"
    >
      <span class="app-navigation__label">{{ t(resolvedLocale, item.labelKey) }}</span>
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { RouterLink } from "vue-router";

import { t } from "../i18n";
import { useLocaleStore } from "../stores/locale";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const items = [
  { to: "/monitor", labelKey: "nav.monitor" },
  { to: "/settings", labelKey: "nav.settings" },
  { to: "/logs", labelKey: "nav.logs" },
  { to: "/system", labelKey: "nav.system" },
] as const;
</script>
