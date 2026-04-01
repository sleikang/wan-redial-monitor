<template>
  <section class="wan-settings-workspace" :aria-label="t(resolvedLocale, 'settings.workspace.aria')">
    <aside class="wan-settings-workspace__sidebar">
      <div class="wan-settings-workspace__sidebar-header">
        <p class="wan-settings-workspace__eyebrow">{{ t(resolvedLocale, "settings.workspace.eyebrow") }}</p>
        <h2>{{ t(resolvedLocale, "settings.workspace.sidebarTitle") }}</h2>
      </div>

      <div class="wan-settings-workspace__list" role="list">
        <button
          v-for="wan in wans"
          :key="wan.id"
          :data-settings-wan="wan.id"
          class="wan-settings-workspace__wan"
          :class="{ 'wan-settings-workspace__wan--active': selectedWanId === wan.id }"
          type="button"
          @click="selectWan(wan.id)"
        >
          <span class="wan-settings-workspace__wan-name">{{ wan.display_name }}</span>
          <span class="wan-settings-workspace__wan-meta">{{ wan.interface_name }}</span>
        </button>
      </div>
    </aside>

    <div class="wan-settings-workspace__main">
      <div
        class="wan-settings-workspace__tabs"
        role="tablist"
        :aria-label="t(resolvedLocale, 'settings.workspace.tabsAria')"
      >
        <button
          data-settings-tab="global"
          class="wan-settings-workspace__tab"
          :class="{ 'wan-settings-workspace__tab--active': selectedSettingsTab === 'global' }"
          role="tab"
          type="button"
          :aria-pressed="selectedSettingsTab === 'global'"
          @click="showGlobalSettings"
        >
          {{ t(resolvedLocale, "settings.workspace.globalTab") }}
        </button>
        <button
          data-settings-tab="wan"
          class="wan-settings-workspace__tab"
          :class="{ 'wan-settings-workspace__tab--active': selectedSettingsTab === 'wan' }"
          role="tab"
          type="button"
          :aria-pressed="selectedSettingsTab === 'wan'"
          :disabled="wans.length === 0"
          @click="showWanSettings"
        >
          {{ t(resolvedLocale, "settings.workspace.wanTab") }}
        </button>
      </div>

      <GlobalSettingsCard
        v-if="selectedSettingsTab === 'global'"
        :global="global"
        :error="error"
        :saving="savingGlobalConfig"
        @save="handleGlobalSave"
      />

      <WanEditorDrawer
        v-else
        inline
        :open="Boolean(activeWan)"
        :saving="Boolean(activeWan && savingWanId === activeWan.id)"
        :wan="activeWan"
        @close="showGlobalSettings"
        @save="handleWanSave"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { t } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig, WanConfig } from "../../types";
import GlobalSettingsCard from "./GlobalSettingsCard.vue";
import WanEditorDrawer from "../WanEditorDrawer.vue";

const appStore = useAppStore();
const { error, global, savingGlobalConfig, savingWanId, selectedSettingsTab, selectedWan, selectedWanId, wans } =
  storeToRefs(appStore);
const activeWan = selectedWan;
const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

function selectWan(wanId: string) {
  appStore.openWanEditor(wanId);
}

function showGlobalSettings() {
  appStore.openGlobalSettings();
}

function showWanSettings() {
  if (activeWan.value) {
    appStore.openWanEditor(activeWan.value.id);
    return;
  }

  const firstWan = wans.value[0];
  if (firstWan) {
    appStore.openWanEditor(firstWan.id);
  }
}

async function handleWanSave(nextWan: WanConfig) {
  if (!activeWan.value) {
    return;
  }

  await appStore.saveWanPatch(activeWan.value.id, nextWan);
}

async function handleGlobalSave(nextGlobal: GlobalConfig) {
  await appStore.saveWholeConfig({
    global: nextGlobal,
    wans: wans.value,
  });
}
</script>

<style scoped>
.wan-settings-workspace {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.wan-settings-workspace__sidebar,
.wan-settings-workspace__main {
  min-width: 0;
}

.wan-settings-workspace__sidebar {
  display: grid;
  gap: 16px;
  padding: 20px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
}

.wan-settings-workspace__sidebar-header {
  display: grid;
  gap: 8px;
}

.wan-settings-workspace__eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.wan-settings-workspace__sidebar h2 {
  margin: 0;
  font-size: 1.1rem;
}

.wan-settings-workspace__list {
  display: grid;
  gap: 10px;
}

.wan-settings-workspace__wan,
.wan-settings-workspace__tab {
  border: 1px solid transparent;
  border-radius: 18px;
  cursor: pointer;
}

.wan-settings-workspace__wan {
  display: grid;
  gap: 4px;
  padding: 14px;
  text-align: left;
  color: var(--text);
  background: rgba(255, 255, 255, 0.18);
}

.wan-settings-workspace__wan--active {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--surface-border));
  background: rgba(255, 255, 255, 0.28);
}

.wan-settings-workspace__wan-name {
  font-weight: 700;
}

.wan-settings-workspace__wan-meta {
  font-size: 0.82rem;
  color: var(--muted);
}

.wan-settings-workspace__main {
  display: grid;
  gap: 18px;
}

.wan-settings-workspace__tabs {
  display: inline-flex;
  gap: 10px;
  padding: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid var(--surface-border);
  backdrop-filter: blur(18px) saturate(160%);
}

.wan-settings-workspace__tab {
  padding: 10px 16px;
  font-weight: 700;
  color: var(--muted);
  background: transparent;
}

.wan-settings-workspace__tab--active {
  color: var(--text);
  background: rgba(255, 255, 255, 0.22);
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
}

.wan-settings-workspace__tab:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

@media (max-width: 900px) {
  .wan-settings-workspace {
    grid-template-columns: 1fr;
  }
}
</style>
