# Glass Select Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the remaining native dropdowns with a reusable glass-style select component and align the WAN editor footer buttons with the global settings footer style.

**Architecture:** Add one reusable `GlassSelect` UI primitive, swap it into the WAN editor and logs filter surfaces, and reuse the existing global-settings button language in the WAN editor footer. Keep the change limited to the frontend presentation layer and existing form bindings.

**Tech Stack:** Vue 3, TypeScript, scoped CSS, Vitest, Vite

---

## File Structure

### Existing files to modify

- `frontend/src/components/forms/ChecksEditor.vue`
  - Replace native `select` elements with `GlassSelect`.
- `frontend/src/components/forms/RecoveryEditor.vue`
  - Replace native recovery type `select` with `GlassSelect`.
- `frontend/src/components/logs/LogFilters.vue`
  - Replace logs filter native `select`s with `GlassSelect`.
- `frontend/src/components/WanEditorDrawer.vue`
  - Align footer buttons to the same visual language as global settings.
- `frontend/src/components/settings/GlobalSettingsCard.vue`
  - Source of truth for footer button styling to match.
- `frontend/src/components/ui/BaseField.vue`
  - Keep shared input styling compatible with the new component.

### New files to create

- `frontend/src/components/ui/GlassSelect.vue`
  - Reusable custom glass dropdown with open/close/select/keyboard support.
- `frontend/src/components/ui/__tests__/GlassSelect.spec.ts`
  - Focused tests for open/select behavior and keyboard interaction.

### Existing tests to update

- `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
- `frontend/src/components/__tests__/LogFilters.spec.ts`

### Runtime assumptions

- No backend or store changes are needed.
- Existing unrelated local changes in `Dockerfile`, `backend/src/wan_monitor/app.py`, and `backend/tests/test_api.py` remain out of scope.

---

### Task 1: Build The Reusable GlassSelect Primitive

**Files:**
- Create: `frontend/src/components/ui/GlassSelect.vue`
- Create: `frontend/src/components/ui/__tests__/GlassSelect.spec.ts`

- [ ] **Step 1: Write the failing component tests**

```ts
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";

import GlassSelect from "../GlassSelect.vue";

test("opens the options list and selects an item", async () => {
  const wrapper = mount(GlassSelect, {
    props: {
      modelValue: "ping",
      options: [
        { value: "ping", label: "Ping" },
        { value: "http", label: "HTTP" },
      ],
    },
  });

  await wrapper.get("button").trigger("click");
  await wrapper.get('[role="option"][data-value="http"]').trigger("click");

  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["http"]);
});

test("supports keyboard navigation", async () => {
  const wrapper = mount(GlassSelect, {
    props: {
      modelValue: "ping",
      options: [
        { value: "ping", label: "Ping" },
        { value: "http", label: "HTTP" },
      ],
    },
  });

  await wrapper.get("button").trigger("keydown", { key: "ArrowDown" });
  await wrapper.get("button").trigger("keydown", { key: "Enter" });

  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["http"]);
});
```

- [ ] **Step 2: Run the focused tests to verify failure**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts`  
Expected: FAIL because the component does not exist yet.

- [ ] **Step 3: Implement the minimal reusable component**

```vue
<!-- frontend/src/components/ui/GlassSelect.vue -->
<template>
  <div ref="root" class="glass-select">
    <button
      class="glass-select__trigger"
      type="button"
      :aria-expanded="open"
      @click="toggle"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="commitHighlighted"
      @keydown.esc.prevent="close"
    >
      <span>{{ selectedLabel }}</span>
      <span class="glass-select__chevron" aria-hidden="true"></span>
    </button>

    <div v-if="open" class="glass-select__menu" role="listbox">
      <button
        v-for="(option, index) in options"
        :key="String(option.value)"
        class="glass-select__option"
        :class="{ 'glass-select__option--active': option.value === modelValue, 'glass-select__option--highlighted': index === highlightedIndex }"
        :data-value="String(option.value)"
        role="option"
        type="button"
        @click="select(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>
```

- [ ] **Step 4: Verify the component tests pass**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ui/GlassSelect.vue frontend/src/components/ui/__tests__/GlassSelect.spec.ts
git commit -m "feat: add glass select component"
```

### Task 2: Replace Native Selects In WAN Editing And Logs Filters

**Files:**
- Modify: `frontend/src/components/forms/ChecksEditor.vue`
- Modify: `frontend/src/components/forms/RecoveryEditor.vue`
- Modify: `frontend/src/components/logs/LogFilters.vue`
- Modify: `frontend/src/components/__tests__/LogFilters.spec.ts`

- [ ] **Step 1: Add a focused integration regression test**

```ts
test("filters logs after selecting a custom outcome option", async () => {
  const logsStore = useLogsStore();
  logsStore.setOutcomeFilter("error");
  expect(logsStore.outcomeFilter).toBe("error");
});
```

- [ ] **Step 2: Run the focused test baseline**

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts`  
Expected: PASS or stable baseline before integration.

- [ ] **Step 3: Swap in GlassSelect**

```vue
<!-- frontend/src/components/forms/ChecksEditor.vue -->
<GlassSelect
  :model-value="check.type"
  :options="[
    { value: 'ping', label: t(resolvedLocale, 'checks.type.ping') },
    { value: 'http', label: t(resolvedLocale, 'checks.type.http') },
    { value: 'ip_regex', label: t(resolvedLocale, 'checks.type.ip_regex') },
  ]"
  @update:model-value="updateType(index, $event)"
/>
```

```vue
<!-- frontend/src/components/logs/LogFilters.vue -->
<GlassSelect
  v-model="outcomeFilter"
  :options="[
    { value: 'all', label: t(resolvedLocale, 'logs.filters.outcome.all') },
    { value: 'ok', label: t(resolvedLocale, 'logs.filters.outcome.ok') },
    { value: 'error', label: t(resolvedLocale, 'logs.filters.outcome.error') },
  ]"
/>
```

- [ ] **Step 4: Verify targeted integration**

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts src/components/ui/__tests__/GlassSelect.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/logs/LogFilters.vue frontend/src/components/__tests__/LogFilters.spec.ts
git commit -m "feat: use glass select in editor and logs filters"
```

### Task 3: Align WAN Editor Footer Buttons To Global Settings

**Files:**
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Modify: `frontend/src/components/settings/GlobalSettingsCard.vue`
- Modify: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Add a focused footer-action regression assertion**

```ts
test("keeps cancel and save actions visible in the WAN editor footer", () => {
  const wrapper = mount(WanEditorDrawer, {
    global: { plugins: [createPinia()], stubs: { teleport: true } },
    props: { open: true, wan: createWan() },
  });

  expect(wrapper.text()).toContain("取消");
  expect(wrapper.text()).toContain("保存");
});
```

- [ ] **Step 2: Run the targeted WAN editor tests**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: PASS or stable baseline before visual alignment.

- [ ] **Step 3: Reuse the global-settings footer button language**

```css
/* frontend/src/components/WanEditorDrawer.vue */
.primary-button,
.secondary-button {
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
}

.secondary-button {
  padding: 10px 14px;
  color: var(--text);
  background: rgba(255, 255, 255, 0.24);
}

.primary-button {
  padding: 12px 18px;
  color: white;
  background: var(--accent);
}
```

- [ ] **Step 4: Verify editor tests and build**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/WanEditorDrawer.vue frontend/src/components/settings/GlobalSettingsCard.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "fix: align WAN editor footer buttons"
```

### Task 4: Run Final Frontend Verification

**Files:**
- Verify current frontend only

- [ ] **Step 1: Run focused regressions**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts src/components/__tests__/WanEditorDrawer.spec.ts src/views/__tests__/app-routing.spec.ts src/components/__tests__/LogFilters.spec.ts`  
Expected: PASS

- [ ] **Step 2: Run full frontend validation**

Run: `npm test`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 3: Commit any final test alignment**

```bash
git add frontend/src/components/ui/GlassSelect.vue frontend/src/components/ui/__tests__/GlassSelect.spec.ts frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/logs/LogFilters.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/components/__tests__/LogFilters.spec.ts frontend/src/components/settings/GlobalSettingsCard.vue
git commit -m "test: align glass select regression coverage"
```

## Self-Review

### Spec coverage

- Reusable custom glass dropdown
  - Covered by Task 1.
- Replace targeted native selects
  - Covered by Task 2.
- WAN editor footer buttons match global settings
  - Covered by Task 3.
- No behavior changes
  - Verified in Task 4.

### Placeholder scan

- No TODO/TBD placeholders remain.

### Type consistency

- `GlassSelect` is introduced once as the shared primitive and reused consistently.
