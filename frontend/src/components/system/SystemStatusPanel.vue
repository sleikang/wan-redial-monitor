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
        <dd class="system-status-meta__value-scroll"><span>{{ systemRuntimeSummary.enabledWanCount }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.events") }}</dt>
        <dd class="system-status-meta__value-scroll"><span>{{ systemRuntimeSummary.eventCount }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.discoveredInterfaces") }}</dt>
        <dd class="system-status-meta__value-scroll"><span>{{ systemRuntimeSummary.discoveredInterfaceCount }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.connectionMode") }}</dt>
        <dd class="system-status-meta__value-scroll"><span>{{ connectionModeLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.discoveryTool") }}</dt>
        <dd class="system-status-meta__value-scroll">
          <span>{{ toolLabel(systemTooling.interface_discovery ?? global.tooling.interface_discovery) }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.httpTool") }}</dt>
        <dd class="system-status-meta__value-scroll">
          <span>{{ toolLabel(systemTooling.http ?? global.tooling.http) }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.redialTool") }}</dt>
        <dd class="system-status-meta__value-scroll">
          <span>{{ toolLabel(systemTooling.redial ?? global.tooling.redial) }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.version") }}</dt>
        <dd class="system-status-meta__value-scroll">
          <span>{{ runtimeMetadata?.version ?? t(resolvedLocale, "system.runtime.versionUnknown") }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.configPath") }}</dt>
        <dd class="system-status-meta__value-scroll">
          <span>{{ runtimeMetadata?.config_path ?? t(resolvedLocale, "system.runtime.configPathUnknown") }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.runtime.error") }}</dt>
        <dd class="system-status-meta__value-scroll"><span>{{ error ?? t(resolvedLocale, "system.runtime.errorNone") }}</span></dd>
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
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  box-shadow: none;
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
  background: var(--panel-inner-bg);
  box-shadow: none;
}

.status-card--accent {
  background: color-mix(in srgb, var(--panel-inner-bg) 88%, var(--accent-soft));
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
}

.system-status-meta__value-scroll {
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
  mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
}

.system-status-meta__value-scroll::-webkit-scrollbar {
  display: none;
}

.system-status-meta__value-scroll > span {
  display: inline-block;
  min-width: 100%;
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

</style>
