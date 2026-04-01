<template>
  <main class="app-shell">
    <div class="ambient ambient--one"></div>
    <div class="ambient ambient--two"></div>

    <section class="hero-card dashboard-shell" aria-label="WAN Monitor dashboard">
      <header class="dashboard-shell__header">
        <div>
          <p class="eyebrow">OpenWrt control plane</p>
          <h1>WAN Monitor</h1>
        </div>
        <div class="status-pill">
          <span class="status-pill__dot" aria-hidden="true"></span>
          Ready
        </div>
      </header>

      <p class="subtitle">
        Monitor connectivity, inspect recovery events, and keep every WAN in view from a calm,
        glassy command surface.
      </p>

      <section class="dashboard-grid" aria-label="Dashboard summary">
        <article class="metric-card">
          <p class="metric-card__label">Active WANs</p>
          <strong class="metric-card__value">02</strong>
          <span class="metric-card__hint">Monitored independently</span>
        </article>

        <article class="metric-card">
          <p class="metric-card__label">Recovery mode</p>
          <strong class="metric-card__value">Adaptive</strong>
          <span class="metric-card__hint">Glassy shell ready for live state</span>
        </article>

        <article class="metric-card metric-card--accent">
          <p class="metric-card__label">Status stream</p>
          <strong class="metric-card__value">Live</strong>
          <span class="metric-card__hint">Responsive to light and dark themes</span>
        </article>
      </section>
    </section>
  </main>
</template>
