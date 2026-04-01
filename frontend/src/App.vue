<template>
  <main class="app-shell" :lang="resolvedLocale">
    <div class="app-shell__layout">
      <aside class="app-shell__nav">
        <AppNavigation />
      </aside>
      <section class="app-shell__content">
        <RouterView />
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { watchEffect } from "vue";
import { RouterView } from "vue-router";

import AppNavigation from "./components/AppNavigation.vue";
import { useLocaleStore } from "./stores/locale";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

watchEffect(() => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = resolvedLocale.value;
});
</script>
