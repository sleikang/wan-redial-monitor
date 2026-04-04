<template>
  <header class="page-header">
    <div class="page-header__main">
      <p v-if="eyebrow" class="eyebrow page-header__eyebrow">
        {{ eyebrow }}
      </p>
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="subtitle" class="subtitle page-header__subtitle">
        {{ subtitle }}
      </p>
    </div>

    <div v-if="status" class="page-header__status">
      <div class="status-pill page-header__status-pill">
        <span class="status-pill__dot" aria-hidden="true"></span>
        {{ status }}
      </div>
    </div>

    <slot />
  </header>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
  status?: string;
}>();
</script>

<style scoped>
.page-header__title {
  font-size: clamp(1.38rem, 2.55vw, 2.1rem);
  line-height: 1.02;
  letter-spacing: -0.035em;
}

.page-header__subtitle {
  max-width: none;
}
</style>
