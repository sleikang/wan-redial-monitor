<template>
  <main class="app-shell" :lang="resolvedLocale">
    <div class="ambient ambient--one"></div>
    <div class="ambient ambient--two"></div>

    <section class="hero-card dashboard-shell">
      <SystemHeader
        :active-wan-count="store.runningWanCount"
        :connection-state="connectionLabel"
        :error="store.error"
        :event-count="store.events.length"
        :locale-mode="localeMode"
        :subtitle="subtitle"
        :title="title"
        :wan-count="store.wans.length"
        @locale-change="localeStore.setLocaleMode($event)"
      />

      <section class="dashboard-grid wan-grid" aria-label="WAN cards">
        <WanCard
          v-for="wan in store.wans"
          :key="wan.id"
          :selected="wan.id === store.selectedWanId"
          :wan="wan"
          @edit="store.openWanEditor(wan.id)"
        />
      </section>

      <EventStream :items="store.events" />
    </section>

    <WanEditorDrawer
      :open="Boolean(store.selectedWan)"
      :saving="store.savingWanId === store.selectedWanId"
      :wan="store.selectedWan"
      @close="store.closeWanEditor()"
      @save="handleSave"
    />
  </main>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onBeforeUnmount, onMounted, watchEffect } from "vue";

import EventStream from "./components/EventStream.vue";
import SystemHeader from "./components/SystemHeader.vue";
import WanCard from "./components/WanCard.vue";
import WanEditorDrawer from "./components/WanEditorDrawer.vue";
import { t } from "./i18n";
import { connectEventStream } from "./lib/stream";
import { useAppStore } from "./stores/app";
import { useLocaleStore } from "./stores/locale";
import type { WanConfig } from "./types";

const store = useAppStore();
const localeStore = useLocaleStore();
const { localeMode, resolvedLocale } = storeToRefs(localeStore);

const title = computed(() => t(resolvedLocale.value, "app.title"));
const subtitle = computed(() => t(resolvedLocale.value, "app.subtitle"));
const connectionLabel = computed(() => {
  if (store.loading) {
    return t(resolvedLocale.value, "status.syncing");
  }

  if (store.streamStatus === "connected") {
    return t(resolvedLocale.value, "status.live");
  }

  if (store.streamStatus === "connecting") {
    return t(resolvedLocale.value, "status.connecting");
  }

  if (store.streamStatus === "error") {
    return t(resolvedLocale.value, "status.streamError");
  }

  return t(resolvedLocale.value, "status.ready");
});

let stopStream = () => {};

onMounted(() => {
  void store.loadDashboard();

  if (typeof EventSource === "undefined") {
    return;
  }

  store.setStreamStatus("connecting");
  stopStream = connectEventStream(
    (event) => {
      store.receiveStreamEvent(event);
    },
    () => {
      store.setStreamStatus("error");
    },
    () => {
      store.setStreamStatus("connected");
    },
  );
});

watchEffect(() => {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = resolvedLocale.value;
});

onBeforeUnmount(() => {
  stopStream();
});

async function handleSave(draft: WanConfig) {
  try {
    await store.saveWanPatch(draft.id, draft);
    store.closeWanEditor();
  } catch {
    // Leave the drawer open so the user can retry.
  }
}
</script>
