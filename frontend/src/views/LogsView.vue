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
.route-view--logs,
.route-workspace--fill {
  overflow: hidden;
}

.route-view--logs,
.route-workspace--fill {
  min-width: 0;
  grid-template-rows: auto minmax(0, 1fr);
}

.logs-mobile-switcher,
.logs-mobile-panel {
  display: none;
}

.logs-desktop-layout {
  display: grid;
  gap: var(--compact-gap);
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 0;
}

.logs-desktop-grid {
  min-width: 0;
  width: 100%;
}

@media (max-width: 1260px) {
  .route-view--logs {
    contain: layout paint;
    transform: translateZ(0);
    backface-visibility: hidden;
  }

  .logs-mobile-switcher {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    padding: 8px;
    border-radius: 24px;
    background: var(--glass-panel-bg-soft);
    border: 1px solid var(--surface-border);
    backdrop-filter: blur(18px) saturate(160%);
    box-shadow: var(--glass-floating-shadow);
  }

  .logs-mobile-switcher__tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 16px;
    border: 1px solid transparent;
    border-radius: 18px;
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
    background: var(--panel-selected-bg);
    border-color: var(--panel-selected-border);
    box-shadow: var(--panel-selected-shadow);
  }

  .logs-mobile-switcher__label {
    font-size: 0.8rem;
    font-weight: 700;
  }

  .logs-mobile-panel {
    display: none;
    height: 100%;
    min-height: 0;
  }

  .logs-mobile-panel--active {
    display: grid;
  }

  .logs-mobile-panel--active > * {
    height: 100%;
    min-height: 0;
  }

  .logs-desktop-grid {
    display: none;
  }

  .logs-desktop-layout {
    display: none;
  }
}
</style>
