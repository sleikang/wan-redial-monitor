<template>
  <Teleport v-if="!inline" to="body">
    <transition name="drawer-fade">
      <div v-if="open && draft" class="drawer-backdrop" @click.self="emit('close')">
        <aside class="drawer-panel" :aria-label="t(resolvedLocale, 'drawer.aria')">
          <DrawerContent />
        </aside>
      </div>
    </transition>
  </Teleport>

  <section
    v-else-if="open && draft"
    class="drawer-panel drawer-panel--inline"
    :aria-label="t(resolvedLocale, 'drawer.aria')"
  >
    <DrawerContent />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { ref, watch, defineComponent, h } from "vue";

import { t } from "../i18n";
import { useLocaleStore } from "../stores/locale";
import type { SystemConnectionMode, SystemInterface, WanConfig } from "../types";
import ChecksEditor from "./forms/ChecksEditor.vue";
import RecoveryEditor from "./forms/RecoveryEditor.vue";
import BaseField from "./ui/BaseField.vue";
import GlassSelect from "./ui/GlassSelect.vue";

const props = defineProps<{
  open: boolean;
  wan: WanConfig | null;
  availableInterfaces?: SystemInterface[];
  connectionMode?: SystemConnectionMode;
  saving?: boolean;
  inline?: boolean;
  allowRemove?: boolean;
}>();

const emit = defineEmits<{
  (event: "close"): void;
  (event: "save", value: WanConfig): void;
  (event: "remove", value: WanConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const draft = ref<WanConfig | null>(null);
const draftSourceWanId = ref<string | null>(null);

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
    if (!wan) {
      draft.value = null;
      draftSourceWanId.value = null;
      return;
    }

    if (!draft.value || draftSourceWanId.value !== wan.id) {
      draft.value = cloneWan(wan);
      draftSourceWanId.value = wan.id;
    }
  },
  { immediate: true },
);

function submit() {
  if (!draft.value) {
    return;
  }

  draft.value.device_name =
    resolveSelectedInterface()?.device_name ??
    draft.value.device_name ??
    null;
  draft.value.runtime_interface_name =
    resolveSelectedInterface()?.runtime_interface_name ??
    resolveSelectedInterface()?.device_name ??
    draft.value.runtime_interface_name ??
    null;

  emit("save", JSON.parse(JSON.stringify(draft.value)) as WanConfig);
}

function buildInterfaceOptions() {
  const currentValue = draft.value?.interface_name ?? "";
  const discoveredOptions = (props.availableInterfaces ?? []).map((item) => ({
    value: item.interface_name,
    label: item.interface_name,
  }));

  if (!currentValue || discoveredOptions.some((item) => item.value === currentValue)) {
    return discoveredOptions;
  }

  return [
    { value: currentValue, label: currentValue },
    ...discoveredOptions,
  ];
}

function resolveSelectedInterface(): SystemInterface | null {
  const interfaceName = draft.value?.interface_name;
  if (!interfaceName) {
    return null;
  }
  return (props.availableInterfaces ?? []).find((item) => item.interface_name === interfaceName) ?? null;
}

function resolveSelectedDeviceName(): string {
  return (
    resolveSelectedInterface()?.device_name ??
    draft.value?.device_name ??
    "-"
  );
}

function resolveSelectedRuntimeInterfaceName(): string {
  return (
    resolveSelectedInterface()?.runtime_interface_name ??
    resolveSelectedInterface()?.device_name ??
    draft.value?.runtime_interface_name ??
    "-"
  );
}

const DrawerContent = defineComponent({
  name: "DrawerContent",
  setup() {
    return () =>
      h("div", { class: "drawer-panel__content" }, [
        h("header", { class: "drawer-panel__header" }, [
          h("div", [
            h("p", { class: "drawer-panel__eyebrow" }, t(resolvedLocale.value, "drawer.eyebrow")),
            h("h2", draft.value?.display_name ?? ""),
          ]),
        ]),
        h(
          "form",
          {
            class: "drawer-panel__body",
            onSubmit: (event: Event) => {
              event.preventDefault();
              submit();
            },
          },
          [
            h(BaseField, { label: t(resolvedLocale.value, "form.displayName"), required: true }, {
              default: () =>
                h("input", {
                  name: "display_name",
                  class: "field-control",
                  type: "text",
                  value: draft.value?.display_name ?? "",
                  onInput: (event: Event) => {
                    if (draft.value) {
                      draft.value.display_name = (event.target as HTMLInputElement).value;
                    }
                  },
                }),
            }),
            h("div", { class: "drawer-panel__grid" }, [
              h(BaseField, { label: t(resolvedLocale.value, "form.enabled") }, {
                default: () =>
                  h("label", { class: "toggle" }, [
                    h("input", {
                      type: "checkbox",
                      checked: draft.value?.enabled,
                      onChange: (event: Event) => {
                        if (draft.value) {
                          draft.value.enabled = (event.target as HTMLInputElement).checked;
                        }
                      },
                    }),
                    h("span", t(resolvedLocale.value, "drawer.monitorWan")),
                  ]),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "form.interfaceName"), required: true }, {
                default: () =>
                  h(GlassSelect, {
                    label: t(resolvedLocale.value, "form.interfaceName"),
                    modelValue: draft.value?.interface_name ?? "",
                    options: buildInterfaceOptions(),
                    "onUpdate:modelValue": (value: string) => {
                      if (draft.value) {
                        draft.value.interface_name = value;
                        const selectedInterface =
                          (props.availableInterfaces ?? []).find((item) => item.interface_name === value) ?? null;
                        draft.value.device_name = selectedInterface?.device_name ?? null;
                        draft.value.runtime_interface_name =
                          selectedInterface?.runtime_interface_name ?? selectedInterface?.device_name ?? null;
                      }
                    },
                  }),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "system.interfaces.realInterfaceName") }, {
                default: () =>
                  h("input", {
                    class: "field-control",
                    type: "text",
                    value: resolveSelectedDeviceName(),
                    disabled: true,
                    readonly: true,
                  }),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "system.interfaces.runtimeInterfaceName") }, {
                default: () =>
                  h("input", {
                    class: "field-control",
                    type: "text",
                    value: resolveSelectedRuntimeInterfaceName(),
                    disabled: true,
                    readonly: true,
                  }),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "form.checkIntervalSeconds"), required: true }, {
                default: () =>
                  h("input", {
                    class: "field-control",
                    min: 1,
                    type: "number",
                    value: draft.value?.check_interval_seconds ?? 1,
                    onInput: (event: Event) => {
                      if (draft.value) {
                        draft.value.check_interval_seconds = Number((event.target as HTMLInputElement).value);
                      }
                    },
                  }),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "form.failureThreshold"), required: true }, {
                default: () =>
                  h("input", {
                    class: "field-control",
                    min: 1,
                    type: "number",
                    value: draft.value?.failure_threshold ?? 1,
                    onInput: (event: Event) => {
                      if (draft.value) {
                        draft.value.failure_threshold = Number((event.target as HTMLInputElement).value);
                      }
                    },
                  }),
              }),
              h(BaseField, { label: t(resolvedLocale.value, "form.cooldownSeconds"), required: true }, {
                default: () =>
                  h("input", {
                    class: "field-control",
                    min: 0,
                    type: "number",
                    value: draft.value?.cooldown_seconds ?? 0,
                    onInput: (event: Event) => {
                      if (draft.value) {
                        draft.value.cooldown_seconds = Number((event.target as HTMLInputElement).value);
                      }
                    },
                  }),
              }),
            ]),
            h(ChecksEditor, {
              draftScopeKey: draft.value?.id ?? null,
              checkMode: draft.value?.check_mode ?? "all",
              modelValue: draft.value?.checks ?? [],
              "onUpdate:modelValue": (checks) => {
                if (draft.value) {
                  draft.value.checks = checks;
                }
              },
              "onUpdate:checkMode": (checkMode) => {
                if (draft.value) {
                  draft.value.check_mode = checkMode;
                }
              },
            }),
            h(RecoveryEditor, {
              modelValue: draft.value!.recovery,
              connectionMode: props.connectionMode ?? "host",
              "onUpdate:modelValue": (recovery) => {
                if (draft.value) {
                  draft.value.recovery = recovery;
                }
              },
            }),
            h("footer", { class: "drawer-panel__footer" }, [
              ...(props.allowRemove && draft.value
                ? [
                    h(
                      "button",
                      {
                        class: "danger-button",
                        type: "button",
                        onClick: () => {
                          if (draft.value) {
                            emit("remove", JSON.parse(JSON.stringify(draft.value)) as WanConfig);
                          }
                        },
                      },
                      t(resolvedLocale.value, "drawer.remove"),
                    ),
                  ]
                : []),
              h(
                "button",
                {
                  class: "secondary-button",
                  type: "button",
                  onClick: () => emit("close"),
                },
                t(resolvedLocale.value, "drawer.cancel"),
              ),
              h(
                "button",
                {
                  class: "primary-button",
                  type: "submit",
                },
                props.saving ? t(resolvedLocale.value, "drawer.saving") : t(resolvedLocale.value, "drawer.save"),
              ),
            ]),
          ],
        ),
      ]);
  },
});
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
  padding: 18px;
  overflow: hidden;
  border-left: 1px solid var(--surface-border);
  background: linear-gradient(180deg, var(--surface-strong), var(--surface));
  box-shadow: var(--shadow);
}

.drawer-panel--inline {
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 16px;
  border: 1px solid var(--surface-border);
  border-radius: 28px;
  background: var(--panel-outer-bg);
  backdrop-filter: none;
  box-shadow: none;
  isolation: isolate;
  contain: layout paint;
}

:deep(.drawer-panel__content) {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 16px;
  height: 100%;
  min-height: 0;
}

:deep(.drawer-panel__header) {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 16px;
}

:deep(.drawer-panel__eyebrow) {
  margin: 0 0 6px;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

:deep(.drawer-panel h2) {
  margin: 0;
  font-size: 1.22rem;
}

:deep(.primary-button),
:deep(.secondary-button),
:deep(.danger-button) {
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
  transition: transform 180ms ease, opacity 180ms ease;
}

:deep(.secondary-button) {
  padding: 8px 12px;
  color: var(--text);
  background: var(--panel-control-bg);
}

:deep(.primary-button) {
  padding: 10px 16px;
  color: white;
  background: var(--accent);
}

:deep(.danger-button) {
  padding: 9px 14px;
  color: color-mix(in srgb, var(--text) 88%, #f5bcc8 12%);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.02)),
    color-mix(in srgb, rgba(160, 74, 94, 0.16) 68%, var(--surface) 32%);
  border: 1px solid color-mix(in srgb, rgba(190, 95, 117, 0.46) 62%, var(--surface-border) 38%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 10px 22px rgba(16, 33, 63, 0.08);
  backdrop-filter: blur(16px) saturate(155%);
}

:deep(.primary-button:hover),
:deep(.secondary-button:hover),
:deep(.danger-button:hover) {
  transform: translateY(-1px);
}

:deep(.primary-button:disabled),
:deep(.secondary-button:disabled),
:deep(.danger-button:disabled) {
  cursor: default;
  opacity: 0.72;
  transform: none;
}

:deep(.primary-button:focus-visible),
:deep(.secondary-button:focus-visible),
:deep(.danger-button:focus-visible) {
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, white);
  outline-offset: 2px;
}

:deep(.drawer-panel__body) {
  display: grid;
  gap: 12px;
  min-height: 0;
  overflow: auto;
  align-content: start;
  padding-left: 3px;
  padding-right: 4px;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

:deep(.drawer-panel__grid) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

:deep(.drawer-panel__footer) {
  display: flex;
  justify-content: end;
  gap: 12px;
  padding-top: 2px;
}

:deep(.toggle) {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

:deep(.drawer-panel__body)::-webkit-scrollbar {
  width: 10px;
}

:deep(.drawer-panel__body)::-webkit-scrollbar-track {
  background: transparent;
}

:deep(.drawer-panel__body)::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

@media (max-width: 1180px) {
  .drawer-backdrop {
    justify-items: stretch;
  }

  .drawer-panel {
    width: 100%;
    border-left: 0;
    border-top: 1px solid var(--surface-border);
  }

  .drawer-panel--inline {
    padding: 14px;
    border-radius: 22px;
    backdrop-filter: none;
    background: var(--panel-outer-bg);
    box-shadow: none;
    transform: translateZ(0);
    backface-visibility: hidden;
  }

  :deep(.drawer-panel__header),
  :deep(.drawer-panel__footer) {
    flex-direction: column;
    align-items: stretch;
  }

  :deep(.drawer-panel__footer) {
    justify-content: stretch;
  }

  :deep(.drawer-panel__footer > *) {
    width: 100%;
  }
}

@media (max-width: 420px) {
  :deep(.drawer-panel__grid) {
    grid-template-columns: 1fr;
  }
}
</style>
