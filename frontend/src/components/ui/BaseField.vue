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
  gap: 8px;
  color: var(--text);
}

.base-field__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.base-field__label {
  font-size: 0.82rem;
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
  font-size: 0.88rem;
  line-height: 1.45;
}

.base-field__hint {
  color: var(--muted);
}

.base-field__error {
  color: #b83d5d;
}
</style>
