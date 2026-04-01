<template>
  <section class="monitor-overview" aria-label="Monitor overview">
    <div class="monitor-overview__grid">
      <WanCard
        v-for="wan in wans"
        :key="wan.id"
        :wan="wan"
        compact
        @edit="openEditor(wan.id)"
      />
    </div>

    <EventStream :items="events" compact />

    <WanEditorDrawer
      :open="Boolean(selectedWan)"
      :saving="Boolean(selectedWan && savingWanId === selectedWan.id)"
      :wan="selectedWan"
      @close="closeEditor"
      @save="handleSave"
    />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { onBeforeUnmount, onMounted } from "vue";

import { connectEventStream } from "../../lib/stream";
import { useAppStore } from "../../stores/app";
import type { WanConfig } from "../../types";
import EventStream from "../EventStream.vue";
import WanCard from "../WanCard.vue";
import WanEditorDrawer from "../WanEditorDrawer.vue";

const appStore = useAppStore();
const { events, savingWanId, selectedWan, wans } = storeToRefs(appStore);

let disconnectStream = () => {};

onMounted(() => {
  void appStore.loadDashboard();

  appStore.setStreamStatus("connecting");
  disconnectStream = connectEventStream(
    (event) => {
      appStore.receiveStreamEvent(event);
    },
    () => {
      appStore.setStreamStatus("error");
    },
    () => {
      appStore.setStreamStatus("connected");
    },
  );
});

onBeforeUnmount(() => {
  disconnectStream();
  appStore.setStreamStatus("idle");
});

function openEditor(wanId: string) {
  appStore.openWanEditor(wanId);
}

function closeEditor() {
  appStore.closeWanEditor();
}

async function handleSave(nextWan: WanConfig) {
  if (!selectedWan.value) {
    return;
  }

  await appStore.saveWanPatch(selectedWan.value.id, nextWan);
  appStore.closeWanEditor();
}
</script>

<style scoped>
.monitor-overview {
  display: grid;
  gap: 18px;
}

.monitor-overview__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 920px) {
  .monitor-overview__grid {
    grid-template-columns: 1fr;
  }
}
</style>
