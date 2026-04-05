<template>
  <section class="log-filters" aria-label="Log filters">
    <div class="log-filters__header">
      <p class="eyebrow">{{ t(resolvedLocale, "logs.filters.eyebrow") }}</p>
      <h2>{{ t(resolvedLocale, "logs.filters.title") }}</h2>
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
        <GlassSelect
          :label="t(resolvedLocale, 'logs.filters.outcome')"
          :model-value="outcomeFilter"
          :options="outcomeOptions"
          @update:model-value="onOutcomeFilterChange"
        />
      </label>

      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.filters.type") }}</span>
        <GlassSelect
          :label="t(resolvedLocale, 'logs.filters.type')"
          :model-value="typeFilter"
          :options="typeOptions"
          @update:model-value="onTypeFilterChange"
        />
      </label>

      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.filters.sort") }}</span>
        <GlassSelect
          :label="t(resolvedLocale, 'logs.filters.sort')"
          :model-value="sortOrder"
          :options="sortOptions"
          @update:model-value="onSortOrderChange"
        />
      </label>

      <label class="log-filters__field">
        <span>{{ t(resolvedLocale, "logs.list.limitLabel") }}</span>
        <GlassSelect
          :label="t(resolvedLocale, 'logs.list.limitLabel')"
          :model-value="cacheLimit"
          :options="cacheLimitOptions"
          @update:model-value="onCacheLimitChange"
        />
      </label>

      <button type="button" class="log-filters__clear" @click="clearFilters">
        {{ t(resolvedLocale, "logs.filters.clear") }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { storeToRefs } from "pinia";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import { useAppStore } from "../../stores/app";
import { useLogsStore } from "../../stores/logs";
import GlassSelect from "../ui/GlassSelect.vue";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const appStore = useAppStore();
const logsStore = useLogsStore();
const { search, outcomeFilter, sortOrder, typeFilter, cacheLimit } = storeToRefs(logsStore);
const { eventTypes } = storeToRefs(logsStore);
const outcomeOptions = computed(() => [
  { value: "all", label: t(resolvedLocale.value, "logs.filters.outcome.all") },
  { value: "ok", label: t(resolvedLocale.value, "logs.filters.outcome.ok") },
  { value: "error", label: t(resolvedLocale.value, "logs.filters.outcome.error") },
]);
const typeOptions = computed(() => [
  { value: "all", label: t(resolvedLocale.value, "logs.filters.type.all") },
  ...eventTypes.value.map((type) => ({ value: type, label: type })),
]);
const sortOptions = computed(() => [
  { value: "desc", label: t(resolvedLocale.value, "logs.filters.sort.desc") },
  { value: "asc", label: t(resolvedLocale.value, "logs.filters.sort.asc") },
]);
const cacheLimitOptions = [
  { value: "200", label: "200" },
  { value: "500", label: "500" },
  { value: "1000", label: "1000" },
];

const clearFilters = logsStore.clearFilters;
const onOutcomeFilterChange = (value: string) => {
  outcomeFilter.value = value as typeof outcomeFilter.value;
};
const onTypeFilterChange = (value: string) => {
  typeFilter.value = value;
};
const onSortOrderChange = (value: string) => {
  sortOrder.value = value as typeof sortOrder.value;
};
const onCacheLimitChange = (value: string) => {
  if (value !== "200" && value !== "500" && value !== "1000") {
    return;
  }

  logsStore.setCacheLimit(value);
  void appStore.loadEventsPage(null, {
    search: search.value.trim(),
    outcome: outcomeFilter.value,
    type: typeFilter.value,
    sort: sortOrder.value,
  });
};

watch([search, outcomeFilter, typeFilter, sortOrder], () => {
  void appStore.loadEventsPage(null, {
    search: search.value.trim(),
    outcome: outcomeFilter.value,
    type: typeFilter.value,
    sort: sortOrder.value,
  });
});
</script>

<style scoped>
.log-filters {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 16px;
  align-content: start;
  padding: 16px;
  border-radius: 24px;
  border: 1px solid var(--surface-border);
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  box-shadow: none;
}

.log-filters__header {
  display: grid;
  gap: 8px;
}

.log-filters h2 {
  margin: 0;
  font-size: 1.08rem;
}

.log-filters__controls {
  display: grid;
  grid-template-columns: minmax(220px, 1.35fr) repeat(4, minmax(132px, 0.78fr)) minmax(136px, auto);
  gap: 12px;
  align-items: end;
  min-height: 0;
}

.log-filters__field {
  display: grid;
  gap: 8px;
  min-width: 0;
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 600;
}

.log-filters__input,
.log-filters__clear {
  min-height: var(--control-height);
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--surface-border) 90%, rgba(255, 255, 255, 0.14));
  background: var(--panel-control-bg);
  box-shadow: none;
  color: var(--text);
  padding: 0 16px;
  backdrop-filter: blur(18px) saturate(150%);
}

.log-filters__input {
  min-width: 0;
}

.log-filters__input::placeholder {
  color: color-mix(in srgb, var(--text) 62%, var(--muted));
  opacity: 1;
  text-overflow: ellipsis;
}

.log-filters__input:hover,
.log-filters__clear:hover {
  border-color: color-mix(in srgb, var(--accent) 24%, var(--surface-border));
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

@media (max-width: 1180px) {
  .log-filters__controls {
    grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr));
  }

  .log-filters__clear {
    width: 100%;
  }
}

@media (max-width: 920px) {
  .log-filters__controls {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .log-filters__field:first-child {
    grid-column: 1 / -1;
  }
}

@media (max-width: 760px) {
  .log-filters__controls {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 1260px) {
  .log-filters {
    height: 100%;
    padding: 14px;
    border-radius: 22px;
    backdrop-filter: none;
  }

  .log-filters h2 {
    font-size: 1rem;
  }

  .log-filters__controls {
    overflow: auto;
    align-content: start;
    padding-right: 4px;
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
  }

  .log-filters__controls::-webkit-scrollbar {
    width: 10px;
  }

  .log-filters__controls::-webkit-scrollbar-track {
    background: transparent;
  }

  .log-filters__controls::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
    background-clip: padding-box;
  }
}
</style>
