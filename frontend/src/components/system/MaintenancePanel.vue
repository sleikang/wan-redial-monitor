<template>
  <section class="system-panel" :aria-label="t(resolvedLocale, 'system.maintenance.title')">
    <header class="system-panel__header">
      <div>
        <p class="system-panel__eyebrow">{{ t(resolvedLocale, "system.maintenance.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "system.maintenance.title") }}</h2>
      </div>
      <p class="system-panel__summary">
        {{ t(resolvedLocale, "system.maintenance.summary") }}
      </p>
    </header>

    <div class="maintenance-actions">
      <button
        v-for="action in actions"
        :key="action.id"
        class="maintenance-button"
        :class="{
          'maintenance-button--supported': action.supported && !action.running,
          'maintenance-button--running': action.running,
        }"
        :disabled="!action.supported || action.running"
        type="button"
        @click="void runAction(action.id)"
      >
        <span>{{ t(resolvedLocale, action.labelKey as MessageKey) }}</span>
        <small>{{ action.running ? t(resolvedLocale, "system.maintenance.running") : actionStatusLabel(action.supported) }}</small>
      </button>
    </div>

    <p class="maintenance-note">
      {{ t(resolvedLocale, "system.maintenance.note") }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import type { SystemMaintenanceActionId } from "../../types";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { maintenanceActions } = storeToRefs(appStore);
const { resolvedLocale } = storeToRefs(localeStore);

const actions = computed(() =>
  maintenanceActions.value.map((action) => ({
    ...action,
    labelKey:
      action.id === "reload-runtime"
        ? "system.maintenance.reload"
        : action.id === "restart-monitoring"
          ? "system.maintenance.restart"
          : "system.maintenance.backup",
  })),
);

function actionStatusLabel(supported: boolean): string {
  return supported
    ? t(resolvedLocale.value, "system.maintenance.available")
    : t(resolvedLocale.value, "system.maintenance.disabled");
}

async function runAction(actionId: SystemMaintenanceActionId) {
  await appStore.runMaintenanceAction(actionId);
}
</script>

<style scoped>
.system-panel {
  display: grid;
  gap: 18px;
  align-content: start;
  padding: 22px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: var(--glass-panel-bg);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: var(--glass-surface-shadow);
}

.system-panel__header {
  display: grid;
  gap: 10px;
}

.system-panel__eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.system-panel h2 {
  margin: 0;
  font-size: 1.25rem;
}

.system-panel__summary,
.maintenance-note {
  margin: 0;
  color: var(--muted);
}

.maintenance-actions {
  display: grid;
  gap: 12px;
}

.maintenance-button {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  border: 1px solid var(--surface-border);
  border-radius: 18px;
  background: var(--glass-panel-bg-strong);
  box-shadow: var(--glass-floating-shadow);
  color: var(--muted);
  text-align: left;
  cursor: pointer;
  transition:
    transform 160ms ease,
    opacity 160ms ease,
    box-shadow 160ms ease,
    border-color 160ms ease,
    background-color 160ms ease;
}

.maintenance-button span,
.maintenance-button small {
  display: block;
}

.maintenance-button span {
  font-weight: 700;
  color: var(--text);
}

.maintenance-button--supported:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--accent) 30%, var(--surface-border));
  background: color-mix(in srgb, var(--accent-soft) 18%, var(--glass-panel-bg-strong));
  box-shadow: var(--glass-surface-shadow);
}

.maintenance-button--running,
.maintenance-button:disabled {
  cursor: not-allowed;
  opacity: 0.76;
}
</style>
