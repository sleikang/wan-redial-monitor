<template>
  <section class="global-settings-card" :aria-label="t(resolvedLocale, 'settings.global.aria')">
    <header class="global-settings-card__header">
      <div>
        <p class="global-settings-card__eyebrow">
          {{ t(resolvedLocale, "settings.global.eyebrow") }}
        </p>
        <h2>{{ t(resolvedLocale, "settings.global.title") }}</h2>
      </div>
      <p class="global-settings-card__summary">
        {{ t(resolvedLocale, "settings.global.summary") }}
      </p>
    </header>

    <p v-if="error" class="global-settings-card__error" role="alert">
      {{ t(resolvedLocale, "settings.global.error") }}: {{ error }}
    </p>

    <form class="global-settings-card__form" @submit.prevent="submit">
      <BaseField :label="t(resolvedLocale, 'settings.global.eventBufferSize')" required>
        <input v-model.number="draft.event_buffer_size" class="field-control" min="1" type="number" />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.commandTimeoutSeconds')" required>
        <input
          v-model.number="draft.command_timeout_seconds"
          class="field-control"
          min="1"
          type="number"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.defaultCooldownSeconds')" required>
        <input
          v-model.number="draft.default_cooldown_seconds"
          class="field-control"
          min="0"
          type="number"
        />
      </BaseField>

      <footer class="global-settings-card__footer">
        <button class="secondary-button" type="button" @click="reset">
          {{ t(resolvedLocale, "settings.global.reset") }}
        </button>
        <button class="primary-button" type="submit" :disabled="saving">
          {{ saving ? t(resolvedLocale, "settings.global.saving") : t(resolvedLocale, "settings.global.save") }}
        </button>
      </footer>
    </form>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { reactive, watch } from "vue";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig } from "../../types";
import BaseField from "../ui/BaseField.vue";

const props = defineProps<{
  global: GlobalConfig;
  saving?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  (event: "save", value: GlobalConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const draft = reactive<GlobalConfig>({
  event_buffer_size: props.global.event_buffer_size,
  command_timeout_seconds: props.global.command_timeout_seconds,
  default_cooldown_seconds: props.global.default_cooldown_seconds,
});

function cloneGlobal(value: GlobalConfig): GlobalConfig {
  return {
    event_buffer_size: value.event_buffer_size,
    command_timeout_seconds: value.command_timeout_seconds,
    default_cooldown_seconds: value.default_cooldown_seconds,
  };
}

watch(
  () => props.global,
  (value) => {
    Object.assign(draft, cloneGlobal(value));
  },
  { immediate: true, deep: true },
);

function reset() {
  Object.assign(draft, cloneGlobal(props.global));
}

function submit() {
  if (props.saving) {
    return;
  }

  emit("save", cloneGlobal(draft));
}
</script>

<style scoped>
.global-settings-card {
  display: grid;
  gap: 20px;
  align-content: start;
  padding: 22px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
}

.global-settings-card__header {
  display: grid;
  gap: 10px;
}

.global-settings-card__eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.global-settings-card h2 {
  margin: 0;
  font-size: 1.1rem;
}

.global-settings-card__summary {
  margin: 0;
  color: var(--muted);
}

.global-settings-card__error {
  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--error, #d92d20) 14%, transparent);
  color: var(--error, #d92d20);
  font-weight: 600;
}

.global-settings-card__form {
  display: grid;
  gap: 12px;
}

.global-settings-card__footer {
  display: flex;
  justify-content: end;
  gap: 12px;
}

.primary-button,
.secondary-button {
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
}

.secondary-button {
  padding: 8px 12px;
  color: var(--text);
  background: rgba(255, 255, 255, 0.24);
}

.primary-button {
  padding: 10px 16px;
  color: white;
  background: var(--accent);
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

@media (max-width: 720px) {
  .global-settings-card__footer {
    flex-direction: column;
  }

  .global-settings-card__footer > * {
    width: 100%;
  }
}
</style>
