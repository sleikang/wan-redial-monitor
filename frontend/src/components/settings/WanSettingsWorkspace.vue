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
          :class="{
            'wan-settings-workspace__wan--active':
              selectedSettingsTab === 'wan' && selectedWanId === wan.id && !creatingWan,
          }"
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
          :class="{ 'wan-settings-workspace__tab--active': selectedSettingsTab === 'global' && !creatingWan }"
          role="tab"
          type="button"
          :aria-pressed="selectedSettingsTab === 'global' && !creatingWan"
          @click="showGlobalSettings"
        >
          {{ t(resolvedLocale, "settings.workspace.globalTab") }}
        </button>
        <div ref="wanTabMenuRef" class="wan-settings-workspace__tab-slot wan-settings-workspace__tab-slot--menu">
          <button
            data-settings-tab="wan"
            class="wan-settings-workspace__tab wan-settings-workspace__tab--dropdown"
            :class="{
              'wan-settings-workspace__tab--active': selectedSettingsTab === 'wan' && !creatingWan,
              'wan-settings-workspace__tab--open': wanMenuOpen,
            }"
            role="tab"
            type="button"
            :aria-pressed="selectedSettingsTab === 'wan' && !creatingWan"
            :aria-expanded="selectedSettingsTab === 'wan' && !creatingWan ? wanMenuOpen : undefined"
            :disabled="!wanTabEnabled"
            @click="handleWanTabClick"
          >
            <span>{{ t(resolvedLocale, "settings.workspace.wanTab") }}</span>
            <span v-if="wanSelectorOptions.length > 0" class="wan-settings-workspace__tab-chevron" aria-hidden="true"></span>
          </button>

          <div
            v-if="wanMenuOpen && wanSelectorOptions.length > 0"
            class="wan-settings-workspace__tab-menu"
            role="listbox"
            :aria-label="t(resolvedLocale, 'settings.workspace.wanTab')"
          >
            <button
              v-for="wan in wans"
              :key="wan.id"
              type="button"
              class="wan-settings-workspace__tab-menu-item"
              :class="{ 'wan-settings-workspace__tab-menu-item--active': selectedWanId === wan.id }"
              @click="selectWanFromMenu(wan.id)"
            >
              <span class="wan-settings-workspace__tab-menu-name">{{ wan.display_name }}</span>
              <span class="wan-settings-workspace__tab-menu-meta">{{ wan.interface_name }}</span>
            </button>
          </div>
        </div>
        <button
          data-settings-tab="create"
          class="wan-settings-workspace__tab"
          :class="{ 'wan-settings-workspace__tab--active': Boolean(creatingWan) }"
          type="button"
          :disabled="availableNewInterfaces.length === 0"
          @click="openCreateWan"
        >
          {{ t(resolvedLocale, "settings.workspace.addWan") }}
        </button>
      </div>

      <GlobalSettingsCard
        v-if="selectedSettingsTab === 'global' && !creatingWan"
        :global="global"
        :error="error"
        :saving="savingGlobalConfig"
        @save="handleGlobalSave"
      />

      <WanEditorDrawer
        v-else
        inline
        :open="Boolean(activeWan)"
        :saving="Boolean(activeWan && !creatingWan && savingWanId === activeWan.id)"
        :allow-remove="Boolean(activeWan && !creatingWan)"
        :wan="activeWan"
        :available-interfaces="availableInterfaces"
        :connection-mode="global.system_connection.mode"
        @close="showGlobalSettings"
        @remove="handleWanRemove"
        @save="handleWanSave"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { t } from "../../i18n";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig, WanConfig, WanConfigPayload } from "../../types";
import WanEditorDrawer from "../WanEditorDrawer.vue";
import GlobalSettingsCard from "./GlobalSettingsCard.vue";

const appStore = useAppStore();
const {
  error,
  global,
  savingGlobalConfig,
  savingWanId,
  selectedSettingsTab,
  selectedWan,
  selectedWanId,
  wans,
  discoveredInterfaceItems,
} = storeToRefs(appStore);
const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const creatingWan = ref<WanConfig | null>(null);
const wanMenuOpen = ref(false);
const wanTabMenuRef = ref<HTMLElement | null>(null);
const activeWan = computed(() => creatingWan.value ?? selectedWan.value);
const availableInterfaces = computed(() => discoveredInterfaceItems.value);
const availableNewInterfaces = computed(() =>
  discoveredInterfaceItems.value.filter(
    (item) => !wans.value.some((wan) => wan.interface_name === item.interface_name),
  ),
);
const wanSelectorOptions = computed(() =>
  wans.value.map((wan) => ({
    value: wan.id,
    label: wan.display_name,
  })),
);
const wanTabEnabled = computed(() => wans.value.length > 0 || Boolean(creatingWan.value));

function generateWanDraftId(): string {
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `wan-${timestamp}-${randomSuffix}`;
}

function createDraftWan(interfaceName: string): WanConfig {
  const connectionMode = global.value.system_connection.mode;
  return {
    id: generateWanDraftId(),
    enabled: false,
    display_name: interfaceName,
    interface_name: interfaceName,
    device_name:
      availableInterfaces.value.find((item) => item.interface_name === interfaceName)?.physical_device_name ??
      availableInterfaces.value.find((item) => item.interface_name === interfaceName)?.device_name ??
      null,
    check_mode: "all",
    check_interval_seconds: 10,
    failure_threshold: 3,
    cooldown_seconds: 60,
    checks: [
      {
        type: "ping",
        enabled: true,
        targets: ["223.5.5.5"],
        timeout_seconds: 3,
      },
    ],
    recovery: {
      type: connectionMode === "ssh" ? "redial" : "restart_interface",
      delay_seconds: 3,
    },
    running: false,
    interface_present: true,
  };
}

function selectWan(wanId: string) {
  wanMenuOpen.value = false;
  creatingWan.value = null;
  appStore.openWanEditor(wanId);
}

function showGlobalSettings() {
  wanMenuOpen.value = false;
  creatingWan.value = null;
  appStore.openGlobalSettings();
}

function showWanSettings() {
  wanMenuOpen.value = false;
  creatingWan.value = null;

  if (activeWan.value) {
    appStore.openWanEditor(activeWan.value.id);
    return;
  }

  const firstWan = wans.value[0];
  if (firstWan) {
    appStore.openWanEditor(firstWan.id);
  }
}

function openCreateWan() {
  const firstAvailableInterface = availableNewInterfaces.value[0];
  if (!firstAvailableInterface) {
    return;
  }

  wanMenuOpen.value = false;
  creatingWan.value = createDraftWan(firstAvailableInterface.interface_name);
  appStore.selectedSettingsTab = "wan";
}

function handleWanTabClick() {
  if (!wanTabEnabled.value) {
    return;
  }

  if (selectedSettingsTab.value !== "wan" || creatingWan.value) {
    showWanSettings();
    return;
  }

  if (wanSelectorOptions.value.length === 0) {
    return;
  }

  wanMenuOpen.value = !wanMenuOpen.value;
}

function selectWanFromMenu(wanId: string) {
  selectWan(wanId);
}

async function handleWanSave(nextWan: WanConfig) {
  if (creatingWan.value) {
    await appStore.saveWholeConfig({
      global: global.value,
      wans: [...wans.value, nextWan as WanConfigPayload],
    });
    creatingWan.value = null;
    appStore.openWanEditor(nextWan.id);
    return;
  }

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

async function handleWanRemove(wanToRemove: WanConfig) {
  await appStore.saveWholeConfig({
    global: global.value,
    wans: wans.value.filter((wan) => wan.id !== wanToRemove.id),
  });

  creatingWan.value = null;
  const remaining = wans.value.filter((wan) => wan.id !== wanToRemove.id);
  const nextWan = remaining[0];
  if (nextWan) {
    appStore.openWanEditor(nextWan.id);
    return;
  }

  appStore.openGlobalSettings();
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target;
  if (!wanMenuOpen.value || !(target instanceof Node)) {
    return;
  }

  if (wanTabMenuRef.value?.contains(target)) {
    return;
  }

  wanMenuOpen.value = false;
}

watch([selectedSettingsTab, selectedWanId], () => {
  if (selectedSettingsTab.value !== "wan") {
    wanMenuOpen.value = false;
  }
});

onMounted(() => {
  document.addEventListener("pointerdown", handleDocumentPointerDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
});
</script>

<style scoped>
.wan-settings-workspace {
  display: grid;
  grid-template-columns: minmax(220px, 320px) minmax(0, 1fr);
  gap: 20px;
  align-items: stretch;
  min-height: 100%;
}

.wan-settings-workspace__sidebar,
.wan-settings-workspace__main {
  min-width: 0;
  min-height: 0;
}

.wan-settings-workspace__sidebar {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 16px;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  padding: 20px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  box-shadow: none;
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
  align-content: start;
  grid-auto-rows: max-content;
  min-height: 0;
  overflow: auto;
  padding: 10px;
  padding-right: 4px;
  border: 1px solid color-mix(in srgb, var(--panel-item-border) 72%, transparent);
  border-radius: 22px;
  background: color-mix(in srgb, var(--panel-inner-bg) 78%, transparent);
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

.wan-settings-workspace__wan,
.wan-settings-workspace__tab {
  border-radius: 18px;
  cursor: pointer;
}

.wan-settings-workspace__wan {
  display: grid;
  gap: 4px;
  padding: 14px;
  text-align: left;
  color: var(--text);
  border: 1px solid var(--panel-item-border);
  background: var(--panel-inner-bg);
  box-shadow: var(--panel-item-shadow);
  backdrop-filter: blur(22px) saturate(170%);
  transition:
    border-color 180ms ease,
    background-color 180ms ease,
    box-shadow 180ms ease;
}

.wan-settings-workspace__wan--active {
  border-color: var(--panel-selected-border);
  background: var(--panel-selected-bg);
  box-shadow: var(--panel-selected-shadow);
}

.wan-settings-workspace__wan:hover {
  border-color: var(--panel-hover-border);
  background: var(--panel-hover-bg);
  box-shadow: var(--panel-hover-shadow);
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
  grid-template-rows: auto minmax(0, 1fr);
  gap: 18px;
  height: 100%;
  min-height: 0;
}

.wan-settings-workspace__tabs {
  position: relative;
  z-index: 4;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 8px;
  border-radius: 24px;
  background: var(--panel-outer-bg);
  border: 1px solid var(--surface-border);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: none;
}

.wan-settings-workspace__tab-slot {
  min-width: 0;
}

.wan-settings-workspace__tab-slot--menu {
  position: relative;
}

.wan-settings-workspace__tab {
  width: 100%;
  padding: 10px 16px;
  font-weight: 700;
  color: var(--muted);
  border: 1px solid color-mix(in srgb, var(--panel-item-border) 66%, transparent);
  background: transparent;
  box-shadow: var(--panel-item-shadow);
  transition:
    border-color 180ms ease,
    background-color 180ms ease,
    box-shadow 180ms ease,
    color 180ms ease;
}

.wan-settings-workspace__tab--active {
  color: var(--text);
  background: var(--panel-selected-bg);
  border-color: var(--panel-selected-border);
  box-shadow: var(--panel-selected-shadow);
}

.wan-settings-workspace__tab:hover:not(:disabled):not(.wan-settings-workspace__tab--active) {
  color: var(--text);
  border-color: var(--panel-hover-border);
  background: var(--panel-hover-bg);
  box-shadow: var(--panel-hover-shadow);
}

.wan-settings-workspace__tab:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.wan-settings-workspace__tab--dropdown {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.wan-settings-workspace__tab-chevron {
  width: 8px;
  height: 8px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
  transition: transform 180ms ease;
}

.wan-settings-workspace__tab--open .wan-settings-workspace__tab-chevron {
  transform: translateY(1px) rotate(-135deg);
}

.wan-settings-workspace__tab-menu {
  position: absolute;
  top: calc(100% + 10px);
  left: 0;
  right: 0;
  z-index: 24;
  display: grid;
  gap: 6px;
  padding: 8px;
  border-radius: 18px;
  border: 1px solid var(--panel-item-border);
  background: var(--panel-inner-bg);
  backdrop-filter: blur(20px) saturate(165%);
  box-shadow: var(--panel-item-shadow);
}

.wan-settings-workspace__tab-menu-item {
  display: grid;
  gap: 3px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--panel-item-border);
  border-radius: 14px;
  background: transparent;
  color: var(--text);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--panel-item-shadow);
  transition:
    border-color 180ms ease,
    background-color 180ms ease,
    box-shadow 180ms ease;
}

.wan-settings-workspace__tab-menu-item--active {
  border-color: var(--panel-selected-border);
  background: var(--panel-selected-bg);
  box-shadow: var(--panel-selected-shadow);
}

.wan-settings-workspace__tab-menu-item:hover:not(.wan-settings-workspace__tab-menu-item--active) {
  border-color: var(--panel-hover-border);
  background: var(--panel-hover-bg);
  box-shadow: var(--panel-hover-shadow);
}

.wan-settings-workspace__tab-menu-name {
  font-weight: 700;
}

.wan-settings-workspace__tab-menu-meta {
  font-size: 0.78rem;
  color: var(--muted);
}

.wan-settings-workspace__list::-webkit-scrollbar {
  width: 10px;
}

.wan-settings-workspace__list::-webkit-scrollbar-track {
  background: transparent;
}

.wan-settings-workspace__list::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

@media (max-width: 900px) {
  .wan-settings-workspace {
    grid-template-columns: 1fr;
  }

  .wan-settings-workspace__sidebar {
    display: none;
  }
}
</style>
