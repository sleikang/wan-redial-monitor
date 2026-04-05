<template>
  <section class="log-filters" aria-label="Log filters">
    <div class="log-filters__desktop-layout">
      <div class="log-filters__header">
        <p class="eyebrow">{{ t(resolvedLocale, "logs.filters.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "logs.filters.title") }}</h2>
      </div>

      <div class="log-filters__top-controls">
        <label class="log-filters__field log-filters__field--search">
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
      </div>

      <div class="log-filters__bottom-controls">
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

.log-filters__desktop-layout,
.log-filters__top-controls,
.log-filters__bottom-controls {
  display: grid;
  gap: 12px;
  min-width: 0;
}

.log-filters h2 {
  margin: 0;
  font-size: 1.08rem;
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

.log-filters__field :deep(.glass-select),
.log-filters__field :deep(.glass-select__trigger),
.log-filters__field :deep(.glass-select__value) {
  min-width: 0;
}

.log-filters__field :deep(.glass-select__value) {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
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
  width: 100%;
}

@media (min-width: 1261px) {
  .log-filters__desktop-layout {
    grid-template-columns: max-content minmax(0, 1fr);
    grid-template-areas:
      "header top"
      "header bottom";
    align-items: start;
    column-gap: 14px;
  }

  .log-filters__header {
    grid-area: header;
    align-self: start;
    justify-self: start;
  }

  .log-filters__top-controls {
    grid-area: top;
    grid-template-columns: minmax(240px, 1.3fr) minmax(180px, 0.78fr);
    align-items: end;
  }

  .log-filters__bottom-controls {
    grid-area: bottom;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: end;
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

  .log-filters__desktop-layout,
  .log-filters__top-controls,
  .log-filters__bottom-controls {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: auto;
    align-content: start;
    padding-right: 4px;
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
  }

  .log-filters__desktop-layout {
    overflow: visible;
    padding-right: 0;
  }

  .log-filters__field--search {
    grid-column: 1 / -1;
  }

  .log-filters__desktop-layout::-webkit-scrollbar,
  .log-filters__top-controls::-webkit-scrollbar,
  .log-filters__bottom-controls::-webkit-scrollbar {
    width: 10px;
  }

  .log-filters__desktop-layout::-webkit-scrollbar-track,
  .log-filters__top-controls::-webkit-scrollbar-track,
  .log-filters__bottom-controls::-webkit-scrollbar-track {
    background: transparent;
  }

  .log-filters__desktop-layout::-webkit-scrollbar-thumb,
  .log-filters__top-controls::-webkit-scrollbar-thumb,
  .log-filters__bottom-controls::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
    background-clip: padding-box;
  }
}

@media (max-width: 920px) {
  .log-filters__desktop-layout,
  .log-filters__top-controls,
  .log-filters__bottom-controls {
    grid-template-columns: 1fr;
  }
}
</style>
