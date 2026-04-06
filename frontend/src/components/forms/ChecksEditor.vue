<template>
  <section class="editor-section">
    <div class="editor-section__header">
      <div>
        <p class="editor-section__eyebrow">{{ t(resolvedLocale, "checks.eyebrow") }}</p>
        <h3>{{ t(resolvedLocale, "checks.title") }}</h3>
      </div>
      <button class="action-button" type="button" @click="addCheck('ping')">
        {{ t(resolvedLocale, "checks.add") }}
      </button>
    </div>

    <BaseField :label="t(resolvedLocale, 'checks.judgementMode')">
      <GlassSelect
        :label="t(resolvedLocale, 'checks.judgementMode')"
        :model-value="checkMode"
        :options="checkPolicyOptions"
        @update:model-value="emit('update:checkMode', $event as 'all' | 'any')"
      />
    </BaseField>

    <div v-if="checks.length === 0" class="empty-state">
      {{ t(resolvedLocale, "checks.empty") }}
    </div>

    <article v-for="(check, index) in checks" :key="`${check.type}-${index}`" class="check-card">
      <div class="check-card__header">
        <BaseField :label="t(resolvedLocale, 'checks.label', { index: index + 1 })" class="check-card__field">
          <GlassSelect
            :label="t(resolvedLocale, 'checks.label', { index: index + 1 })"
            :model-value="check.type"
            :options="checkTypeOptions"
            @update:model-value="onTypeSelect(index, $event)"
          />
        </BaseField>

        <button class="link-button" type="button" @click="removeCheck(index)">
          {{ t(resolvedLocale, "checks.remove") }}
        </button>
      </div>

      <div class="check-card__short-row">
        <BaseField
          v-if="check.type === 'ping' || check.type === 'http'"
          :label="t(resolvedLocale, 'checks.timeoutSeconds')"
        >
          <input
            :value="check.timeout_seconds"
            class="field-control"
            min="0"
            type="number"
            @input="onTimeoutInput(index, $event)"
          />
        </BaseField>

        <BaseField v-if="check.type === 'http'" :label="t(resolvedLocale, 'checks.allowedStatusCodes')">
          <input
            :value="(check.allowed_status_codes ?? []).join(', ')"
            class="field-control"
            placeholder="200, 204, 301, 302"
            type="text"
            @input="onAllowedStatusCodesInput(index, $event)"
          />
        </BaseField>

        <BaseField v-if="check.type === 'ip_regex'" :label="t(resolvedLocale, 'checks.mode')">
          <GlassSelect
            :label="t(resolvedLocale, 'checks.mode')"
            :model-value="check.mode"
            :options="checkModeOptions"
            @update:model-value="onModeSelect(index, $event)"
          />
        </BaseField>
      </div>

      <div class="check-card__toggle-row">
        <BaseField :label="t(resolvedLocale, 'checks.enabled')">
          <label class="toggle">
            <input
              :checked="check.enabled"
              type="checkbox"
              @change="onEnabledChange(index, $event)"
            />
            <span>{{ t(resolvedLocale, "checks.enabled") }}</span>
          </label>
        </BaseField>

        <BaseField v-if="check.type === 'ip_regex'" :label="t(resolvedLocale, 'checks.ipv4Only')">
          <label class="toggle">
            <input
              :checked="check.ipv4_only"
              type="checkbox"
              @change="onIpv4OnlyChange(index, $event)"
            />
            <span>{{ t(resolvedLocale, "checks.preferIpv4") }}</span>
          </label>
        </BaseField>
      </div>

      <div class="check-card__long-row">
        <BaseField
          v-if="check.type === 'ping'"
          :label="t(resolvedLocale, 'checks.targets')"
          :hint="t(resolvedLocale, 'checks.targetsHint')"
        >
          <textarea
            :value="getDraft(index, 'targets', check.targets.join('\n'))"
            class="field-control field-control--textarea"
            rows="3"
            @input="onTargetsInput(index, $event)"
            @blur="commitDraft(index, 'targets')"
          ></textarea>
        </BaseField>

        <BaseField
          v-if="check.type === 'http'"
          :label="t(resolvedLocale, 'checks.urls')"
          :hint="t(resolvedLocale, 'checks.urlsHint')"
        >
          <textarea
            :value="getDraft(index, 'urls', check.urls.join('\n'))"
            class="field-control field-control--textarea"
            rows="3"
            @input="onUrlsInput(index, $event)"
            @blur="commitDraft(index, 'urls')"
          ></textarea>
        </BaseField>

        <BaseField
          v-if="check.type === 'ip_regex'"
          :label="t(resolvedLocale, 'checks.patterns')"
          :hint="t(resolvedLocale, 'checks.patternsHint')"
        >
          <textarea
            :value="getDraft(index, 'patterns', check.patterns.join('\n'))"
            class="field-control field-control--textarea"
            rows="3"
            @input="onPatternsInput(index, $event)"
            @blur="commitDraft(index, 'patterns')"
          ></textarea>
        </BaseField>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import type { HttpCheckConfig, IpRegexCheckConfig, PingCheckConfig, WanCheckConfig } from "../../types";
import BaseField from "../ui/BaseField.vue";
import GlassSelect from "../ui/GlassSelect.vue";

const props = defineProps<{
  modelValue: WanCheckConfig[];
  checkMode: "all" | "any";
  draftScopeKey?: string | number | null;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: WanCheckConfig[]): void;
  (event: "update:checkMode", value: "all" | "any"): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const checks = computed(() => props.modelValue ?? []);
const checkMode = computed(() => props.checkMode ?? "all");
const checkTypeOptions = computed(() => [
  { value: "ping", label: t(resolvedLocale.value, "checks.type.ping") },
  { value: "http", label: t(resolvedLocale.value, "checks.type.http") },
  { value: "ip_regex", label: t(resolvedLocale.value, "checks.type.ip_regex") },
]);
const checkPolicyOptions = computed(() => [
  { value: "all", label: t(resolvedLocale.value, "checks.judgementMode.all") },
  { value: "any", label: t(resolvedLocale.value, "checks.judgementMode.any") },
]);
const checkModeOptions = computed(() => [
  { value: "allow", label: t(resolvedLocale.value, "checks.mode.allow") },
  { value: "deny", label: t(resolvedLocale.value, "checks.mode.deny") },
]);
const textDrafts = ref<Record<string, string>>({});

function createCheck(type: WanCheckConfig["type"]): WanCheckConfig {
  if (type === "http") {
    return {
      type: "http",
      enabled: true,
      urls: [],
      timeout_seconds: 5,
      allowed_status_codes: [200, 204, 301, 302],
    } satisfies HttpCheckConfig;
  }

  if (type === "ip_regex") {
    return {
      type: "ip_regex",
      enabled: true,
      mode: "deny",
      patterns: [],
      ipv4_only: true,
    } satisfies IpRegexCheckConfig;
  }

  return {
    type: "ping",
    enabled: true,
    targets: [],
    timeout_seconds: 3,
  } satisfies PingCheckConfig;
}

function splitLines(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function joinLines(value: string[] | undefined) {
  return Array.isArray(value) ? value.join("\n") : "";
}

function splitNumbers(value: string) {
  return value
    .split(/[,\s]+/)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
}

function emitChecks(nextChecks: WanCheckConfig[]) {
  emit("update:modelValue", nextChecks);
}

function eventTarget<T extends HTMLElement>(event: Event) {
  return event.target as T;
}

function addCheck(type: WanCheckConfig["type"]) {
  emitChecks([...checks.value, createCheck(type)]);
}

function removeCheck(index: number) {
  emitChecks(checks.value.filter((_, itemIndex) => itemIndex !== index));
}

function updateType(index: number, type: WanCheckConfig["type"]) {
  const nextChecks = checks.value.slice();
  nextChecks[index] = createCheck(type);
  emitChecks(nextChecks);
}

function updateField(index: number, key: string, value: unknown) {
  const nextChecks = checks.value.map((check, itemIndex) => {
    if (itemIndex !== index) {
      return check;
    }

    return {
      ...check,
      [key]: value,
    } as WanCheckConfig;
  });

  emitChecks(nextChecks);
}

function onTypeSelect(index: number, value: string) {
  updateType(index, value as WanCheckConfig["type"]);
}

function onEnabledChange(index: number, event: Event) {
  updateField(index, "enabled", eventTarget<HTMLInputElement>(event).checked);
}

function onTimeoutInput(index: number, event: Event) {
  updateField(index, "timeout_seconds", Number(eventTarget<HTMLInputElement>(event).value || 0));
}

function draftKey(index: number, field: "targets" | "urls" | "patterns") {
  return `${index}:${field}`;
}

function getDraft(index: number, field: "targets" | "urls" | "patterns", fallback: string) {
  return textDrafts.value[draftKey(index, field)] ?? fallback;
}

function updateDraft(index: number, field: "targets" | "urls" | "patterns", event: Event) {
  textDrafts.value[draftKey(index, field)] = eventTarget<HTMLTextAreaElement>(event).value;
}

function commitDraft(index: number, field: "targets" | "urls" | "patterns") {
  const rawValue = textDrafts.value[draftKey(index, field)] ?? "";
  updateField(index, field, splitLines(rawValue));
}

function onTargetsInput(index: number, event: Event) {
  updateDraft(index, "targets", event);
}

function onUrlsInput(index: number, event: Event) {
  updateDraft(index, "urls", event);
}

function onAllowedStatusCodesInput(index: number, event: Event) {
  updateField(
    index,
    "allowed_status_codes",
    splitNumbers(eventTarget<HTMLInputElement>(event).value),
  );
}

function onModeSelect(index: number, value: string) {
  updateField(index, "mode", value as "allow" | "deny");
}

function onPatternsInput(index: number, event: Event) {
  updateDraft(index, "patterns", event);
}

function onIpv4OnlyChange(index: number, event: Event) {
  updateField(index, "ipv4_only", eventTarget<HTMLInputElement>(event).checked);
}

watch(
  checks,
  (nextChecks) => {
    const nextDrafts: Record<string, string> = {};
    nextChecks.forEach((check, index) => {
      if (check.type === "ping") {
        nextDrafts[draftKey(index, "targets")] = getDraft(index, "targets", joinLines(check.targets));
        return;
      }

      if (check.type === "http") {
        nextDrafts[draftKey(index, "urls")] = getDraft(index, "urls", joinLines(check.urls));
        return;
      }

      if (check.type === "ip_regex") {
        nextDrafts[draftKey(index, "patterns")] = getDraft(index, "patterns", joinLines(check.patterns));
      }
    });
    textDrafts.value = nextDrafts;
  },
  { immediate: true, deep: true },
);

watch(
  () => props.draftScopeKey,
  () => {
    textDrafts.value = {};
  },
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

.check-card {
  display: grid;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--surface-border);
  border-radius: 24px;
  background: var(--panel-inner-bg);
}

.check-card__header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
}

.check-card__field {
  min-width: 220px;
}

.check-card__short-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.check-card__long-row {
  display: grid;
  gap: 12px;
}

.check-card__toggle-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.action-button,
.link-button {
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
  transition:
    transform 160ms ease,
    opacity 160ms ease,
    box-shadow 160ms ease,
    background-color 160ms ease,
    border-color 160ms ease;
}

.action-button {
  padding: 10px 14px;
  color: var(--text);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0)),
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.14)),
    color-mix(in srgb, var(--surface) 90%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    inset 0 -1px 0 rgba(255, 255, 255, 0.05),
    0 10px 24px rgba(16, 33, 63, 0.08);
  backdrop-filter: blur(16px) saturate(155%);
}

.link-button {
  padding: 9px 14px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.02)),
    color-mix(in srgb, rgba(160, 74, 94, 0.16) 68%, var(--surface) 32%);
  color: color-mix(in srgb, var(--text) 88%, #f5bcc8 12%);
  border-color: color-mix(in srgb, rgba(190, 95, 117, 0.46) 62%, var(--surface-border) 38%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 10px 22px rgba(16, 33, 63, 0.08);
  backdrop-filter: blur(16px) saturate(155%);
}

.action-button:hover,
.link-button:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, rgba(214, 118, 140, 0.62) 68%, var(--surface-border) 32%);
}

.empty-state {
  padding: 18px;
  border: 1px dashed var(--surface-border);
  border-radius: 20px;
  color: var(--muted);
}

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  font-weight: 600;
}

@media (max-width: 1180px) {
  .editor-section__header,
  .check-card__header {
    flex-direction: column;
    align-items: start;
  }
}

@media (max-width: 420px) {
  .check-card__short-row,
  .check-card__toggle-row {
    grid-template-columns: 1fr;
  }
}
</style>
