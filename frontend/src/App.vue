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
    <AppToast />
  </main>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { onBeforeUnmount, onMounted, watchEffect } from "vue";
import { RouterView } from "vue-router";

import AppToast from "./components/AppToast.vue";
import AppNavigation from "./components/AppNavigation.vue";
import { connectEventStream } from "./lib/stream";
import { useAppStore } from "./stores/app";
import { useLocaleStore } from "./stores/locale";
import { useThemeStore } from "./stores/theme";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
const themeStore = useThemeStore();
const appStore = useAppStore();

let disconnectStream: (() => void) | null = null;
let hasOpenedStream = false;

watchEffect(() => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = resolvedLocale.value;
});

onMounted(() => {
  themeStore.startSystemThemeSync();
  themeStore.applyTheme();
  void appStore.ensureDashboardLoaded();
  appStore.setStreamStatus("connecting");
  disconnectStream = connectEventStream(
    (event) => {
      appStore.setStreamStatus("connected");
      appStore.receiveStreamEvent(event);
    },
    async () => {
      appStore.setStreamStatus(hasOpenedStream ? "connecting" : "error");
    },
    async () => {
      const shouldRefresh = hasOpenedStream;
      hasOpenedStream = true;
      appStore.setStreamStatus("connected");
      if (shouldRefresh) {
        await appStore.refreshSystemDetails();
      }
    },
  );
});

onBeforeUnmount(() => {
  themeStore.stopSystemThemeSync();
  disconnectStream?.();
  disconnectStream = null;
});
</script>
