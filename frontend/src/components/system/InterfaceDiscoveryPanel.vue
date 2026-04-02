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

    <div v-if="discoveredInterfaces.length" class="interface-grid">
      <article v-for="item in discoveredInterfaces" :key="item.interfaceName" class="interface-card">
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
            <dd>{{ item.wanNames.join(", ") }}</dd>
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
        <dt>{{ t(resolvedLocale, "system.interfaces.discoverySource") }}</dt>
        <dd>{{ interfaceDiscoverySourceLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.interfaces.discoveryErrors") }}</dt>
        <dd>{{ interfaceDiscoveryErrorLabel }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { discoveredInterfaces, interfaceDiscoveryErrors, interfaceDiscoverySource } = storeToRefs(appStore);
const { resolvedLocale } = storeToRefs(localeStore);

const interfaceDiscoverySourceLabel = computed(() => {
  const key = `system.interfaces.source.${interfaceDiscoverySource.value}` as const;
  return t(resolvedLocale.value, key);
});

const interfaceDiscoveryErrorLabel = computed(() =>
  interfaceDiscoveryErrors.value.length > 0
    ? interfaceDiscoveryErrors.value.join(" | ")
    : t(resolvedLocale.value, "system.interfaces.discoveryErrorsNone"),
);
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

.system-panel__eyebrow,
.interface-card__eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.system-panel h2,
.interface-card h3 {
  margin: 0;
}

.system-panel__summary,
.system-panel__empty {
  margin: 0;
  color: var(--muted);
}

.system-panel__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  margin: 0;
}

.system-panel__meta div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.system-panel__meta dt {
  color: var(--muted);
  font-size: 0.8rem;
}

.system-panel__meta dd {
  margin: 0;
  font-weight: 700;
  word-break: break-word;
}

.interface-grid {
  display: grid;
  gap: 12px;
}

.interface-card {
  display: grid;
  gap: 14px;
  align-content: start;
  padding: 18px;
  border-radius: 22px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.14);
}

.interface-card__header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: start;
}

.interface-card__pill {
  min-width: 36px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  text-align: center;
  font-weight: 700;
}

.interface-card__details {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
}

.interface-card__details div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.interface-card__details dt {
  color: var(--muted);
  font-size: 0.85rem;
}

.interface-card__details dd {
  margin: 0;
  font-weight: 700;
  word-break: break-word;
}

@media (max-width: 720px) {
  .interface-card__details,
  .system-panel__meta {
    grid-template-columns: 1fr;
  }
}
</style>
