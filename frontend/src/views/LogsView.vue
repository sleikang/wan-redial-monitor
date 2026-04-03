<template>
  <section class="route-view route-view--logs">
    <PageHeader
      :eyebrow="t(resolvedLocale, 'nav.logs')"
      :title="t(resolvedLocale, 'page.logsTitle')"
      :subtitle="t(resolvedLocale, 'page.logsSubtitle')"
      :status="statusLabel"
    />

    <div class="route-workspace route-workspace--fill">
      <div class="logs-mobile-switcher" role="tablist" :aria-label="t(resolvedLocale, 'logs.filters.title')">
        <button
          v-for="panel in mobilePanels"
          :key="panel.id"
          type="button"
          class="logs-mobile-switcher__tab"
          :class="{ 'logs-mobile-switcher__tab--active': mobilePanel === panel.id }"
          :aria-pressed="mobilePanel === panel.id"
          @click="mobilePanel = panel.id"
        >
          <span class="logs-mobile-switcher__dot"></span>
          <span class="logs-mobile-switcher__label">{{ panel.label }}</span>
        </button>
      </div>

      <div
        class="logs-mobile-panel"
        :class="{ 'logs-mobile-panel--active': mobilePanel === 'filters' }"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <LogFilters />
      </div>

      <div
        class="logs-mobile-panel"
        :class="{ 'logs-mobile-panel--active': mobilePanel === 'list' }"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <LogList @select="handleSelectEvent" />
      </div>

      <div
        class="logs-mobile-panel"
        :class="{ 'logs-mobile-panel--active': mobilePanel === 'detail' }"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <LogDetailPanel />
      </div>

      <div class="logs-desktop-layout">
        <LogFilters />
        <div class="route-grid route-grid--detail logs-desktop-grid">
          <LogList @select="handleSelectEvent" />
          <LogDetailPanel />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onMounted, ref, watch } from "vue";

import { t } from "../i18n";
import PageHeader from "../components/PageHeader.vue";
import LogDetailPanel from "../components/logs/LogDetailPanel.vue";
import LogFilters from "../components/logs/LogFilters.vue";
import LogList from "../components/logs/LogList.vue";
import { useAppStore } from "../stores/app";
import { useLocaleStore } from "../stores/locale";
import { useLogsStore } from "../stores/logs";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const logsStore = useLogsStore();
const { resolvedLocale } = storeToRefs(localeStore);
const { error, loading, systemRuntimeSummary } = storeToRefs(appStore);
const { selectedEventKey } = storeToRefs(logsStore);
const mobilePanel = ref<"filters" | "list" | "detail">("filters");
const swipeStartX = ref<number | null>(null);
const mobilePanels = computed(() => [
  { id: "filters" as const, label: t(resolvedLocale.value, "logs.filters.title") },
  { id: "list" as const, label: t(resolvedLocale.value, "logs.list.title") },
  { id: "detail" as const, label: t(resolvedLocale.value, "logs.detail.title") },
]);

onMounted(() => {
  void appStore.ensureDashboardLoaded();
});

const statusLabel = computed(() => {
  if (loading.value) {
    return t(resolvedLocale.value, "status.syncing");
  }

  if (systemRuntimeSummary.value.streamStatus === "connected") {
    return t(resolvedLocale.value, "status.live");
  }

  if (systemRuntimeSummary.value.streamStatus === "connecting") {
    return t(resolvedLocale.value, "status.connecting");
  }

  if (systemRuntimeSummary.value.streamStatus === "error") {
    return t(resolvedLocale.value, "status.streamError");
  }

  if (error.value) {
    return t(resolvedLocale.value, "status.streamError");
  }

  return t(resolvedLocale.value, "page.logsStatus");
});

function handleSelectEvent() {
  mobilePanel.value = "detail";
}

function onTouchStart(event: TouchEvent) {
  swipeStartX.value = event.changedTouches[0]?.clientX ?? null;
}

function onTouchEnd(event: TouchEvent) {
  const startX = swipeStartX.value;
  const endX = event.changedTouches[0]?.clientX ?? null;
  swipeStartX.value = null;

  if (startX === null || endX === null) {
    return;
  }

  const deltaX = endX - startX;
  if (Math.abs(deltaX) < 48) {
    return;
  }

  const panelOrder: Array<"filters" | "list" | "detail"> = ["filters", "list", "detail"];
  const currentIndex = panelOrder.indexOf(mobilePanel.value);
  if (deltaX < 0 && currentIndex < panelOrder.length - 1) {
    mobilePanel.value = panelOrder[currentIndex + 1];
    return;
  }

  if (deltaX > 0 && currentIndex > 0) {
    mobilePanel.value = panelOrder[currentIndex - 1];
  }
}

watch(selectedEventKey, (value) => {
  if (value) {
    mobilePanel.value = "detail";
  }
});
</script>

<style scoped>
.route-workspace--fill {
  grid-template-rows: auto minmax(0, 1fr);
}

.logs-mobile-switcher,
.logs-mobile-panel {
  display: none;
}

.logs-desktop-layout {
  display: grid;
  gap: var(--compact-gap);
  min-height: 0;
}

@media (max-width: 720px) {
  .logs-mobile-switcher {
    display: inline-flex;
    align-self: center;
    gap: 8px;
    padding: 8px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--surface-border) 90%, rgba(255, 255, 255, 0.14));
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.08)),
      rgba(255, 255, 255, 0.08);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.18),
      0 16px 40px rgba(16, 33, 63, 0.12);
    backdrop-filter: blur(22px) saturate(165%);
  }

  .logs-mobile-switcher__tab {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    transition:
      background-color 180ms ease,
      color 180ms ease,
      border-color 180ms ease,
      transform 180ms ease;
  }

  .logs-mobile-switcher__tab--active {
    color: var(--text);
    border-color: color-mix(in srgb, var(--accent) 34%, var(--surface-border));
    background:
      linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.12)),
      color-mix(in srgb, var(--accent-soft) 40%, rgba(255, 255, 255, 0.1));
  }

  .logs-mobile-switcher__dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--muted) 68%, transparent);
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 10%, transparent);
  }

  .logs-mobile-switcher__tab--active .logs-mobile-switcher__dot {
    background: var(--accent);
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 16%, transparent);
  }

  .logs-mobile-switcher__label {
    font-size: 0.76rem;
    font-weight: 700;
  }

  .logs-mobile-panel {
    display: none;
    min-height: 0;
  }

  .logs-mobile-panel--active {
    display: block;
  }

  .logs-desktop-grid {
    display: none;
  }

  .logs-desktop-layout {
    display: none;
  }
}
</style>
