<template>
  <label class="base-field">
    <span class="base-field__header">
      <span class="base-field__label">{{ label }}</span>
      <span v-if="required" class="base-field__required">{{ requiredLabel }}</span>
    </span>
    <span v-if="hint" class="base-field__hint">{{ hint }}</span>
    <slot />
    <span v-if="error" class="base-field__error">{{ error }}</span>
  </label>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";

const props = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const requiredLabel = computed(() => t(resolvedLocale.value, "field.required"));
</script>

<style scoped>
.base-field {
  display: grid;
  gap: 6px;
  color: var(--text);
}

.base-field__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.base-field__label {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}

.base-field__required {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--accent);
}

.base-field__hint,
.base-field__error {
  font-size: 0.8rem;
  line-height: 1.45;
}

.base-field__hint {
  color: var(--muted);
}

.base-field__error {
  color: #b83d5d;
}

.base-field :deep(.field-control) {
  width: 100%;
  min-height: var(--control-height);
  border: 1px solid color-mix(in srgb, var(--surface-border) 82%, rgba(255, 255, 255, 0.2));
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.14)),
    color-mix(in srgb, var(--surface) 88%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    inset 0 -1px 0 rgba(255, 255, 255, 0.06),
    0 14px 32px rgba(16, 33, 63, 0.1);
  color: var(--text);
  padding: 0 14px;
  outline: none;
  backdrop-filter: blur(22px) saturate(165%);
  display: flex;
  align-items: center;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease,
    background-color 180ms ease;
}

.base-field :deep(.field-control::placeholder) {
  color: color-mix(in srgb, var(--text) 58%, var(--muted));
  opacity: 1;
}

.base-field :deep(.field-control:hover) {
  border-color: color-mix(in srgb, var(--accent) 20%, var(--surface-border));
}

.base-field :deep(.field-control:focus-visible) {
  border-color: color-mix(in srgb, var(--accent) 45%, white);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent),
    0 14px 34px rgba(16, 33, 63, 0.12);
}

.base-field :deep(select.field-control) {
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  padding-right: 48px;
  border-color: color-mix(in srgb, var(--surface-border) 92%, rgba(255, 255, 255, 0.18));
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.14));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 12px 28px rgba(16, 33, 63, 0.1);
  background-image:
    linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0)),
    linear-gradient(45deg, transparent 50%, color-mix(in srgb, var(--text) 78%, white) 50%),
    linear-gradient(135deg, color-mix(in srgb, var(--text) 78%, white) 50%, transparent 50%);
  background-position:
    100% 0,
    calc(100% - 22px) calc(50% - 3px),
    calc(100% - 16px) calc(50% - 3px);
  background-size:
    44px 100%,
    6px 6px,
    6px 6px;
  background-repeat: no-repeat;
}

.base-field :deep(select.field-control::-ms-expand) {
  display: none;
}

.base-field :deep(select.field-control option) {
  color: var(--text);
  background: color-mix(in srgb, var(--surface-strong) 96%, black 4%);
}

.base-field :deep(input[type="number"].field-control) {
  appearance: textfield;
  -moz-appearance: textfield;
}

.base-field :deep(input[type="number"].field-control::-webkit-outer-spin-button),
.base-field :deep(input[type="number"].field-control::-webkit-inner-spin-button) {
  -webkit-appearance: none;
  margin: 0;
}

.base-field :deep(.field-control--textarea) {
  min-height: 78px;
  padding: 10px 12px;
  display: block;
  resize: vertical;
  line-height: 1.55;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 32%, transparent) transparent;
}

.base-field :deep(.field-control--textarea::-webkit-scrollbar) {
  width: 10px;
}

.base-field :deep(.field-control--textarea::-webkit-scrollbar-track) {
  background: transparent;
}

.base-field :deep(.field-control--textarea::-webkit-scrollbar-thumb) {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 30%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}
</style>
