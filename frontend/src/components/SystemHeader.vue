<template>
  <header class="dashboard-shell__header">
    <div class="system-header__intro">
      <p class="eyebrow">{{ t(resolvedLocale, "header.eyebrow") }}</p>
      <h1>{{ title }}</h1>
      <p class="subtitle">
        {{ subtitle }}
      </p>
    </div>

    <div class="system-header__status">
      <label class="system-header__locale-switch">
        <span>{{ t(resolvedLocale, "header.localeLabel") }}</span>
        <select :value="localeMode" class="system-header__select" @change="onLocaleChange">
          <option value="auto">{{ t(resolvedLocale, "locale.auto") }}</option>
          <option value="zh-CN">{{ t(resolvedLocale, "locale.zh-CN") }}</option>
          <option value="en-US">{{ t(resolvedLocale, "locale.en-US") }}</option>
        </select>
      </label>
      <div class="status-pill">
        <span class="status-pill__dot" aria-hidden="true"></span>
        {{ connectionState }}
      </div>
      <p v-if="error" class="system-header__error">{{ error }}</p>
    </div>
  </header>

  <section class="dashboard-grid system-header__metrics" :aria-label="t(resolvedLocale, 'header.summary')">
    <article class="metric-card">
      <p class="metric-card__label">{{ t(resolvedLocale, "header.metrics.activeWans") }}</p>
      <strong class="metric-card__value">{{ wanCount.toString().padStart(2, "0") }}</strong>
      <span class="metric-card__hint">
        {{ t(resolvedLocale, "header.metrics.currentlyHealthy", { count: activeWanCount }) }}
      </span>
    </article>

    <article class="metric-card">
      <p class="metric-card__label">{{ t(resolvedLocale, "header.metrics.recoveryMode") }}</p>
      <strong class="metric-card__value">{{ t(resolvedLocale, "header.metrics.adaptive") }}</strong>
      <span class="metric-card__hint">{{ t(resolvedLocale, "header.metrics.optimisticUpdates") }}</span>
    </article>

    <article class="metric-card metric-card--accent">
      <p class="metric-card__label">{{ t(resolvedLocale, "header.metrics.statusStream") }}</p>
      <strong class="metric-card__value">{{ eventCount.toString().padStart(2, "0") }}</strong>
      <span class="metric-card__hint">{{ t(resolvedLocale, "header.metrics.recentEvents") }}</span>
    </article>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { t, type LocaleMode } from "../i18n";
import { useLocaleStore } from "../stores/locale";

const props = defineProps<{
  title: string;
  subtitle: string;
  connectionState: string;
  wanCount: number;
  activeWanCount: number;
  eventCount: number;
  localeMode: LocaleMode;
  error?: string | null;
}>();

const emit = defineEmits<{
  (event: "locale-change", value: LocaleMode): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

function onLocaleChange(event: Event) {
  emit("locale-change", (event.target as HTMLSelectElement).value as LocaleMode);
}
</script>

<style scoped>
.system-header__intro,
.system-header__status {
  position: relative;
  z-index: 1;
}

.system-header__status {
  display: grid;
  justify-items: end;
  gap: 10px;
}

.system-header__locale-switch {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 600;
}

.system-header__select {
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
  color: var(--text);
  padding: 8px 12px;
}

.system-header__error {
  margin: 0;
  padding: 10px 12px;
  border-radius: 14px;
  background: color-mix(in srgb, #c94b69 16%, transparent);
  color: #b83d5d;
  font-size: 0.88rem;
  max-width: 24rem;
}

@media (max-width: 720px) {
  .system-header__status {
    justify-items: start;
  }
}
</style>
