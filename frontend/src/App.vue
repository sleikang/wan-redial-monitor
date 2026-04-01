<template>
  <main class="app-shell">
    <div class="ambient ambient--one"></div>
    <div class="ambient ambient--two"></div>

    <section class="hero-card dashboard-shell">
      <SystemHeader
        :active-wan-count="store.runningWanCount"
        :connection-state="connectionLabel"
        :error="store.error"
        :event-count="store.events.length"
        :subtitle="subtitle"
        :title="title"
        :wan-count="store.wans.length"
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
import { createPinia } from "pinia";
import { computed, onBeforeUnmount, onMounted } from "vue";

import EventStream from "./components/EventStream.vue";
import SystemHeader from "./components/SystemHeader.vue";
import WanCard from "./components/WanCard.vue";
import WanEditorDrawer from "./components/WanEditorDrawer.vue";
import { connectEventStream } from "./lib/stream";
import { useAppStore } from "./stores/app";
import type { WanConfig } from "./types";

const title = "WAN Monitor";
const subtitle =
  "Monitor connectivity, inspect recovery events, and keep every WAN in view from a calm, glassy command surface.";

const store = useAppStore(createPinia());
const connectionLabel = computed(() => {
  if (store.loading) {
    return "Syncing";
  }

  if (store.streamStatus === "connected") {
    return "Live";
  }

  if (store.streamStatus === "connecting") {
    return "Connecting";
  }

  if (store.streamStatus === "error") {
    return "Stream error";
  }

  return "Ready";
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
