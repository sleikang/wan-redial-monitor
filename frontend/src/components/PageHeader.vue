<template>
  <header class="page-header">
    <p v-if="eyebrow" class="page-header__eyebrow">
      {{ eyebrow }}
    </p>
    <h1 class="page-header__title">{{ title }}</h1>
    <p v-if="subtitle" class="page-header__subtitle">
      {{ subtitle }}
    </p>
    <slot />
  </header>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  subtitle?: string;
  eyebrow?: string;
}>();
</script>
