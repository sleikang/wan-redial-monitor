<template>
  <section class="event-stream" :class="{ 'event-stream--compact': props.compact }">
    <div class="event-stream__header">
      <div>
        <p v-if="!props.compact" class="event-stream__eyebrow">{{ t(resolvedLocale, "events.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "events.title") }}</h2>
      </div>
      <div class="event-stream__header-meta">
        <p v-if="!props.compact" class="event-stream__summary">
          {{ t(resolvedLocale, "events.summary", { count: effectiveTotalCount }) }}
        </p>
        <RouterLink v-if="props.showAllLink && overflowCount > 0" class="event-stream__more-link" to="/logs">
          {{ t(resolvedLocale, "events.more", { count: overflowCount }) }}
        </RouterLink>
      </div>
    </div>

    <div v-if="props.items.length === 0" class="event-stream__empty">
      {{ t(resolvedLocale, "events.empty") }}
    </div>

    <ul v-else class="event-stream__list">
      <li
        v-for="(event, index) in visibleItems"
        :key="`${event.type}-${event.timestamp ?? index}`"
        class="event-stream__item"
      >
        <div class="event-stream__item-top">
          <strong>{{ event.type }}</strong>
          <span v-if="event.ok === true" class="event-stream__badge event-stream__badge--ok">
            {{ t(resolvedLocale, "events.ok") }}
          </span>
          <span v-else-if="event.ok === false" class="event-stream__badge event-stream__badge--error">
            {{ t(resolvedLocale, "events.error") }}
          </span>
        </div>
        <p class="event-stream__message">{{ eventMessage(event) }}</p>
        <p class="event-stream__meta">
          <span v-if="eventWanLabel(event)">{{ eventWanLabel(event) }}</span>
          <span v-if="eventTimestampLabel(event)">{{ eventTimestampLabel(event) }}</span>
        </p>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";
import { RouterLink } from "vue-router";

import { t } from "../i18n";
import { formatLocalTimestamp } from "../lib/dateTime";
import { resolveEventMessage } from "../lib/eventMessage";
import { useLocaleStore } from "../stores/locale";
import type { WanEvent } from "../types";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const props = withDefaults(
  defineProps<{
    items: WanEvent[];
    compact?: boolean;
    maxItems?: number;
    showAllLink?: boolean;
    totalCount?: number;
  }>(),
  {
    compact: false,
    maxItems: Number.POSITIVE_INFINITY,
    showAllLink: false,
    totalCount: undefined,
  },
);

const visibleItems = computed(() => props.items.slice(0, props.maxItems));
const effectiveTotalCount = computed(() => props.totalCount ?? props.items.length);
const overflowCount = computed(() => Math.max(effectiveTotalCount.value - visibleItems.value.length, 0));
const eventMessage = (event: WanEvent) => resolveEventMessage(event, resolvedLocale.value, "events.fallback");
const eventWanLabel = (event: WanEvent) => event.wan_display_name ?? event.wan_id ?? null;
const eventTimestampLabel = (event: WanEvent) => formatLocalTimestamp(event.timestamp) ?? event.timestamp ?? null;
</script>

<style scoped>
.event-stream {
  display: grid;
  gap: 16px;
  align-content: start;
  margin-top: 22px;
  padding: 18px;
  border-radius: 24px;
  border: 1px solid var(--surface-border);
  background: var(--panel-outer-bg);
  backdrop-filter: blur(16px) saturate(150%);
  box-shadow: none;
}

.event-stream--compact {
  gap: 12px;
  padding: 14px 16px;
  margin-top: 0;
}

.event-stream__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}

.event-stream__header-meta {
  display: grid;
  justify-items: end;
  gap: 8px;
}

.event-stream__eyebrow {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.event-stream h2 {
  margin: 0;
  font-size: 1.08rem;
}

.event-stream__summary {
  margin: 0;
  color: var(--muted);
}

.event-stream__more-link {
  color: var(--accent);
  font-size: 0.84rem;
  font-weight: 700;
  text-decoration: none;
}

.event-stream__empty {
  color: var(--muted);
  line-height: 1.6;
}

.event-stream__list {
  display: grid;
  grid-template-columns: repeat(4, minmax(240px, 1fr));
  grid-auto-flow: column;
  grid-auto-columns: minmax(240px, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-x: auto;
  overflow-y: hidden;
  align-items: stretch;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

.event-stream__list::-webkit-scrollbar {
  height: 10px;
}

.event-stream__list::-webkit-scrollbar-track {
  background: transparent;
}

.event-stream__list::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

.event-stream__item {
  display: grid;
  gap: 8px;
  align-content: start;
  min-width: 0;
  padding: 14px 16px;
  border-radius: 18px;
  background: var(--panel-inner-bg);
  border: 1px solid var(--surface-border);
  box-shadow: none;
}

.event-stream--compact .event-stream__item {
  padding: 12px 14px;
  min-height: 92px;
}

.event-stream__item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.event-stream__badge {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.event-stream__badge--ok {
  color: var(--success);
  background: color-mix(in srgb, var(--success) 15%, transparent);
}

.event-stream__badge--error {
  color: #cf5b78;
  background: color-mix(in srgb, #cf5b78 15%, transparent);
}

.event-stream__message {
  margin: 0;
  color: var(--muted);
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
}

.event-stream__message {
  color: var(--text);
}

.event-stream__meta {
  margin: 0;
  display: flex;
  gap: 12px;
  font-size: 0.84rem;
  color: var(--muted);
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
}

.event-stream__message::-webkit-scrollbar,
.event-stream__meta::-webkit-scrollbar {
  display: none;
}

@media (max-width: 720px) {
  .event-stream__list {
    grid-template-columns: repeat(2, minmax(180px, 1fr));
    grid-auto-columns: minmax(180px, 1fr);
  }
}
</style>
