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

  <transition v-else name="drawer-fade">
    <section
      v-if="open && draft"
      class="drawer-panel drawer-panel--inline"
      :aria-label="t(resolvedLocale, 'drawer.aria')"
    >
      <DrawerContent />
    </section>
  </transition>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { ref, watch, defineComponent, h } from "vue";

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
  inline?: boolean;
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
                  h("input", {
                    class: "field-control",
                    type: "text",
                    value: draft.value?.interface_name ?? "",
                    onInput: (event: Event) => {
                      if (draft.value) {
                        draft.value.interface_name = (event.target as HTMLInputElement).value;
                      }
                    },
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
              modelValue: draft.value?.checks ?? [],
              "onUpdate:modelValue": (checks) => {
                if (draft.value) {
                  draft.value.checks = checks;
                }
              },
            }),
            h(RecoveryEditor, {
              modelValue: draft.value!.recovery,
              "onUpdate:modelValue": (recovery) => {
                if (draft.value) {
                  draft.value.recovery = recovery;
                }
              },
            }),
            h("footer", { class: "drawer-panel__footer" }, [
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
  padding: 24px;
  overflow: auto;
  border-left: 1px solid var(--surface-border);
  background: linear-gradient(180deg, var(--surface-strong), var(--surface));
  box-shadow: var(--shadow);
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 32%, transparent) transparent;
}

.drawer-panel--inline {
  width: 100%;
  height: auto;
  padding: 22px;
  border: 1px solid var(--surface-border);
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.18);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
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

.primary-button,
.secondary-button {
  border: 1px solid var(--surface-border);
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
  transition:
    transform 180ms ease,
    box-shadow 180ms ease,
    background-color 180ms ease,
    border-color 180ms ease;
}

.secondary-button {
  padding: 11px 18px;
  color: var(--text);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0)),
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.16));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 14px 30px rgba(16, 33, 63, 0.12);
  backdrop-filter: blur(18px) saturate(165%);
}

.primary-button {
  padding: 11px 20px;
  color: white;
  border-color: color-mix(in srgb, var(--accent) 62%, rgba(255, 255, 255, 0.28));
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0)),
    linear-gradient(180deg, color-mix(in srgb, var(--accent) 84%, white), var(--accent));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 16px 34px color-mix(in srgb, var(--accent) 34%, transparent);
  backdrop-filter: blur(18px) saturate(165%);
}

.primary-button:hover,
.secondary-button:hover {
  transform: translateY(-1px);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.26),
    0 18px 36px rgba(16, 33, 63, 0.14);
}

.primary-button:focus-visible,
.secondary-button:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, white);
  outline-offset: 2px;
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

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.drawer-panel::-webkit-scrollbar {
  width: 10px;
}

.drawer-panel::-webkit-scrollbar-track {
  background: transparent;
}

.drawer-panel::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 30%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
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
