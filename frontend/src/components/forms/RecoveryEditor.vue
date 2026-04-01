<template>
  <section class="editor-section">
    <div class="editor-section__header">
      <div>
        <p class="editor-section__eyebrow">Recovery</p>
        <h3>Recovery action</h3>
      </div>
      <p class="editor-section__summary">
        {{ draft.type }} after {{ draft.delay_seconds }}s delay
      </p>
    </div>

    <div class="editor-section__grid">
      <BaseField label="Action type" required>
        <select v-model="draft.type" class="field-control">
          <option value="redial">Redial</option>
          <option value="restart_interface">Restart interface</option>
          <option value="custom_command">Custom command</option>
          <option value="reboot_device">Reboot device</option>
        </select>
      </BaseField>

      <BaseField label="Delay seconds" required hint="Wait before the recovery action runs.">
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
      label="Custom command"
      hint="Executed on the OpenWrt host when recovery fires."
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
import { reactive, watch } from "vue";

import type { RecoveryConfig } from "../../types";
import BaseField from "../ui/BaseField.vue";

const props = defineProps<{
  modelValue: RecoveryConfig;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: RecoveryConfig): void;
}>();

const draft = reactive<RecoveryConfig>({
  type: "redial",
  delay_seconds: 3,
  command: null,
});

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
