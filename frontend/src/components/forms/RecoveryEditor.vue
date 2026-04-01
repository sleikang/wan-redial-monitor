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
        <select v-model="draft.type" class="field-control">
          <option value="redial">{{ t(resolvedLocale, "recovery.type.redial") }}</option>
          <option value="restart_interface">
            {{ t(resolvedLocale, "recovery.type.restart_interface") }}
          </option>
          <option value="custom_command">{{ t(resolvedLocale, "recovery.type.custom_command") }}</option>
          <option value="reboot_device">{{ t(resolvedLocale, "recovery.type.reboot_device") }}</option>
        </select>
      </BaseField>

      <BaseField
        :label="t(resolvedLocale, 'recovery.delaySeconds')"
        :hint="t(resolvedLocale, 'recovery.delayHint')"
        required
      >
        <input
          v-model.number="draft.delay_seconds"
          class="field-control"
          min="0"
          type="number"
        />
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

const props = defineProps<{
  modelValue: RecoveryConfig;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: RecoveryConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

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
  draft.type = value.type;
  draft.delay_seconds = value.delay_seconds;
  draft.command = value.command ?? null;
}

watch(
  () => props.modelValue,
  (value) => {
    syncDraft(value);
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
  gap: 16px;
}

.editor-section__header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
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
}

.editor-section__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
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

.field-control--textarea {
  resize: vertical;
  min-height: 88px;
}

@media (max-width: 720px) {
  .editor-section__grid {
    grid-template-columns: 1fr;
  }
}
</style>
