<template>
  <section class="monitor-overview" aria-label="Monitor overview">
    <div class="monitor-overview__grid">
      <WanCard
        v-for="wan in wans"
        :key="wan.id"
        :wan="wan"
        compact
        :editable="false"
      />
    </div>

    <EventStream :items="events" compact :max-items="1" show-all-link />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { onBeforeUnmount, onMounted } from "vue";

import { connectEventStream } from "../../lib/stream";
import { useAppStore } from "../../stores/app";
import EventStream from "../EventStream.vue";
import WanCard from "../WanCard.vue";

const appStore = useAppStore();
const { events, wans } = storeToRefs(appStore);

let disconnectStream = () => {};

onMounted(() => {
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
