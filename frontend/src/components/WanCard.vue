<template>
  <article
    class="wan-card"
    :class="[`wan-card--${tone}`, { 'wan-card--selected': selected, 'wan-card--compact': compact }]"
  >
    <header class="wan-card__header">
      <div class="wan-card__header-main">
        <p class="wan-card__eyebrow">{{ t(resolvedLocale, "wan.card.eyebrow") }}</p>
        <h2>{{ wan.display_name }}</h2>
      </div>
      <button v-if="editable" class="wan-card__button" type="button" @click="emit('edit')">
        {{ t(resolvedLocale, "wan.card.edit") }}
      </button>
    </header>

    <div class="wan-card__status">
      <span class="wan-card__dot" aria-hidden="true"></span>
      <span>{{ statusLabel }}</span>
    </div>

    <dl class="wan-card__details">
      <div>
        <dt>{{ t(resolvedLocale, "wan.card.interface") }}</dt>
        <dd>{{ wan.interface_name }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "wan.card.currentIp") }}</dt>
        <dd class="wan-card__value-scroll">
          <span>{{ wan.current_ip || t(resolvedLocale, "wan.card.unavailable") }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "wan.card.failures") }}</dt>
        <dd>{{ wan.consecutive_failures ?? 0 }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "wan.card.recoveryAttempts") }}</dt>
        <dd>{{ wan.recovery_attempts_in_window ?? 0 }}</dd>
      </div>
      <div v-if="!compact">
        <dt>{{ t(resolvedLocale, "wan.card.recovery") }}</dt>
        <dd>{{ recoveryLabel }}</dd>
      </div>
    </dl>
  </article>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../i18n";
import { useLocaleStore } from "../stores/locale";
import type { WanConfig } from "../types";

const props = defineProps<{
  wan: WanConfig;
  selected?: boolean;
  compact?: boolean;
  editable?: boolean;
}>();

const emit = defineEmits<{
  (event: "edit"): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const tone = computed(() => {
  if (props.wan.interface_present === false) {
    return "missing";
  }
  if (!props.wan.enabled) {
    return "paused";
  }
  if (props.wan.last_result === "error") {
    return "unhealthy";
  }

  return props.wan.running ? "healthy" : "watching";
});

const statusLabel = computed(() => {
  if (props.wan.interface_present === false) {
    return t(resolvedLocale.value, "wan.status.missing");
  }
  if (!props.wan.enabled) {
    return t(resolvedLocale.value, "wan.status.paused");
  }
  if (props.wan.last_result === "error") {
    return t(resolvedLocale.value, "wan.status.unhealthy");
  }

  return props.wan.running
    ? t(resolvedLocale.value, "wan.status.healthy")
    : t(resolvedLocale.value, "wan.status.monitoring");
});

const recoveryLabel = computed(() =>
  t(resolvedLocale.value, `recovery.type.${props.wan.recovery.type}` as never),
);
</script>

<style scoped>
.wan-card {
  display: grid;
  gap: 16px;
  min-width: 0;
  padding: 20px;
  border-radius: 26px;
  border: 1px solid var(--surface-border);
  background: var(--glass-panel-bg-strong);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: var(--glass-floating-shadow);
  transition:
    transform 180ms ease,
    border-color 180ms ease,
    background-color 180ms ease;
}

.wan-card--compact {
  gap: 10px;
  padding: 12px;
  border-radius: 18px;
}

.wan-card:hover {
  transform: translateY(-2px);
}

.wan-card--selected {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--surface-border));
  background: color-mix(in srgb, var(--glass-panel-bg-soft) 78%, var(--accent-soft));
}

.wan-card__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
}

.wan-card__header-main {
  min-width: 0;
}

.wan-card__eyebrow {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.wan-card h2 {
  margin: 0;
  font-size: 1.15rem;
}

.wan-card--compact h2 {
  font-size: 0.92rem;
}

.wan-card__button {
  border: 0;
  border-radius: 999px;
  padding: 10px 14px;
  cursor: pointer;
  color: var(--text);
  background: var(--glass-control-bg);
  box-shadow: var(--glass-floating-shadow);
  font-weight: 700;
}

.wan-card__status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 0.92rem;
  font-weight: 600;
}

.wan-card--compact .wan-card__status {
  gap: 8px;
  font-size: 0.78rem;
}

.wan-card__dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: var(--success);
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--success) 16%, transparent);
}

.wan-card--watching .wan-card__dot {
  background: var(--accent);
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent) 16%, transparent);
}

.wan-card--paused .wan-card__dot {
  background: color-mix(in srgb, var(--muted) 70%, white);
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--muted) 10%, transparent);
}

.wan-card--compact .wan-card__dot {
  width: 8px;
  height: 8px;
}

.wan-card--missing .wan-card__dot {
  background: #c55a11;
  box-shadow: 0 0 0 6px rgba(197, 90, 17, 0.14);
}

.wan-card--unhealthy .wan-card__dot {
  background: #c55a11;
  box-shadow: 0 0 0 6px rgba(197, 90, 17, 0.14);
}

.wan-card__details {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 16px;
  margin: 0;
}

.wan-card--compact .wan-card__details {
  gap: 8px 10px;
}

.wan-card__details dt {
  margin: 0 0 4px;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}

.wan-card__details dd {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  min-width: 0;
}

.wan-card__value-scroll {
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
}

.wan-card__value-scroll::-webkit-scrollbar {
  display: none;
}

.wan-card__value-scroll > span {
  display: inline-block;
  min-width: 100%;
}

.wan-card--compact .wan-card__details dt {
  margin-bottom: 2px;
  font-size: 0.64rem;
}

.wan-card--compact .wan-card__details dd {
  font-size: 0.8rem;
}

@media (max-width: 720px) {
  .wan-card {
    gap: 12px;
    min-width: 0;
    padding: 14px;
    border-radius: 20px;
  }

  .wan-card__eyebrow {
    margin-bottom: 4px;
    font-size: 0.64rem;
  }

  .wan-card h2 {
    font-size: 1rem;
  }

  .wan-card__status {
    gap: 8px;
    font-size: 0.8rem;
  }

  .wan-card__details {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 10px;
  }

  .wan-card__details dt {
    margin-bottom: 2px;
    font-size: 0.64rem;
  }

  .wan-card__details dd {
    font-size: 0.8rem;
  }

  .wan-card__dot {
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--success) 16%, transparent);
  }

  .wan-card--watching .wan-card__dot {
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 16%, transparent);
  }

  .wan-card--paused .wan-card__dot {
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--muted) 10%, transparent);
  }

  .wan-card--missing .wan-card__dot,
  .wan-card--unhealthy .wan-card__dot {
    box-shadow: 0 0 0 5px rgba(197, 90, 17, 0.14);
  }
}

</style>
