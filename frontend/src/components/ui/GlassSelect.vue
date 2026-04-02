<template>
  <div ref="rootRef" class="glass-select">
    <button
      ref="triggerRef"
      :id="triggerId"
      :aria-controls="open ? listboxId : undefined"
      :aria-label="label"
      :aria-expanded="open"
      aria-haspopup="listbox"
      class="glass-select__trigger"
      data-glass-select-trigger
      type="button"
      @click="toggleOpen"
      @keydown="handleTriggerKeydown"
    >
      <span class="glass-select__value">{{ selectedOption?.label ?? placeholder ?? "" }}</span>
      <span class="glass-select__chevron" aria-hidden="true"></span>
    </button>

    <Teleport to="body">
      <transition name="glass-select-fade">
        <div v-if="open" class="glass-select__popover" :style="popoverStyle">
        <ul
          :id="listboxId"
          :aria-labelledby="triggerId"
          class="glass-select__list"
          role="listbox"
        >
          <li v-for="(option, index) in options" :key="option.value">
            <button
              :data-glass-select-option="option.value"
              :aria-selected="modelValue === option.value"
              class="glass-select__option"
              :class="{
                'glass-select__option--active': highlightedIndex === index,
                'glass-select__option--selected': modelValue === option.value,
              }"
              role="option"
              type="button"
              @click="selectOption(option.value)"
              @pointermove="highlightedIndex = index"
            >
              {{ option.label }}
            </button>
          </li>
        </ul>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { Teleport, computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

type GlassSelectOption = {
  value: string;
  label: string;
};

const props = defineProps<{
  modelValue: string;
  options: GlassSelectOption[];
  label: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  (event: "update:modelValue", value: string): void;
}>();

const rootRef = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);
const open = ref(false);
const highlightedIndex = ref(0);
const popoverStyle = ref({
  top: "0px",
  left: "0px",
  width: "0px",
});
const triggerId = `glass-select-trigger-${Math.random().toString(36).slice(2, 10)}`;
const listboxId = `glass-select-listbox-${Math.random().toString(36).slice(2, 10)}`;

const selectedIndex = computed(() => props.options.findIndex((option) => option.value === props.modelValue));
const selectedOption = computed(() => props.options[selectedIndex.value] ?? null);

function syncHighlightToSelection() {
  highlightedIndex.value = selectedIndex.value >= 0 ? selectedIndex.value : 0;
}

function openMenu() {
  syncHighlightToSelection();
  open.value = true;
  updatePopoverPosition();
}

function closeMenu() {
  open.value = false;
}

function toggleOpen() {
  if (open.value) {
    closeMenu();
    return;
  }

  openMenu();
}

function selectOption(value: string) {
  emit("update:modelValue", value);
  closeMenu();
  nextTick(() => {
    triggerRef.value?.focus();
  });
}

function updatePopoverPosition() {
  const trigger = triggerRef.value;
  if (!trigger) {
    return;
  }

  const rect = trigger.getBoundingClientRect();
  popoverStyle.value = {
    top: `${rect.bottom + 10}px`,
    left: `${rect.left}px`,
    width: `${rect.width}px`,
  };
}

function moveHighlight(offset: number) {
  if (props.options.length === 0) {
    return;
  }

  const nextIndex = (highlightedIndex.value + offset + props.options.length) % props.options.length;
  highlightedIndex.value = nextIndex;
}

function handleTriggerKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      if (!open.value) {
        openMenu();
        moveHighlight(1);
        return;
      }
      moveHighlight(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      if (!open.value) {
        openMenu();
        moveHighlight(-1);
        return;
      }
      moveHighlight(-1);
      break;
    case "Enter":
    case " ":
      event.preventDefault();
      if (!open.value) {
        openMenu();
        return;
      }
      if (props.options[highlightedIndex.value]) {
        selectOption(props.options[highlightedIndex.value].value);
      }
      break;
    case "Escape":
      if (open.value) {
        event.preventDefault();
        closeMenu();
      }
      break;
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!open.value) {
    return;
  }

  const target = event.target;
  if (!(target instanceof Node)) {
    return;
  }

  if (rootRef.value?.contains(target)) {
    return;
  }

  closeMenu();
}

function handleViewportChange() {
  if (!open.value) {
    return;
  }

  updatePopoverPosition();
}

watch(
  () => props.modelValue,
  () => {
    if (!open.value) {
      syncHighlightToSelection();
    }
  },
  { immediate: true },
);

watch(
  () => props.options,
  () => {
    syncHighlightToSelection();
  },
  { deep: true },
);

watch(open, (isOpen) => {
  if (!isOpen) {
    return;
  }

  nextTick(() => {
    updatePopoverPosition();
  });
});

onMounted(() => {
  document.addEventListener("pointerdown", handleDocumentPointerDown);
  window.addEventListener("resize", handleViewportChange);
  window.addEventListener("scroll", handleViewportChange, true);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", handleDocumentPointerDown);
  window.removeEventListener("resize", handleViewportChange);
  window.removeEventListener("scroll", handleViewportChange, true);
});
</script>

<style scoped>
.glass-select {
  position: relative;
}

.glass-select__trigger {
  width: 100%;
  min-height: var(--control-height);
  padding: 0 42px 0 14px;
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
  backdrop-filter: blur(22px) saturate(165%);
  cursor: pointer;
  display: flex;
  align-items: center;
  text-align: left;
  transition:
    border-color 180ms ease,
    box-shadow 180ms ease,
    transform 180ms ease;
}

.glass-select__trigger:hover {
  border-color: color-mix(in srgb, var(--accent) 24%, var(--surface-border));
  transform: translateY(-1px);
}

.glass-select__trigger:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 45%, white);
  outline-offset: 2px;
}

.glass-select__value {
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.2;
  display: flex;
  align-items: center;
}

.glass-select__chevron {
  position: absolute;
  top: 50%;
  right: 14px;
  width: 8px;
  height: 8px;
  border-right: 2px solid color-mix(in srgb, var(--text) 72%, transparent);
  border-bottom: 2px solid color-mix(in srgb, var(--text) 72%, transparent);
  transform: translateY(-65%) rotate(45deg);
  transition: transform 180ms ease;
}

.glass-select__trigger[aria-expanded="true"] .glass-select__chevron {
  transform: translateY(-35%) rotate(-135deg);
}

.glass-select__popover {
  position: fixed;
  z-index: 200;
}

.glass-select__list {
  margin: 0;
  padding: 8px;
  list-style: none;
  border: 1px solid color-mix(in srgb, var(--surface-border) 86%, rgba(255, 255, 255, 0.18));
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.14)),
    color-mix(in srgb, var(--surface-strong) 94%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 20px 44px rgba(16, 33, 63, 0.16);
  backdrop-filter: blur(24px) saturate(170%);
  display: grid;
  gap: 6px;
}

.glass-select__option {
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  font-size: 0.88rem;
  font-weight: 600;
  text-align: left;
  transition:
    background-color 160ms ease,
    box-shadow 160ms ease,
    transform 160ms ease;
}

.glass-select__option:hover,
.glass-select__option--active {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.12));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.glass-select__option--selected {
  color: color-mix(in srgb, var(--accent) 72%, var(--text));
}

.glass-select__option:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 45%, white);
  outline-offset: 2px;
}

.glass-select-fade-enter-active,
.glass-select-fade-leave-active {
  transition: opacity 140ms ease, transform 140ms ease;
}

.glass-select-fade-enter-from,
.glass-select-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
