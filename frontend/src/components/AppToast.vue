<template>
  <transition name="app-toast-fade">
    <div v-if="feedback" class="app-toast" :class="`app-toast--${feedback.kind}`" role="status" aria-live="polite">
      <span class="app-toast__bubble"></span>
      <span class="app-toast__message">{{ feedback.message }}</span>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";

import { useAppStore } from "../stores/app";

const appStore = useAppStore();
const { feedback } = storeToRefs(appStore);
</script>

<style scoped>
.app-toast {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 300;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  max-width: min(360px, calc(100vw - 32px));
  padding: 14px 18px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--surface-border) 80%, rgba(255, 255, 255, 0.2));
  background:
    radial-gradient(circle at 18% 30%, rgba(255, 255, 255, 0.34), transparent 36%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.14)),
    color-mix(in srgb, var(--surface-strong) 92%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 20px 44px rgba(16, 33, 63, 0.16);
  backdrop-filter: blur(24px) saturate(170%);
}

.app-toast__bubble {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  flex: 0 0 auto;
}

.app-toast--success .app-toast__bubble {
  background: var(--success);
  box-shadow: 0 0 0 8px color-mix(in srgb, var(--success) 18%, transparent);
}

.app-toast--error .app-toast__bubble {
  background: #cf5b78;
  box-shadow: 0 0 0 8px color-mix(in srgb, #cf5b78 18%, transparent);
}

.app-toast__message {
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 700;
}

.app-toast-fade-enter-active,
.app-toast-fade-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.app-toast-fade-enter-from,
.app-toast-fade-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}
</style>
