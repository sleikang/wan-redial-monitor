<template>
  <Teleport to="body">
    <transition name="drawer-fade">
      <div v-if="open && draft" class="drawer-backdrop" @click.self="emit('close')">
        <aside class="drawer-panel" :aria-label="t(resolvedLocale, 'drawer.aria')">
          <header class="drawer-panel__header">
            <div>
              <p class="drawer-panel__eyebrow">{{ t(resolvedLocale, "drawer.eyebrow") }}</p>
              <h2>{{ draft.display_name }}</h2>
            </div>
            <button class="drawer-panel__close" type="button" @click="emit('close')">
              {{ t(resolvedLocale, "drawer.close") }}
            </button>
          </header>

          <form class="drawer-panel__body" @submit.prevent="submit">
            <BaseField :label="t(resolvedLocale, 'form.displayName')" required>
              <input v-model="draft.display_name" name="display_name" class="field-control" type="text" />
            </BaseField>

            <div class="drawer-panel__grid">
              <BaseField :label="t(resolvedLocale, 'form.enabled')">
                <label class="toggle">
                  <input v-model="draft.enabled" type="checkbox" />
                  <span>{{ t(resolvedLocale, "drawer.monitorWan") }}</span>
                </label>
              </BaseField>

              <BaseField :label="t(resolvedLocale, 'form.interfaceName')" required>
                <input v-model="draft.interface_name" class="field-control" type="text" />
              </BaseField>

              <BaseField :label="t(resolvedLocale, 'form.checkIntervalSeconds')" required>
                <input
                  v-model.number="draft.check_interval_seconds"
                  class="field-control"
                  min="1"
                  type="number"
                />
              </BaseField>

              <BaseField :label="t(resolvedLocale, 'form.failureThreshold')" required>
                <input
                  v-model.number="draft.failure_threshold"
                  class="field-control"
                  min="1"
                  type="number"
                />
              </BaseField>

              <BaseField :label="t(resolvedLocale, 'form.cooldownSeconds')" required>
                <input
                  v-model.number="draft.cooldown_seconds"
                  class="field-control"
                  min="0"
                  type="number"
                />
              </BaseField>
            </div>

            <ChecksEditor v-model="draft.checks" />
            <RecoveryEditor v-model="draft.recovery" />

            <footer class="drawer-panel__footer">
              <button class="secondary-button" type="button" @click="emit('close')">
                {{ t(resolvedLocale, "drawer.cancel") }}
              </button>
              <button class="primary-button" type="submit">
                {{ saving ? t(resolvedLocale, "drawer.saving") : t(resolvedLocale, "drawer.save") }}
              </button>
            </footer>
          </form>
        </aside>
      </div>
    </transition>
  </Teleport>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { ref, watch } from "vue";

import { t } from "../i18n";
import { useLocaleStore } from "../stores/locale";
import type { WanConfig } from "../types";
import ChecksEditor from "./forms/ChecksEditor.vue";
import RecoveryEditor from "./forms/RecoveryEditor.vue";
import BaseField from "./ui/BaseField.vue";

const props = defineProps<{
  open: boolean;
  wan: WanConfig | null;
  saving?: boolean;
}>();

const emit = defineEmits<{
  (event: "close"): void;
  (event: "save", value: WanConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const draft = ref<WanConfig | null>(null);

function cloneWan(value: WanConfig): WanConfig {
  return {
    ...value,
    checks: value.checks.map((check) => ({ ...check })),
    recovery: { ...value.recovery },
  };
}

watch(
  () => props.wan,
  (wan) => {
    draft.value = wan ? cloneWan(wan) : null;
  },
  { immediate: true },
);

function submit() {
  if (!draft.value) {
    return;
  }

  emit("save", JSON.parse(JSON.stringify(draft.value)) as WanConfig);
}
</script>

<style scoped>
.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: opacity 180ms ease;
}

.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}

.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  justify-items: end;
  background: rgba(7, 12, 24, 0.46);
  backdrop-filter: blur(12px);
}

.drawer-panel {
  width: min(100%, 760px);
  height: 100%;
  padding: 24px;
  overflow: auto;
  border-left: 1px solid var(--surface-border);
  background: linear-gradient(180deg, var(--surface-strong), var(--surface));
  box-shadow: var(--shadow);
}

.drawer-panel__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.drawer-panel__eyebrow {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.drawer-panel h2 {
  margin: 0;
  font-size: 1.5rem;
}

.drawer-panel__close,
.primary-button,
.secondary-button {
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
}

.drawer-panel__close,
.secondary-button {
  padding: 10px 14px;
  color: var(--text);
  background: rgba(255, 255, 255, 0.24);
}

.primary-button {
  padding: 12px 18px;
  color: white;
  background: var(--accent);
}

.drawer-panel__body {
  display: grid;
  gap: 20px;
}

.drawer-panel__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.drawer-panel__footer {
  display: flex;
  justify-content: end;
  gap: 12px;
  padding-top: 4px;
}

.field-control {
  width: 100%;
  border: 1px solid var(--surface-border);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.2);
  color: var(--text);
  padding: 12px 14px;
  outline: none;
}

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

@media (max-width: 720px) {
  .drawer-backdrop {
    justify-items: stretch;
  }

  .drawer-panel {
    width: 100%;
    border-left: 0;
    border-top: 1px solid var(--surface-border);
  }

  .drawer-panel__grid {
    grid-template-columns: 1fr;
  }

  .drawer-panel__header,
  .drawer-panel__footer {
    flex-direction: column;
    align-items: stretch;
  }

  .drawer-panel__footer {
    justify-content: stretch;
  }

  .drawer-panel__footer > * {
    width: 100%;
  }
}
</style>
