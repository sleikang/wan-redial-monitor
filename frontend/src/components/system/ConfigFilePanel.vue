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
        <dd class="config-list__value-scroll"><span>{{ t(resolvedLocale, "system.config.sourceValue") }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.path") }}</dt>
        <dd class="config-list__value-scroll">
          <span>{{ configFileMetadata?.path ?? t(resolvedLocale, "system.config.metadataUnavailable") }}</span>
        </dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.modifiedAt") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ modifiedAtLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.sizeBytes") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ sizeLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.sha256") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ checksumLabel }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.eventBuffer") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ global.event_buffer_size }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.commandTimeout") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ global.command_timeout_seconds }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.defaultCooldown") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ global.default_cooldown_seconds }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.wanCount") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ wans.length }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.checkCount") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ checkCount }}</span></dd>
      </div>
      <div>
        <dt>{{ t(resolvedLocale, "system.config.customCommands") }}</dt>
        <dd class="config-list__value-scroll"><span>{{ customCommandRecoveryCount }}</span></dd>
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
}

.config-list__value-scroll {
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
  mask-image: linear-gradient(to right, transparent, black 18px, black calc(100% - 18px), transparent);
}

.config-list__value-scroll::-webkit-scrollbar {
  display: none;
}

.config-list__value-scroll > span {
  display: inline-block;
  min-width: 100%;
}

@media (max-width: 720px) {
  .system-panel {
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
  .config-list dt,
  .config-list dd {
    font-size: 0.76rem;
  }

  .config-list {
    grid-template-columns: 1fr 1fr;
  }

}

</style>
