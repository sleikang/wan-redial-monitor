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
      <div class="system-header__locale-switch">
        <span class="system-header__locale-label">{{ t(resolvedLocale, "header.localeLabel") }}</span>
        <div
          class="system-header__locale-group"
          role="radiogroup"
          :aria-label="t(resolvedLocale, 'header.localeLabel')"
        >
          <button
            v-for="(mode, index) in localeModes"
            :key="mode"
            :ref="(el) => setLocaleModeRef(el, index)"
            type="button"
            role="radio"
            :aria-checked="localeMode === mode"
            :tabindex="localeMode === mode ? 0 : -1"
            class="system-header__locale-option"
            :class="{ 'system-header__locale-option--active': localeMode === mode }"
            @click="emit('locale-change', mode)"
            @keydown="handleLocaleKeydown($event, index)"
          >
            {{ t(resolvedLocale, `locale.${mode}`) }}
          </button>
        </div>
      </div>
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
import { nextTick, ref, type ComponentPublicInstance } from "vue";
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
const localeModes: LocaleMode[] = ["auto", "zh-CN", "en-US"];
const localeOptionRefs = ref<Array<HTMLButtonElement | null>>([]);

function setLocaleModeRef(el: Element | ComponentPublicInstance | null, index: number) {
  localeOptionRefs.value[index] = el instanceof HTMLButtonElement ? el : null;
}

function activateLocaleMode(mode: LocaleMode) {
  emit("locale-change", mode);
}

function focusLocaleMode(index: number) {
  nextTick(() => {
    localeOptionRefs.value[index]?.focus();
  });
}

function selectRelativeLocaleMode(currentIndex: number, offset: number) {
  const nextIndex = (currentIndex + offset + localeModes.length) % localeModes.length;
  activateLocaleMode(localeModes[nextIndex]);
  focusLocaleMode(nextIndex);
}

function handleLocaleKeydown(event: KeyboardEvent, index: number) {
  switch (event.key) {
    case " ":
    case "Enter":
      event.preventDefault();
      activateLocaleMode(localeModes[index]);
      break;
    case "ArrowLeft":
    case "ArrowUp":
      event.preventDefault();
      selectRelativeLocaleMode(index, -1);
      break;
    case "ArrowRight":
    case "ArrowDown":
      event.preventDefault();
      selectRelativeLocaleMode(index, 1);
      break;
    case "Home":
      event.preventDefault();
      activateLocaleMode(localeModes[0]);
      focusLocaleMode(0);
      break;
    case "End":
      event.preventDefault();
      activateLocaleMode(localeModes[localeModes.length - 1]);
      focusLocaleMode(localeModes.length - 1);
      break;
  }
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
  display: grid;
  justify-items: end;
  gap: 10px;
  color: var(--muted);
  font-size: 0.88rem;
  font-weight: 600;
}

.system-header__locale-label {
  display: inline-flex;
}

.system-header__locale-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px) saturate(150%);
}

.system-header__locale-option {
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  padding: 10px 14px;
  font-size: 0.92rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  cursor: pointer;
  transition:
    background-color 180ms ease,
    color 180ms ease,
    transform 180ms ease,
    box-shadow 180ms ease;
}

.system-header__locale-option:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.08);
}

.system-header__locale-option:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 50%, transparent);
  outline-offset: 2px;
}

.system-header__locale-option--active {
  color: var(--text);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.12));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 10px 20px rgba(0, 0, 0, 0.12);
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

  .system-header__locale-switch {
    justify-items: start;
  }

  .system-header__locale-group {
    flex-wrap: wrap;
  }
}
</style>
