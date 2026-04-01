<template>
  <header class="dashboard-shell__header">
    <div class="system-header__intro">
      <p class="eyebrow">OpenWrt control plane</p>
      <h1>{{ title }}</h1>
      <p class="subtitle">
        {{ subtitle }}
      </p>
    </div>

    <div class="system-header__status">
      <div class="status-pill">
        <span class="status-pill__dot" aria-hidden="true"></span>
        {{ connectionState }}
      </div>
      <p v-if="error" class="system-header__error">{{ error }}</p>
    </div>
  </header>

  <section class="dashboard-grid system-header__metrics" aria-label="Dashboard summary">
    <article class="metric-card">
      <p class="metric-card__label">Active WANs</p>
      <strong class="metric-card__value">{{ wanCount.toString().padStart(2, "0") }}</strong>
      <span class="metric-card__hint">{{ activeWanCount }} currently healthy</span>
    </article>

    <article class="metric-card">
      <p class="metric-card__label">Recovery mode</p>
      <strong class="metric-card__value">Adaptive</strong>
      <span class="metric-card__hint">Optimistic updates and realtime events</span>
    </article>

    <article class="metric-card metric-card--accent">
      <p class="metric-card__label">Status stream</p>
      <strong class="metric-card__value">{{ eventCount.toString().padStart(2, "0") }}</strong>
      <span class="metric-card__hint">Recent events kept in memory</span>
    </article>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  subtitle: string;
  connectionState: string;
  wanCount: number;
  activeWanCount: number;
  eventCount: number;
  error?: string | null;
}>();
</script>

<style scoped>
.system-header__intro,
.system-header__status {
  position: relative;
  z-index: 1;
}

.system-header__status {
  display: grid;
  justify-items: end;
  gap: 10px;
}

.system-header__error {
  margin: 0;
  padding: 10px 12px;
  border-radius: 14px;
  background: color-mix(in srgb, #c94b69 16%, transparent);
  color: #b83d5d;
  font-size: 0.88rem;
  max-width: 24rem;
}

@media (max-width: 720px) {
  .system-header__status {
    justify-items: start;
  }
}
</style>
