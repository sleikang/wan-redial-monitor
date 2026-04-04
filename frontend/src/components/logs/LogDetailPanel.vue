<template>
  <section class="log-detail-panel log-detail-panel--fixed-height" aria-label="Event details">
    <div class="log-detail-panel__header">
      <h2>{{ t(resolvedLocale, "logs.detail.title") }}</h2>
      <p v-if="selectedEvent" class="log-detail-panel__summary">
        {{ selectedEvent.type }}
      </p>
    </div>

    <p v-if="!selectedEvent" class="log-detail-panel__empty">
      {{ t(resolvedLocale, "logs.detail.empty") }}
    </p>

    <div v-else class="log-detail-panel__body">
      <dl class="log-detail-panel__meta">
        <div>
          <dt>{{ t(resolvedLocale, "logs.detail.meta.wan") }}</dt>
          <dd>{{ selectedEvent.wan_display_name ?? selectedEvent.wan_id ?? "—" }}</dd>
        </div>
        <div>
          <dt>{{ t(resolvedLocale, "logs.detail.meta.timestamp") }}</dt>
          <dd>{{ selectedEventTimestamp ?? "—" }}</dd>
        </div>
        <div>
          <dt>{{ t(resolvedLocale, "logs.detail.meta.outcome") }}</dt>
          <dd>
            <span v-if="selectedEvent.ok === true">{{ t(resolvedLocale, "logs.detail.outcome.ok") }}</span>
            <span v-else-if="selectedEvent.ok === false">{{ t(resolvedLocale, "logs.detail.outcome.error") }}</span>
            <span v-else>{{ t(resolvedLocale, "logs.detail.outcome.neutral") }}</span>
          </dd>
        </div>
        <div v-if="selectedEventInterfaceName">
          <dt>{{ t(resolvedLocale, "logs.detail.meta.interface") }}</dt>
          <dd>{{ selectedEventInterfaceName }}</dd>
        </div>
      </dl>

      <section v-if="selectedEventCommandText" class="log-detail-panel__payload">
        <h3>{{ t(resolvedLocale, "logs.detail.command") }}</h3>
        <pre>{{ selectedEventCommandText }}</pre>
      </section>

      <section v-if="selectedEventCommandsText" class="log-detail-panel__payload">
        <h3>{{ t(resolvedLocale, "logs.detail.commands") }}</h3>
        <pre>{{ selectedEventCommandsText }}</pre>
      </section>

      <section v-if="selectedEventReasonParamsText" class="log-detail-panel__payload">
        <h3>{{ t(resolvedLocale, "logs.detail.reasonParams") }}</h3>
        <pre>{{ selectedEventReasonParamsText }}</pre>
      </section>

      <section v-if="selectedEventRecoveryDetailsText" class="log-detail-panel__payload">
        <h3>{{ t(resolvedLocale, "logs.detail.recoveryDetails") }}</h3>
        <pre>{{ selectedEventRecoveryDetailsText }}</pre>
      </section>

      <section class="log-detail-panel__payload">
        <h3>{{ t(resolvedLocale, "logs.detail.raw") }}</h3>
        <pre>{{ payload }}</pre>
      </section>
    </div>

    <div class="log-detail-panel__footer-spacer" aria-hidden="true"></div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";

import { t } from "../../i18n";
import { formatLocalTimestamp } from "../../lib/dateTime";
import { useLocaleStore } from "../../stores/locale";
import { useLogsStore } from "../../stores/logs";

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const logsStore = useLogsStore();
const { selectedEvent } = storeToRefs(logsStore);

function formatCommandValue(value: unknown): string | null {
  if (!Array.isArray(value)) {
    return null;
  }
  if (!value.every((item) => typeof item === "string")) {
    return null;
  }
  return value.join(" ");
}

function formatPayloadValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => formatPayloadValue(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => {
        if (key === "timestamp" && typeof item === "string") {
          return [key, formatLocalTimestamp(item) ?? item];
        }
        return [key, formatPayloadValue(item)];
      }),
    );
  }

  return value;
}

const payload = computed(() => JSON.stringify(formatPayloadValue(selectedEvent.value), null, 2));
const selectedEventTimestamp = computed(() =>
  formatLocalTimestamp(selectedEvent.value?.timestamp) ?? selectedEvent.value?.timestamp ?? null,
);
const selectedEventInterfaceName = computed(() => {
  const direct = selectedEvent.value?.interface_name;
  if (typeof direct === "string" && direct.trim()) {
    return direct;
  }
  const fromReasonParams = selectedEvent.value?.reason_params;
  if (
    fromReasonParams &&
    typeof fromReasonParams === "object" &&
    typeof (fromReasonParams as Record<string, unknown>).interface_name === "string"
  ) {
    return (fromReasonParams as Record<string, string>).interface_name;
  }
  return null;
});
const selectedEventCommandText = computed(() => formatCommandValue(selectedEvent.value?.command));
const selectedEventCommandsText = computed(() => {
  const commands = selectedEvent.value?.commands;
  if (!Array.isArray(commands)) {
    return null;
  }
  const lines = commands
    .map((command) => formatCommandValue(command))
    .filter((line): line is string => Boolean(line));
  return lines.length > 0 ? lines.join("\n") : null;
});
const selectedEventReasonParamsText = computed(() => {
  const params = selectedEvent.value?.reason_params;
  if (!params || typeof params !== "object" || Object.keys(params).length === 0) {
    return null;
  }
  return JSON.stringify(formatPayloadValue(params), null, 2);
});
const selectedEventRecoveryDetailsText = computed(() => {
  const details = selectedEvent.value?.recovery_details;
  if (!details || typeof details !== "object" || Object.keys(details).length === 0) {
    return null;
  }
  return JSON.stringify(formatPayloadValue(details), null, 2);
});
</script>

<style scoped>
.log-detail-panel {
  display: grid;
  gap: 16px;
  align-content: start;
  align-self: start;
  padding: 18px;
  border-radius: 24px;
  border: 1px solid var(--surface-border);
  background: var(--glass-panel-bg);
  backdrop-filter: blur(16px) saturate(150%);
  box-shadow: var(--glass-surface-shadow);
}

.log-detail-panel--fixed-height {
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100%;
  min-height: 0;
  max-height: none;
}

.log-detail-panel__header {
  display: grid;
  gap: 6px;
}

.log-detail-panel h2,
.log-detail-panel h3 {
  margin: 0;
}

.log-detail-panel__summary,
.log-detail-panel__empty,
.log-detail-panel__meta dt,
.log-detail-panel__meta dd {
  margin: 0;
  color: var(--muted);
}

.log-detail-panel__meta {
  display: grid;
  gap: 12px;
}

.log-detail-panel__body {
  min-height: 0;
  overflow: auto;
  display: grid;
  align-content: start;
  gap: 16px;
  padding-right: 4px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

.log-detail-panel__meta > div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.log-detail-panel__meta dd {
  color: var(--text);
}

.log-detail-panel__payload {
  display: grid;
  gap: 10px;
  align-content: start;
}

.log-detail-panel pre {
  margin: 0;
  padding: 16px;
  border-radius: 18px;
  overflow: auto;
  background: var(--glass-panel-bg-strong);
  border: 1px solid var(--surface-border);
  box-shadow: var(--glass-floating-shadow);
  color: var(--text);
  font-size: 0.84rem;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.log-detail-panel__body::-webkit-scrollbar {
  width: 10px;
}

.log-detail-panel__body::-webkit-scrollbar-track {
  background: transparent;
}

.log-detail-panel__body::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

.log-detail-panel__footer-spacer {
  min-height: 1.5rem;
}
</style>
