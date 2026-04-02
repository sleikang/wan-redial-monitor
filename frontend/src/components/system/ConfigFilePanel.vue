<template>
  <section class="system-panel" :aria-label="t(resolvedLocale, 'system.config.title')">
    <header class="system-panel__header">
      <div>
        <p class="system-panel__eyebrow">{{ t(resolvedLocale, "system.config.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "system.config.title") }}</h2>
      </div>
      <p class="system-panel__summary">
        {{ t(resolvedLocale, "system.config.summary") }}
      </p>
    </header>

    <dl class="config-list">
      <div>
        <dt>{{ t(resolvedLocale, "system.config.source") }}</dt>
        <dd>{{ t(resolvedLocale, "system.config.sourceValue") }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.path") }}</dt>
        <dd>{{ configFileMetadata?.path ?? t(resolvedLocale, "system.config.metadataUnavailable") }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.modifiedAt") }}</dt>
        <dd>{{ modifiedAtLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.sizeBytes") }}</dt>
        <dd>{{ sizeLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.sha256") }}</dt>
        <dd>{{ checksumLabel }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.eventBuffer") }}</dt>
        <dd>{{ global.event_buffer_size }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.commandTimeout") }}</dt>
        <dd>{{ global.command_timeout_seconds }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.defaultCooldown") }}</dt>
        <dd>{{ global.default_cooldown_seconds }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.wanCount") }}</dt>
        <dd>{{ wans.length }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.checkCount") }}</dt>
        <dd>{{ checkCount }}</dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.customCommands") }}</dt>
        <dd>{{ customCommandRecoveryCount }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../../i18n";
import { formatLocalTimestamp } from "../../lib/dateTime";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";

const appStore = useAppStore();
const localeStore = useLocaleStore();
const { configFileMetadata, global, wans } = storeToRefs(appStore);
const { resolvedLocale } = storeToRefs(localeStore);

const checkCount = computed(() => wans.value.reduce((total, wan) => total + wan.checks.length, 0));
const customCommandRecoveryCount = computed(
  () => wans.value.filter((wan) => wan.recovery.type === "custom_command").length,
);
const modifiedAtLabel = computed(() =>
  formatLocalTimestamp(configFileMetadata.value?.modified_at)
  ?? configFileMetadata.value?.modified_at
  ?? t(resolvedLocale.value, "system.config.metadataUnavailable"),
);
const sizeLabel = computed(() =>
  configFileMetadata.value?.size_bytes !== null && configFileMetadata.value?.size_bytes !== undefined
    ? String(configFileMetadata.value.size_bytes)
    : t(resolvedLocale.value, "system.config.metadataUnavailable"),
);
const checksumLabel = computed(() => configFileMetadata.value?.sha256 ?? t(resolvedLocale.value, "system.config.metadataUnavailable"));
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

.config-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 18px;
  margin: 0;
}

.config-list div {
  display: grid;
  gap: 4px;
  align-content: start;
}

.config-list dt {
  color: var(--muted);
  font-size: 0.85rem;
}

.config-list dd {
  margin: 0;
  font-weight: 700;
  word-break: break-word;
}

@media (max-width: 720px) {
  .config-list {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 560px) {
  .config-list {
    grid-template-columns: 1fr;
  }
}
</style>
