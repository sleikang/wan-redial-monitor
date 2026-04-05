<template>
  <section class="log-list log-list--fixed-height" aria-label="Event list">
    <div class="log-list__header">
      <h2 style="margin: 0">{{ t(resolvedLocale, "logs.list.title") }}</h2>
      <p class="log-list__summary">
        {{ t(resolvedLocale, "logs.list.summary", { loaded: events.length, total: eventsFilteredTotal }) }}
      </p>
    </div>

    <p v-if="filteredEvents.length === 0" class="log-list__empty">
      {{ t(resolvedLocale, "logs.list.empty") }}
    </p>

    <ul v-else ref="listRef" class="log-list__items" @scroll="onScroll">
      <li v-if="eventsLoadingPrevious" class="log-list__window-status">
        {{ t(resolvedLocale, "logs.list.loadingPrevious") }}
      </li>
      <li v-for="item in annotatedFilteredEvents" :key="item.key">
        <button
          type="button"
          class="log-list__item"
          :data-event-key="item.key"
          :class="{ 'log-list__item--active': selectedEventKey === item.key }"
          @click="handleSelect(item.event)"
        >
          <div class="log-list__item-top">
            <strong>{{ item.event.type }}</strong>
            <span v-if="item.event.ok === true" class="log-list__badge log-list__badge--ok">
              {{ t(resolvedLocale, "logs.detail.outcome.ok") }}
            </span>
            <span v-else-if="item.event.ok === false" class="log-list__badge log-list__badge--error">
              {{ t(resolvedLocale, "logs.detail.outcome.error") }}
            </span>
          </div>
          <p class="log-list__message">{{ eventMessage(item.event) }}</p>
          <p class="log-list__meta">
            <span v-if="eventWanLabel(item.event)">{{ eventWanLabel(item.event) }}</span>
            <span v-if="eventTimestampLabel(item.event)">{{ eventTimestampLabel(item.event) }}</span>
          </p>
        </button>
      </li>
      <li ref="loadMoreRef" class="log-list__load-more-sentinel" aria-hidden="true"></li>
    </ul>

    <div class="log-list__footer-slot">
      <p class="log-list__footer">
        <span v-if="eventsLoadingMore">{{ t(resolvedLocale, "logs.list.loadingMore") }}</span>
        <span v-else-if="!eventsHasNext && filteredEvents.length > 0">{{ t(resolvedLocale, "logs.list.end") }}</span>
      </p>
      <label class="log-list__limit-control">
        <span class="log-list__limit-label">{{ t(resolvedLocale, "logs.list.limitLabel") }}</span>
        <GlassSelect
          :model-value="cacheLimit"
          :options="cacheLimitOptions"
          :label="t(resolvedLocale, 'logs.list.limitLabel')"
          @update:model-value="handleCacheLimitChange"
        />
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";

import GlassSelect from "../ui/GlassSelect.vue";
import { t } from "../../i18n";
import { formatLocalTimestamp } from "../../lib/dateTime";
import { resolveEventMessage } from "../../lib/eventMessage";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import { getEventKey, useLogsStore } from "../../stores/logs";
import type { WanEvent } from "../../types";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const logsStore = useLogsStore();
const { filteredEvents, cacheLimit } = storeToRefs(logsStore);
const { selectedEventKey } = storeToRefs(logsStore);
const { selectEvent, setCacheLimit } = logsStore;
const emit = defineEmits<{
  (event: "select"): void;
}>();
const appStore = useAppStore();
const {
  events,
  eventsFilteredTotal,
  eventsHasNext,
  eventsHasPrevious,
  eventsWindowStart,
  eventFilters,
  eventsLoadingMore,
  eventsLoadingPrevious,
} = storeToRefs(appStore);
const listRef = ref<HTMLElement | null>(null);
const loadMoreRef = ref<HTMLElement | null>(null);
let loadMoreObserver: IntersectionObserver | null = null;
const prependAnchor = ref<{ key: string; top: number } | null>(null);
const cacheLimitOptions = [
  { value: "200", label: "200" },
  { value: "500", label: "500" },
  { value: "1000", label: "1000" },
];
const annotatedFilteredEvents = computed(() =>
  filteredEvents.value.map((event) => ({
    event,
    key: getEventKey(event),
  })),
);
const eventMessage = (event: WanEvent) => resolveEventMessage(event, resolvedLocale.value, "logs.list.fallback");
const eventWanLabel = (event: WanEvent) => event.wan_display_name ?? event.wan_id ?? null;
const eventTimestampLabel = (event: WanEvent) => formatLocalTimestamp(event.timestamp) ?? event.timestamp ?? null;

function findVisibleAnchor() {
  const container = listRef.value;
  if (!container) {
    return null;
  }

  const containerRect = container.getBoundingClientRect();
  const items = [...container.querySelectorAll<HTMLButtonElement>(".log-list__item[data-event-key]")];
  for (const item of items) {
    const rect = item.getBoundingClientRect();
    if (rect.bottom > containerRect.top + 4) {
      return {
        key: item.dataset.eventKey ?? "",
        top: rect.top,
      };
    }
  }

  return null;
}

function restorePrependAnchor() {
  const container = listRef.value;
  const anchor = prependAnchor.value;
  if (!container || !anchor) {
    return;
  }

  const anchorElement = container.querySelector<HTMLButtonElement>(`.log-list__item[data-event-key="${anchor.key}"]`);
  if (!anchorElement) {
    prependAnchor.value = null;
    return;
  }

  const delta = anchorElement.getBoundingClientRect().top - anchor.top;
  container.scrollTop += delta;
  prependAnchor.value = null;
}

function syncViewportAtLiveEdge() {
  const container = listRef.value;
  if (!container) {
    return;
  }

  const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
  const isDescending = eventFilters.value.sort === "desc";
  const isAtLiveEdge = isDescending
    ? container.scrollTop < 8 && eventsWindowStart.value === 0
    : distanceToBottom < 8 && !eventsHasNext.value;
  appStore.setEventsViewportAtLiveEdge(isAtLiveEdge);
}

function onScroll(event: Event) {
  const element = event.target as HTMLElement;
  if (element.scrollTop < 96 && eventsHasPrevious.value && !eventsLoadingPrevious.value) {
    prependAnchor.value = findVisibleAnchor();
    void appStore.loadPreviousEvents().then(() => {
      void nextTick(() => {
        restorePrependAnchor();
        syncViewportAtLiveEdge();
      });
    });
  }

  const distanceToBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
  if (distanceToBottom < 96 && eventsHasNext.value && !eventsLoadingMore.value) {
    void appStore.loadMoreEvents();
  }
  syncViewportAtLiveEdge();
}

function handleCacheLimitChange(value: string) {
  if (value !== "200" && value !== "500" && value !== "1000") {
    return;
  }

  setCacheLimit(value);
  void appStore.loadEventsPage(null, appStore.eventFilters);
}

function handleSelect(event: WanEvent) {
  selectEvent(event);
  emit("select");
}

function syncLoadMoreObserver() {
  loadMoreObserver?.disconnect();
  loadMoreObserver = null;

  if (
    typeof window === "undefined"
    || typeof IntersectionObserver === "undefined"
    || !listRef.value
    || !loadMoreRef.value
  ) {
    return;
  }

  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (
        entries.some((entry) => entry.isIntersecting)
        && eventsHasNext.value
        && !eventsLoadingMore.value
        && listRef.value
        && listRef.value.scrollHeight > listRef.value.clientHeight + 48
      ) {
        void appStore.loadMoreEvents();
      }
    },
    {
      root: listRef.value,
      rootMargin: "0px 0px 160px 0px",
      threshold: 0.01,
    },
  );

  loadMoreObserver.observe(loadMoreRef.value);
}

onMounted(() => {
  void nextTick(() => {
    syncLoadMoreObserver();
    syncViewportAtLiveEdge();
  });
});

onBeforeUnmount(() => {
  loadMoreObserver?.disconnect();
  loadMoreObserver = null;
});

watch([annotatedFilteredEvents, eventsHasNext, eventFilters], () => {
  void nextTick(() => {
    syncLoadMoreObserver();
    syncViewportAtLiveEdge();
  });
});
</script>

<style scoped>
.log-list {
  display: grid;
  gap: 16px;
  align-content: start;
  padding: 18px;
  border-radius: 24px;
  border: 1px solid var(--surface-border);
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  overflow: hidden;
  box-shadow: none;
}

.log-list--fixed-height {
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  height: 100%;
  min-height: 0;
  max-height: none;
}

.log-list__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.log-list__summary,
.log-list__empty,
.log-list__footer,
.log-list__window-status,
.log-list__meta,
.log-list__message {
  margin: 0;
  color: var(--muted);
}

.log-list__limit-control {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.log-list__limit-label {
  color: var(--muted);
  font-size: 0.84rem;
  white-space: nowrap;
}

.log-list__limit-control :deep(.glass-select) {
  min-width: 88px;
}

.log-list__items {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
  min-height: 0;
  overflow: auto;
  padding-right: 4px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

.log-list__item {
  width: 100%;
  display: grid;
  gap: 8px;
  align-content: start;
  text-align: left;
  padding: 14px 16px;
  border-radius: 18px;
  border: 1px solid var(--surface-border);
  background: var(--panel-inner-bg);
  box-shadow: none;
  color: var(--text);
  cursor: pointer;
  transition:
    border-color 180ms ease,
    background-color 180ms ease,
    box-shadow 180ms ease;
}

.log-list__item--active {
  border-color: var(--panel-selected-border);
  background: var(--panel-selected-bg);
  box-shadow: var(--panel-selected-shadow);
}

.log-list__item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.log-list__badge {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.log-list__badge--ok {
  color: var(--success);
  background: color-mix(in srgb, var(--success) 15%, transparent);
}

.log-list__badge--error {
  color: #cf5b78;
  background: color-mix(in srgb, #cf5b78 15%, transparent);
}

.log-list__message {
  color: var(--text);
}

.log-list__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 0.84rem;
}

.log-list__window-status {
  padding: 4px 0 2px;
  font-size: 0.82rem;
  text-align: center;
}

.log-list__footer-slot {
  min-height: 1.5rem;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  padding: 0 16px 0.25rem;
}

.log-list__load-more-sentinel {
  height: 1px;
  list-style: none;
}

.log-list__items::-webkit-scrollbar {
  width: 10px;
}

.log-list__items::-webkit-scrollbar-track {
  background: transparent;
}

.log-list__items::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

@media (max-width: 720px) {
  .log-list__header {
    align-items: flex-start;
  }

  .log-list__footer-slot {
    flex-wrap: wrap;
  }

  .log-list__limit-control {
    margin-left: auto;
  }
}
</style>
