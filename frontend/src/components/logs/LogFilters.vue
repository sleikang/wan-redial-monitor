<template>
  <section class="log-filters" aria-label="Log filters">
    <div class="log-filters__header">
      <p class="eyebrow">{{ t(resolvedLocale, "logs.filters.eyebrow") }}</p>
      <h2>{{ t(resolvedLocale, "logs.filters.title") }}</h2>
      <p class="log-filters__summary">
        {{ t(resolvedLocale, "logs.filters.summary", { count: filteredEvents.length, total: totalCount }) }}
      </p>
    </div>

    <div class="log-filters__controls">
      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.filters.search") }}</span>
        <input
          v-model="search"
          class="log-filters__input"
          type="search"
          :placeholder="t(resolvedLocale, 'logs.filters.searchPlaceholder')"
        />
      </label>

      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.filters.outcome") }}</span>
        <select v-model="outcomeFilter" class="log-filters__input">
          <option value="all">{{ t(resolvedLocale, "logs.filters.outcome.all") }}</option>
          <option value="ok">{{ t(resolvedLocale, "logs.filters.outcome.ok") }}</option>
          <option value="error">{{ t(resolvedLocale, "logs.filters.outcome.error") }}</option>
        </select>
      </label>

      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.filters.type") }}</span>
        <select v-model="typeFilter" class="log-filters__input">
          <option value="all">{{ t(resolvedLocale, "logs.filters.type.all") }}</option>
          <option v-for="type in eventTypes" :key="type" :value="type">
            {{ type }}
          </option>
        </select>
      </label>

      <button type="button" class="log-filters__clear" @click="clearFilters">
        {{ t(resolvedLocale, "logs.filters.clear") }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import { useAppStore } from "../../stores/app";
import { useLogsStore } from "../../stores/logs";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const appStore = useAppStore();
const logsStore = useLogsStore();
const { search, outcomeFilter, typeFilter } = storeToRefs(logsStore);
const { eventTypes, filteredEvents } = storeToRefs(logsStore);
const totalCount = computed(() => appStore.events.length);

const clearFilters = logsStore.clearFilters;
</script>

<style scoped>
.log-filters {
  display: grid;
  gap: 18px;
  padding: 18px;
  border-radius: 24px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(16px) saturate(150%);
}

.log-filters__header {
  display: grid;
  gap: 8px;
}

.log-filters h2 {
  margin: 0;
  font-size: 1.08rem;
}

.log-filters__summary {
  margin: 0;
  color: var(--muted);
}

.log-filters__controls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  gap: 12px;
  align-items: end;
}

.log-filters__field {
  display: grid;
  gap: 8px;
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 600;
}

.log-filters__input,
.log-filters__clear {
  min-height: 44px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.16);
  color: var(--text);
  padding: 0 14px;
  backdrop-filter: blur(14px);
}

.log-filters__input:focus-visible,
.log-filters__clear:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 45%, transparent);
  outline-offset: 2px;
}

.log-filters__clear {
  cursor: pointer;
  font-weight: 700;
}

@media (max-width: 900px) {
  .log-filters__controls {
    grid-template-columns: 1fr;
  }
}
</style>
