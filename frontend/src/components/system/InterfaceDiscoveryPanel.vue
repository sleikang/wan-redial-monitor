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
            <dd class="system-panel__value-scroll"><span>{{ item.wanNames.join(", ") || "-" }}</span></dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.realInterfaceName") }}</dt>
            <dd class="system-panel__value-scroll"><span>{{ item.physicalDeviceName ?? item.deviceName ?? "-" }}</span></dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.currentIp") }}</dt>
            <dd class="system-panel__value-scroll">
              <span>{{ item.currentIp ?? t(resolvedLocale, "system.interfaces.unavailable") }}</span>
            </dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.running") }}</dt>
            <dd class="system-panel__value-scroll"><span>{{ item.runningWanCount }}</span></dd>
          </div>
          <div>
            <dt>{{ t(resolvedLocale, "system.interfaces.enabled") }}</dt>
            <dd class="system-panel__value-scroll"><span>{{ item.enabledWanCount }}</span></dd>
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
        <dd class="system-panel__value-scroll"><span>{{ connectionModeLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoveryTool") }}</dt>
        <dd class="system-panel__value-scroll">
          <span>{{ toolLabel(systemTooling.interface_discovery ?? global.tooling.interface_discovery) }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoverySource") }}</dt>
        <dd class="system-panel__value-scroll"><span>{{ interfaceDiscoverySourceLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoveryErrors") }}</dt>
        <dd class="system-panel__value-scroll"><span>{{ interfaceDiscoveryErrorLabel }}</span></dd>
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

const connectionModeLabel = computed(() =>
  t(resolvedLocale.value, `settings.global.connectionMode.${systemConnectionMode.value}` as MessageKey),
);

const interfaceDiscoveryErrorLabel = computed(() =>
  interfaceDiscoveryErrors.value.length > 0
    ? interfaceDiscoveryErrors.value.join(" | ")
    : t(resolvedLocale.value, "system.interfaces.discoveryErrorsNone"),
);

const capabilityItems = computed(() => [
  { key: "ubus", label: "ubus", available: Boolean(interfaceCommandCapabilities.value.ubus) },
  { key: "ip", label: "ip", available: Boolean(interfaceCommandCapabilities.value.ip) },
  { key: "ping", label: "ping", available: Boolean(interfaceCommandCapabilities.value.ping) },
  { key: "curl", label: "curl", available: Boolean(interfaceCommandCapabilities.value.curl) },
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
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  box-shadow: none;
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
    color-mix(in srgb, var(--panel-control-bg) 90%, transparent);
  box-shadow: none;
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
  background: var(--panel-inner-bg);
  box-shadow: none;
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
  background: var(--panel-control-bg);
  box-shadow: none;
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
}

.system-panel__value-scroll {
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
  mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
}

.system-panel__value-scroll::-webkit-scrollbar {
  display: none;
}

.system-panel__value-scroll > span {
  display: inline-block;
  min-width: 100%;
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
  .system-panel {
    gap: 12px;
    padding: 14px;
    border-radius: 22px;
  }

  .system-panel h2 {
    font-size: 1rem;
  }

  .system-panel__summary,
  .system-panel__empty,
  .system-panel__capabilities dt,
  .system-panel__capabilities dd,
  .system-panel__meta dt,
  .system-panel__meta dd,
  .interface-card__details dd {
    font-size: 0.76rem;
  }

  .interface-card__details dt,
  .interface-card__eyebrow,
  .system-panel__eyebrow {
    font-size: 0.62rem;
  }

  .interface-pager {
    justify-content: flex-end;
  }

  .system-panel__capabilities {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .interface-grid,
  .interface-card__details,
  .system-panel__meta {
    grid-template-columns: 1fr 1fr;
  }
}

</style>
