# Console UI Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clean up the routed frontend console so the monitor page is view-only, the page header is visually calmer, navigation layering no longer gets hover bleed, and the WAN editor matches the glass UI language.

**Architecture:** Keep the existing Vue 3 + Pinia + routed console structure. Apply a narrow UI/interaction polish pass across the monitor surface, shared layout styles, and WAN editor presentation without changing backend APIs or settings persistence behavior.

**Tech Stack:** Vue 3, TypeScript, Pinia, Vitest, Vite, scoped CSS

---

## File Structure

### Existing files to modify

- `frontend/src/views/MonitorView.vue`
  - Keep monitor as a read-only route and ensure no editing UI is mounted there.
- `frontend/src/components/monitor/MonitorOverview.vue`
  - Remove drawer mounting and edit interactions from the monitor workspace.
- `frontend/src/components/WanCard.vue`
  - Support a view-only card mode without the edit button.
- `frontend/src/components/WanEditorDrawer.vue`
  - Remove the top close button and refresh field/button/input styling.
- `frontend/src/styles.css`
  - Reduce header title scale and fix route/nav layering spill.
- `frontend/src/App.spec.ts`
  - Cover monitor route behavior after edit-removal.
- `frontend/src/views/__tests__/app-routing.spec.ts`
  - Keep route shell assertions green after header/layout polish.

### Existing files likely to modify for style consistency

- `frontend/src/components/forms/ChecksEditor.vue`
- `frontend/src/components/forms/RecoveryEditor.vue`
- `frontend/src/components/ui/BaseField.vue`

These only change if the current WAN editor uses them directly for multiline controls and they need styling hooks for glass textareas/scrollbars.

### Runtime assumptions

- Settings remains the only place where WAN editing is allowed.
- No backend endpoints or store payload formats need to change.
- Existing unrelated local changes in `Dockerfile`, `backend/src/wan_monitor/app.py`, and `backend/tests/test_api.py` remain out of scope.

---

### Task 1: Remove Monitor-Page Editing UI

**Files:**
- Modify: `frontend/src/components/WanCard.vue`
- Modify: `frontend/src/components/monitor/MonitorOverview.vue`
- Modify: `frontend/src/views/MonitorView.vue`
- Test: `frontend/src/App.spec.ts`

- [ ] **Step 1: Write the failing monitor behavior test**

```ts
test("renders the monitor route without edit actions or the WAN editor drawer", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
    },
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
      },
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
        current_ip: "192.0.2.10",
        consecutive_failures: 0,
        last_result: "ok",
        running: true,
      },
    ],
  });

  router.push("/monitor");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  expect(wrapper.text()).not.toContain(t("zh-CN", "wan.card.edit"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "drawer.eyebrow"));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/App.spec.ts`  
Expected: FAIL because monitor cards still expose edit UI and mount the drawer.

- [ ] **Step 3: Implement view-only monitor cards**

```vue
<!-- frontend/src/components/WanCard.vue -->
<script setup lang="ts">
const props = defineProps<{
  wan: WanConfig;
  selected?: boolean;
  compact?: boolean;
  editable?: boolean;
}>();
</script>

<template>
  <article class="wan-card" :class="[`wan-card--${tone}`, { 'wan-card--compact': compact }]">
    <header class="wan-card__header">
      <div>
        <p class="wan-card__eyebrow">{{ t(resolvedLocale, "wan.card.eyebrow") }}</p>
        <h2>{{ wan.display_name }}</h2>
      </div>
      <button v-if="editable" class="wan-card__button" type="button" @click="emit('edit')">
        {{ t(resolvedLocale, "wan.card.edit") }}
      </button>
    </header>
  </article>
</template>
```

```vue
<!-- frontend/src/components/monitor/MonitorOverview.vue -->
<template>
  <section class="monitor-overview" aria-label="Monitor overview">
    <div class="monitor-overview__grid">
      <WanCard
        v-for="wan in wans"
        :key="wan.id"
        :wan="wan"
        :editable="false"
        compact
      />
    </div>

    <EventStream :items="events" compact />
  </section>
</template>
```

- [ ] **Step 4: Verify monitor behavior passes**

Run: `npm test -- src/App.spec.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/WanCard.vue frontend/src/components/monitor/MonitorOverview.vue frontend/src/views/MonitorView.vue frontend/src/App.spec.ts
git commit -m "fix: keep monitor page view only"
```

### Task 2: Rebalance Header Typography And Content Layering

**Files:**
- Modify: `frontend/src/styles.css`
- Test: `frontend/src/views/__tests__/app-routing.spec.ts`

- [ ] **Step 1: Add a route-shell regression assertion**

```ts
it("keeps the route shell structure intact on the monitor page", async () => {
  router.push("/monitor");
  await flushPromises();

  const wrapper = mount(App, {
    global: {
      plugins: [createPinia(), router],
    },
  });

  await flushPromises();

  expect(wrapper.find(".app-shell__nav").exists()).toBe(true);
  expect(wrapper.find(".route-view").exists()).toBe(true);
  expect(wrapper.find(".page-header").exists()).toBe(true);
});
```

- [ ] **Step 2: Run test to verify the baseline still executes**

Run: `npm test -- src/views/__tests__/app-routing.spec.ts`  
Expected: PASS or stable baseline before style-only changes.

- [ ] **Step 3: Reduce title scale and isolate content glow**

```css
/* frontend/src/styles.css */
.app-shell__nav {
  position: sticky;
  top: 24px;
  z-index: 3;
}

.app-shell__content {
  position: relative;
  z-index: 1;
}

.route-view {
  isolation: isolate;
  overflow: hidden;
}

.route-view::after {
  inset: auto -6% -18% auto;
  width: 220px;
  height: 220px;
}

h1 {
  font-size: clamp(2rem, 4.4vw, 3.4rem);
  line-height: 1.02;
  letter-spacing: -0.04em;
}

.subtitle {
  font-size: clamp(0.98rem, 1.35vw, 1.12rem);
}
```

- [ ] **Step 4: Verify route tests and build**

Run: `npm test -- src/views/__tests__/app-routing.spec.ts`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles.css frontend/src/views/__tests__/app-routing.spec.ts
git commit -m "fix: polish console header and layering"
```

### Task 3: Refresh WAN Editor Buttons And Inputs

**Files:**
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Modify: `frontend/src/components/forms/ChecksEditor.vue`
- Modify: `frontend/src/components/forms/RecoveryEditor.vue`
- Modify: `frontend/src/components/ui/BaseField.vue`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Write the failing editor presentation test**

```ts
test("renders the inline WAN editor without the top close button and keeps save actions visible", async () => {
  const wrapper = mount(WanEditorDrawer, {
    props: {
      open: true,
      inline: true,
      wan: createWan(),
      saving: false,
    },
  });

  expect(wrapper.text()).not.toContain("关闭");
  expect(wrapper.text()).toContain("取消");
  expect(wrapper.text()).toContain("保存");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: FAIL because the close button is still rendered.

- [ ] **Step 3: Remove the top close button and apply glass form controls**

```vue
<!-- frontend/src/components/WanEditorDrawer.vue -->
<header class="drawer-panel__header">
  <div>
    <p class="drawer-panel__eyebrow">{{ t(resolvedLocale, "drawer.eyebrow") }}</p>
    <h2>{{ draft.value?.display_name ?? "" }}</h2>
  </div>
</header>

<footer class="drawer-panel__footer">
  <button class="secondary-button secondary-button--glass" type="button" @click="emit('close')">
    {{ t(resolvedLocale, "drawer.cancel") }}
  </button>
  <button class="primary-button primary-button--glass" type="submit">
    {{ props.saving ? t(resolvedLocale, "drawer.saving") : t(resolvedLocale, "drawer.save") }}
  </button>
</footer>
```

```css
.field-control {
  width: 100%;
  border: 1px solid color-mix(in srgb, var(--surface-border) 88%, white);
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.14));
  color: var(--text);
  padding: 13px 15px;
  backdrop-filter: blur(16px) saturate(150%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.field-control:focus {
  border-color: color-mix(in srgb, var(--accent) 55%, var(--surface-border));
  box-shadow:
    0 0 0 4px color-mix(in srgb, var(--accent) 14%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  outline: none;
}

.field-control--multiline,
textarea.field-control {
  min-height: 132px;
  resize: vertical;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 45%, transparent) transparent;
}

textarea.field-control::-webkit-scrollbar {
  width: 10px;
}

textarea.field-control::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 44%, rgba(255, 255, 255, 0.2));
  border: 2px solid transparent;
  background-clip: padding-box;
}
```

- [ ] **Step 4: Verify editor tests**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/WanEditorDrawer.vue frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/ui/BaseField.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "fix: restyle WAN editor controls"
```

### Task 4: Run Final Frontend Verification For The Polish Pass

**Files:**
- Verify current staged frontend files only

- [ ] **Step 1: Run focused regression tests**

Run: `npm test -- src/App.spec.ts src/components/__tests__/WanEditorDrawer.spec.ts src/views/__tests__/app-routing.spec.ts`  
Expected: PASS

- [ ] **Step 2: Run full frontend validation**

Run: `npm test`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 3: Commit any final polish adjustments**

```bash
git add frontend/src/views/MonitorView.vue frontend/src/components/monitor/MonitorOverview.vue frontend/src/components/WanCard.vue frontend/src/components/WanEditorDrawer.vue frontend/src/styles.css frontend/src/views/__tests__/app-routing.spec.ts frontend/src/App.spec.ts frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/ui/BaseField.vue
git commit -m "fix: polish console monitor and editor UI"
```

## Self-Review

### Spec coverage

- Monitor page becomes view-only
  - Covered by Task 1.
- Page title becomes calmer
  - Covered by Task 2.
- Navigation rail no longer gets hover/glow bleed
  - Covered by Task 2.
- WAN editor removes top close button and adopts glass controls
  - Covered by Task 3.
- Verify no regressions in monitor/settings routing and editor behavior
  - Covered by Task 4.

### Placeholder scan

- No `TODO`, `TBD`, or implied “style later” placeholders remain.
- Each task names exact files and exact commands.
- Each code-changing task includes concrete code snippets or CSS contracts.

### Type consistency

- `editable?: boolean` on `WanCard` is introduced once and reused consistently.
- `ensureDashboardLoaded()` behavior stays unchanged; this plan does not rename store APIs.
- `field-control` remains the shared class for text/number/textarea controls.
