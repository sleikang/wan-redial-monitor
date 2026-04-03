<template>
  <section class="system-panel" :aria-label="t(resolvedLocale, 'system.runtime.title')">
    <header class="system-panel__header">
      <div>
        <p class="system-panel__eyebrow">{{ t(resolvedLocale, "system.runtime.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "system.runtime.title") }}</h2>
      </div>
      <p class="system-panel__summary">
        {{ t(resolvedLocale, "system.runtime.summary") }}
      </p>
    </header>

    <div class="system-status-grid">
      <article class="status-card">
        <p>{{ t(resolvedLocale, "system.runtime.totalWans") }}</p>
        <strong>{{ systemRuntimeSummary.totalWanCount }}</strong>
      </article>
      <article class="status-card">
        <p>{{ t(resolvedLocale, "system.runtime.runningWans") }}</p>
        <strong>{{ systemRuntimeSummary.runningWanCount }}</strong>
      </article>
      <article class="status-card">
        <p>{{ t(resolvedLocale, "system.runtime.pausedWans") }}</p>
        <strong>{{ systemRuntimeSummary.pausedWanCount }}</strong>
      </article>
      <article class="status-card status-card--accent">
        <p>{{ t(resolvedLocale, "system.runtime.stream") }}</p>
        <strong>{{ streamLabel }}</strong>
      </article>
    </div>

    <dl class="system-status-meta">
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.enabledWans") }}</dt>
        <dd>{{ systemRuntimeSummary.enabledWanCount }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.events") }}</dt>
        <dd>{{ systemRuntimeSummary.eventCount }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.discoveredInterfaces") }}</dt>
        <dd>{{ systemRuntimeSummary.discoveredInterfaceCount }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.connectionMode") }}</dt>
        <dd>{{ connectionModeLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.discoveryTool") }}</dt>
        <dd>{{ toolLabel(systemTooling.interface_discovery ?? global.tooling.interface_discovery) }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.httpTool") }}</dt>
        <dd>{{ toolLabel(systemTooling.http ?? global.tooling.http) }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.redialTool") }}</dt>
        <dd>{{ toolLabel(systemTooling.redial ?? global.tooling.redial) }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.version") }}</dt>
        <dd>{{ runtimeMetadata?.version ?? t(resolvedLocale, "system.runtime.versionUnknown") }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.configPath") }}</dt>
        <dd>{{ runtimeMetadata?.config_path ?? t(resolvedLocale, "system.runtime.configPathUnknown") }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.error") }}</dt>
        <dd>{{ error ?? t(resolvedLocale, "system.runtime.errorNone") }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
const appStore = useAppStore();
const localeStore = useLocaleStore();
const { error, global, loading, runtimeMetadata, systemConnectionMode, systemRuntimeSummary, systemTooling } =
  storeToRefs(appStore);
const { resolvedLocale } = storeToRefs(localeStore);

const connectionModeLabel = computed(() =>
  t(resolvedLocale.value, `settings.global.connectionMode.${systemConnectionMode.value}` as MessageKey),
);

const streamLabel = computed(() => {
  if (loading.value) {
    return t(resolvedLocale.value, "status.syncing");
  }

  if (systemRuntimeSummary.value.streamStatus === "connected") {
    return t(resolvedLocale.value, "status.live");
  }

  if (systemRuntimeSummary.value.streamStatus === "connecting") {
    return t(resolvedLocale.value, "status.connecting");
  }

  if (systemRuntimeSummary.value.streamStatus === "error" || error.value) {
    return t(resolvedLocale.value, "status.streamError");
  }

  return t(resolvedLocale.value, "status.ready");
});

function toolLabel(tool: string): string {
  const key = `system.runtime.tool.${tool}` as MessageKey;
  return t(resolvedLocale.value, key);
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
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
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

.system-panel__summary {
  margin: 0;
  color: var(--muted);
}

.system-status-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.status-card {
  display: grid;
  gap: 8px;
  align-content: start;
  padding: 16px;
  border-radius: 22px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.16);
}

.status-card--accent {
  background: linear-gradient(180deg, var(--accent-soft), rgba(255, 255, 255, 0.12));
}

.status-card p,
.status-card strong {
  margin: 0;
}

.status-card p {
  color: var(--muted);
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.status-card strong {
  font-size: 1.35rem;
  letter-spacing: -0.04em;
}

.system-status-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}

.system-status-meta div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.system-status-meta dt {
  color: var(--muted);
  font-size: 0.85rem;
}

.system-status-meta dd {
  margin: 0;
  font-weight: 700;
  word-break: break-word;
}

@media (max-width: 720px) {
  .system-panel {
    gap: 14px;
    padding: 14px;
    border-radius: 22px;
  }

  .system-panel h2 {
    font-size: 1rem;
  }

  .system-panel__eyebrow {
    font-size: 0.62rem;
  }

  .system-panel__summary,
  .system-status-meta dt,
  .system-status-meta dd,
  .status-card p {
    font-size: 0.76rem;
  }

  .status-card {
    padding: 12px;
    border-radius: 18px;
  }

  .status-card strong {
    font-size: 1.05rem;
  }

  .system-status-grid,
  .system-status-meta {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 420px) {
  .system-status-grid,
  .system-status-meta {
    grid-template-columns: 1fr;
  }
}
</style>
