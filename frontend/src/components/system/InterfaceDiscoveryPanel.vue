<template>
  <section class="system-panel" :aria-label="t(resolvedLocale, 'system.interfaces.title')">
    <header class="system-panel__header">
      <div>
        <p class="system-panel__eyebrow">{{ t(resolvedLocale, "system.interfaces.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "system.interfaces.title") }}</h2>
      </div>
      <p class="system-panel__summary">
        {{ t(resolvedLocale, "system.interfaces.summary", { count: discoveredInterfaces.length }) }}
      </p>
    </header>

    <section class="system-panel__managed">
      <div class="system-panel__managed-copy">
        <p class="system-panel__meta-label">{{ t(resolvedLocale, "system.interfaces.managedWan") }}</p>
        <strong>
          {{
            managedWanDiscovery?.detected
              ? managedWanDiscovery.configured_display_name ?? managedWanDiscovery.interface_name ?? "wan"
              : t(resolvedLocale, "system.interfaces.managedWanMissing")
          }}
        </strong>
        <span class="system-panel__managed-hint">
          {{
            t(resolvedLocale, "system.interfaces.managedWanSource", {
              source: managedWanSourceLabel,
            })
          }}
        </span>
      </div>
      <div class="system-panel__managed-stats">
        <span class="system-panel__managed-pill">{{ managedWanDiscovery?.device_name ?? "-" }}</span>
        <span class="system-panel__managed-pill">{{ managedWanDiscovery?.current_ip ?? "-" }}</span>
      </div>
    </section>

    <dl class="system-panel__capabilities">
      <div v-for="item in capabilityItems" :key="item.key">
        <dt>{{ item.label }}</dt>
        <dd :class="{ 'system-panel__capability--ok': item.available, 'system-panel__capability--error': !item.available }">
          {{ item.available ? t(resolvedLocale, "system.interfaces.capabilityAvailable") : t(resolvedLocale, "system.interfaces.capabilityMissing") }}
        </dd>
      </div>
    </dl>

    <div v-if="pagedInterfaces.length" class="interface-pager">
      <button
        type="button"
        class="interface-pager__button"
        :disabled="currentPage === 0"
        :aria-label="t(resolvedLocale, 'system.interfaces.previousPage')"
        @click="currentPage -= 1"
      >
        <span class="interface-pager__arrow interface-pager__arrow--prev" aria-hidden="true"></span>
      </button>
      <span class="interface-pager__label">
        {{ t(resolvedLocale, "system.interfaces.page", { page: currentPage + 1, total: totalPages }) }}
      </span>
      <button
        type="button"
        class="interface-pager__button"
        :disabled="currentPage >= totalPages - 1"
        :aria-label="t(resolvedLocale, 'system.interfaces.nextPage')"
        @click="currentPage += 1"
      >
        <span class="interface-pager__arrow interface-pager__arrow--next" aria-hidden="true"></span>
      </button>
    </div>

    <div v-if="pagedInterfaces.length" class="interface-grid">
      <article v-for="item in pagedInterfaces" :key="item.interfaceName" class="interface-card">
        <header class="interface-card__header">
          <div>
            <p class="interface-card__eyebrow">{{ t(resolvedLocale, "form.interfaceName") }}</p>
            <h3>{{ item.interfaceName }}</h3>
          </div>
          <span class="interface-card__pill">{{ item.wanCount }}</span>
        </header>

        <dl class="interface-card__details">
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.wans") }}</dt>
            <dd>{{ item.wanNames.join(", ") || "-" }}</dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.currentIp") }}</dt>
            <dd>{{ item.currentIp ?? t(resolvedLocale, "system.interfaces.unavailable") }}</dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.running") }}</dt>
            <dd>{{ item.runningWanCount }}</dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.enabled") }}</dt>
            <dd>{{ item.enabledWanCount }}</dd>
          </div>
        </dl>
      </article>
    </div>

    <p v-else class="system-panel__empty">
      {{ t(resolvedLocale, "system.interfaces.empty") }}
    </p>

    <dl class="system-panel__meta">
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.connectionMode") }}</dt>
        <dd>{{ connectionModeLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoveryTool") }}</dt>
        <dd>{{ toolLabel(systemTooling.interface_discovery ?? global.tooling.interface_discovery) }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoverySource") }}</dt>
        <dd>{{ interfaceDiscoverySourceLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoveryErrors") }}</dt>
        <dd>{{ interfaceDiscoveryErrorLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.managedWanDiagnostics") }}</dt>
        <dd>{{ managedWanErrorLabel }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";

import { t } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";

const PAGE_SIZE = 4;

const appStore = useAppStore();
const localeStore = useLocaleStore();
const {
  discoveredInterfaces,
  interfaceCommandCapabilities,
  interfaceDiscoveryErrors,
  interfaceDiscoverySource,
  managedWanDiscovery,
  global,
  systemConnectionMode,
  systemTooling,
} = storeToRefs(appStore);
const { resolvedLocale } = storeToRefs(localeStore);

const currentPage = ref(0);

const totalPages = computed(() => Math.max(Math.ceil(discoveredInterfaces.value.length / PAGE_SIZE), 1));
const pagedInterfaces = computed(() =>
  discoveredInterfaces.value.slice(currentPage.value * PAGE_SIZE, (currentPage.value + 1) * PAGE_SIZE),
);

const interfaceDiscoverySourceLabel = computed(() => {
  const key = `system.interfaces.source.${interfaceDiscoverySource.value}` as MessageKey;
  return t(resolvedLocale.value, key);
});

const managedWanSourceLabel = computed(() => {
  const source = managedWanDiscovery.value?.source ?? "none";
  const key = `system.interfaces.source.${source}` as MessageKey;
  return t(resolvedLocale.value, key);
});

const connectionModeLabel = computed(() =>
  t(resolvedLocale.value, `settings.global.connectionMode.${systemConnectionMode.value}` as MessageKey),
);

const interfaceDiscoveryErrorLabel = computed(() =>
  interfaceDiscoveryErrors.value.length > 0
    ? interfaceDiscoveryErrors.value.join(" | ")
    : t(resolvedLocale.value, "system.interfaces.discoveryErrorsNone"),
);

const managedWanErrorLabel = computed(() =>
  managedWanDiscovery.value?.errors && managedWanDiscovery.value.errors.length > 0
    ? managedWanDiscovery.value.errors.join(" | ")
    : t(resolvedLocale.value, "system.interfaces.discoveryErrorsNone"),
);

const capabilityItems = computed(() => [
  { key: "ubus", label: "ubus", available: Boolean(interfaceCommandCapabilities.value.ubus) },
  { key: "ifstatus", label: "ifstatus", available: Boolean(interfaceCommandCapabilities.value.ifstatus) },
  { key: "ip", label: "ip", available: Boolean(interfaceCommandCapabilities.value.ip) },
  { key: "ping", label: "ping", available: Boolean(interfaceCommandCapabilities.value.ping) },
]);

function toolLabel(tool: string): string {
  const key = `system.runtime.tool.${tool}` as MessageKey;
  return t(resolvedLocale.value, key);
}

watch(
  () => discoveredInterfaces.value.length,
  () => {
    currentPage.value = Math.min(currentPage.value, totalPages.value - 1);
  },
);
</script>

<style scoped>
.system-panel {
  display: grid;
  gap: 14px;
  align-content: start;
  padding: 18px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
}

.system-panel__header {
  display: grid;
  gap: 8px;
}

.system-panel__eyebrow,
.interface-card__eyebrow {
  margin: 0;
  font-size: 0.66rem;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--accent);
}

.system-panel h2,
.interface-card h3 {
  margin: 0;
}

.system-panel h2 {
  font-size: 1.08rem;
}

.interface-card h3 {
  font-size: 0.98rem;
}

.system-panel__summary,
.system-panel__empty {
  margin: 0;
  color: var(--muted);
  font-size: 0.84rem;
}

.system-panel__managed {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 18px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.12);
}

.system-panel__managed-copy,
.system-panel__managed-stats {
  display: grid;
  gap: 6px;
  align-content: start;
}

.system-panel__managed-copy strong {
  font-size: 0.92rem;
}

.system-panel__meta-label,
.system-panel__managed-hint {
  margin: 0;
  color: var(--muted);
  font-size: 0.78rem;
}

.system-panel__managed-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.16);
  font-size: 0.78rem;
  font-weight: 700;
}

.system-panel__capabilities {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
}

.system-panel__capabilities div,
.system-panel__meta div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.system-panel__capabilities dt,
.system-panel__meta dt {
  color: var(--muted);
  font-size: 0.76rem;
}

.system-panel__capabilities dd,
.system-panel__meta dd {
  margin: 0;
  font-weight: 700;
  font-size: 0.82rem;
  word-break: break-word;
}

.system-panel__capability--ok {
  color: var(--success);
}

.system-panel__capability--error {
  color: #cf5b78;
}

.interface-pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.interface-pager__button {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid color-mix(in srgb, var(--surface-border) 88%, rgba(255, 255, 255, 0.18));
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.26), rgba(255, 255, 255, 0.12)),
    color-mix(in srgb, var(--surface) 90%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 12px 28px rgba(16, 33, 63, 0.08);
  color: var(--text);
  cursor: pointer;
  backdrop-filter: blur(18px) saturate(160%);
}

.interface-pager__button:disabled {
  opacity: 0.45;
  cursor: default;
}

.interface-pager__arrow {
  width: 8px;
  height: 8px;
  border-top: 2px solid currentColor;
  border-right: 2px solid currentColor;
  opacity: 0.84;
}

.interface-pager__arrow--prev {
  transform: translateX(1px) rotate(-135deg);
}

.interface-pager__arrow--next {
  transform: translateX(-1px) rotate(45deg);
}

.interface-pager__label {
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 700;
}

.interface-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.interface-card {
  display: grid;
  gap: 10px;
  align-content: start;
  min-height: 132px;
  padding: 12px;
  border-radius: 18px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.14);
}

.interface-card__header {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: start;
}

.interface-card__pill {
  min-width: 28px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  text-align: center;
  font-size: 0.78rem;
  font-weight: 700;
}

.interface-card__details {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 10px;
  margin: 0;
}

.interface-card__details div {
  display: grid;
  gap: 3px;
  align-content: start;
}

.interface-card__details dt {
  color: var(--muted);
  font-size: 0.72rem;
}

.interface-card__details dd {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 700;
  word-break: break-word;
}

.system-panel__meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 14px;
  margin: 0;
}

@media (max-width: 900px) {
  .system-panel__capabilities,
  .interface-grid,
  .system-panel__meta {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 720px) {
  .system-panel__managed,
  .interface-pager {
    display: grid;
    grid-template-columns: 1fr;
    justify-content: stretch;
  }

  .system-panel__capabilities,
  .interface-grid,
  .interface-card__details,
  .system-panel__meta {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 560px) {
  .system-panel__capabilities,
  .interface-grid,
  .interface-card__details,
  .system-panel__meta {
    grid-template-columns: 1fr;
  }
}
</style>
