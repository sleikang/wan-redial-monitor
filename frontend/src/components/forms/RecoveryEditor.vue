<template>
  <section class="editor-section">
    <div class="editor-section__header">
      <div>
        <p class="editor-section__eyebrow">{{ t(resolvedLocale, "recovery.eyebrow") }}</p>
        <h3>{{ t(resolvedLocale, "recovery.title") }}</h3>
      </div>
      <p class="editor-section__summary">
        {{ recoverySummary }}
      </p>
    </div>

    <div class="editor-section__grid">
      <BaseField :label="t(resolvedLocale, 'recovery.actionType')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'recovery.actionType')"
          :model-value="draft.type"
          :options="recoveryTypeOptions"
          @update:model-value="onRecoveryTypeSelect"
        />
      </BaseField>

      <BaseField
        :label="t(resolvedLocale, 'recovery.delaySeconds')"
        required
      >
        <div class="recovery-field">
          <input
            v-model.number="draft.delay_seconds"
            class="field-control"
            min="0"
            type="number"
          />
          <p class="recovery-field__hint">
            {{ t(resolvedLocale, "recovery.delayHint") }}
          </p>
        </div>
      </BaseField>
    </div>

    <BaseField
      v-if="draft.type === 'custom_command'"
      :label="t(resolvedLocale, 'recovery.customCommand')"
      :hint="t(resolvedLocale, 'recovery.customCommandHint')"
      required
    >
      <textarea
        v-model="draft.command"
        class="field-control field-control--textarea"
        rows="3"
      ></textarea>
    </BaseField>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, reactive, watch } from "vue";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import type { RecoveryConfig } from "../../types";
import BaseField from "../ui/BaseField.vue";
import GlassSelect from "../ui/GlassSelect.vue";

const props = defineProps<{
  modelValue: RecoveryConfig;
  connectionMode?: "host" | "ssh";
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: RecoveryConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);
const recoveryTypeOptions = computed(() => {
  const options = [
    { value: "restart_interface", label: t(resolvedLocale.value, "recovery.type.restart_interface") },
    { value: "custom_command", label: t(resolvedLocale.value, "recovery.type.custom_command") },
  ];
  if ((props.connectionMode ?? "host") === "ssh") {
    options.unshift({ value: "reboot_device", label: t(resolvedLocale.value, "recovery.type.reboot_device") });
    options.unshift({ value: "redial", label: t(resolvedLocale.value, "recovery.type.redial") });
  }
  return options;
});

const draft = reactive<RecoveryConfig>({
  type: "redial",
  delay_seconds: 3,
  command: null,
});

const recoverySummary = computed(() =>
  t(resolvedLocale.value, "recovery.summary", {
    type: t(resolvedLocale.value, `recovery.type.${draft.type}` as never),
    delay: draft.delay_seconds,
  }),
);

function syncDraft(value: RecoveryConfig) {
  draft.type = (props.connectionMode ?? "host") === "host" && (value.type === "redial" || value.type === "reboot_device")
    ? "restart_interface"
    : value.type;
  draft.delay_seconds = value.delay_seconds;
  draft.command = value.command ?? null;
}

function onRecoveryTypeSelect(value: string) {
  draft.type = value as RecoveryConfig["type"];
}

watch(
  () => props.modelValue,
  (value) => {
    syncDraft(value);
  },
  { immediate: true },
);

watch(
  () => props.connectionMode,
  (mode) => {
    if ((mode ?? "host") === "host" && (draft.type === "redial" || draft.type === "reboot_device")) {
      draft.type = "restart_interface";
    }
  },
  { immediate: true },
);

watch(
  draft,
  () => {
    emit("update:modelValue", {
      type: draft.type,
      delay_seconds: draft.delay_seconds,
      command: draft.command ?? null,
    });
  },
  { deep: true },
);
</script>

<style scoped>
.editor-section {
  display: grid;
  gap: 14px;
}

.editor-section__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 14px;
}

.editor-section__eyebrow {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.editor-section h3 {
  margin: 0;
  font-size: 1.08rem;
}

.editor-section__summary {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--surface-border) 76%, rgba(255, 255, 255, 0.12));
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.08)),
    color-mix(in srgb, var(--surface) 88%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    0 8px 24px rgba(16, 33, 63, 0.06);
  backdrop-filter: blur(14px) saturate(145%);
}

.editor-section__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}

.recovery-field {
  display: grid;
  gap: 8px;
}

.recovery-field__hint {
  margin: 0;
  color: var(--muted);
  font-size: 0.88rem;
  line-height: 1.45;
}

@media (max-width: 1180px) {
  .editor-section__summary {
    font-size: 0.82rem;
  }
}

@media (max-width: 420px) {
  .editor-section__grid {
    grid-template-columns: 1fr;
  }
}
</style>
