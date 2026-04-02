# Form Density And Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make inputs, search fields, and glass selects share one visual scale while reorganizing WAN checks and logs filters into a tighter, more aligned layout.

**Architecture:** Keep the current Vue component structure, but tighten the form system around a shared control scale in `BaseField` and `GlassSelect`, then reorganize `ChecksEditor` into mixed-density rows that match field type. Finish by aligning the logs filter bar and validating that editing and filtering behavior still works.

**Tech Stack:** Vue 3, Vite, Vitest, Pinia, scoped component CSS

---

## File Structure

- `frontend/src/components/ui/BaseField.vue`
  - Shared field wrapper for labels, hints, errors, and `.field-control` sizing tokens.
- `frontend/src/components/ui/GlassSelect.vue`
  - Custom select control that must visually match single-line inputs.
- `frontend/src/components/forms/ChecksEditor.vue`
  - WAN check editing UI; needs the mixed-density layout rework.
- `frontend/src/components/forms/RecoveryEditor.vue`
  - May need spacing-only alignment if it diverges after the shared scale changes.
- `frontend/src/components/logs/LogFilters.vue`
  - Logs filter bar; needs aligned heights and denser layout.
- `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
  - Regression coverage for WAN editor behavior.
- `frontend/src/components/__tests__/LogFilters.spec.ts`
  - Regression coverage for logs filters.

### Task 1: Normalize The Shared Control Scale

**Files:**
- Modify: `frontend/src/components/ui/BaseField.vue`
- Modify: `frontend/src/components/ui/GlassSelect.vue`
- Test: `frontend/src/components/ui/__tests__/GlassSelect.spec.ts`

- [ ] **Step 1: Write the failing test expectation for the simplified select trigger structure**

Update `frontend/src/components/ui/__tests__/GlassSelect.spec.ts` so the test asserts the trigger shows only the selected value text and no internal duplicate field label node:

```ts
const trigger = wrapper.get('[data-glass-select-trigger]');
expect(trigger.text()).toContain("Redial");
expect(trigger.text()).not.toContain("Recovery action");
```

- [ ] **Step 2: Run test to verify it fails if the trigger still renders mixed label/value content**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts`
Expected: FAIL if the trigger text still includes the field label.

- [ ] **Step 3: Tighten the shared single-line control scale**

Update `frontend/src/components/ui/BaseField.vue` and `frontend/src/components/ui/GlassSelect.vue` so single-line controls share one size contract:

```css
.base-field :deep(.field-control) {
  min-height: 52px;
  padding: 0 16px;
  display: flex;
  align-items: center;
}

.glass-select__trigger {
  min-height: 52px;
  padding: 0 50px 0 16px;
  display: flex;
  align-items: center;
}
```

Also keep textarea styles separate so only single-line controls inherit the fixed height.

- [ ] **Step 4: Remove any duplicate internal select label rendering**

Keep `GlassSelect` accessible via `aria-label`, but render only the current value inside the trigger:

```vue
<button :aria-label="label" class="glass-select__trigger" type="button">
  <span class="glass-select__value">{{ selectedOption?.label ?? placeholder ?? "" }}</span>
</button>
```

- [ ] **Step 5: Run the focused tests**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/ui/BaseField.vue frontend/src/components/ui/GlassSelect.vue frontend/src/components/ui/__tests__/GlassSelect.spec.ts
git commit -m "fix: unify form control sizing"
```

### Task 2: Reorganize WAN Checks Into Mixed-Density Rows

**Files:**
- Modify: `frontend/src/components/forms/ChecksEditor.vue`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Add a focused regression assertion for WAN editor structure**

Extend `frontend/src/components/__tests__/WanEditorDrawer.spec.ts` to verify the checks editor still updates values after the layout refactor:

```ts
expect(wrapper.findComponent({ name: "ChecksEditor" }).exists()).toBe(true);
```

Then keep one interaction assertion around an edited WAN field so the refactor stays behavior-safe.

- [ ] **Step 2: Run the WAN editor test to confirm the baseline**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`
Expected: PASS before layout changes.

- [ ] **Step 3: Replace the generic check grid with content-aware rows**

Refactor `frontend/src/components/forms/ChecksEditor.vue` so each check card uses separate layout groups instead of one shared two-column grid for everything:

```vue
<div class="check-card__short-row">
  <!-- type / timeout / mode / allowed status -->
</div>

<div class="check-card__toggle-row">
  <!-- enabled / ipv4 only -->
</div>

<div class="check-card__long-row">
  <!-- targets / urls / patterns -->
</div>
```

Use the per-check-type layout from the spec:

- `ping`: type + timeout, then enabled toggle, then targets
- `http`: type + timeout, then enabled + allowed status codes, then URLs
- `ip_regex`: type + mode, then enabled + IPv4-only, then patterns

- [ ] **Step 4: Convert toggle fields into dedicated control rows**

Render boolean fields as compact glass rows instead of leaving them in the same visual style as text inputs:

```vue
<div class="check-card__toggle-row">
  <label class="toggle-field">
    <input type="checkbox" ... />
    <span>{{ t(resolvedLocale, "checks.enabled") }}</span>
  </label>
</div>
```

Style the row so toggles align with the field grid and do not float awkwardly beside textareas.

- [ ] **Step 5: Tighten card spacing and alignment**

Reduce padding and gaps in `ChecksEditor.vue` to the shared `12 / 16 / 20` rhythm:

```css
.check-card {
  gap: 14px;
  padding: 14px;
}

.check-card__short-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
```

Keep mobile behavior by collapsing these rows to one column below the existing breakpoint.

- [ ] **Step 6: Run the WAN editor regression test**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add frontend/src/components/forms/ChecksEditor.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "fix: tighten WAN checks layout"
```

### Task 3: Align Logs Filters And Related Card Density

**Files:**
- Modify: `frontend/src/components/logs/LogFilters.vue`
- Modify: `frontend/src/components/forms/RecoveryEditor.vue`
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Test: `frontend/src/components/__tests__/LogFilters.spec.ts`

- [ ] **Step 1: Capture the logs filter interaction baseline**

Run the existing logs filter regression before editing layout:

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts`
Expected: PASS

- [ ] **Step 2: Align the logs filter bar to the shared control scale**

Update `frontend/src/components/logs/LogFilters.vue` so search, selects, and clear button use one baseline and tighter spacing:

```css
.log-filters__controls {
  grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr)) auto;
  gap: 12px;
  align-items: end;
}

.log-filters__input,
.log-filters__clear {
  min-height: 52px;
}
```

- [ ] **Step 3: Tighten neighboring form/card spacing for consistency**

Adjust spacing-only styles in `frontend/src/components/forms/RecoveryEditor.vue` and `frontend/src/components/WanEditorDrawer.vue` so headers, summaries, field groups, and footer actions follow the same denser rhythm without changing behavior:

```css
.editor-section {
  gap: 14px;
}

.drawer-panel__body {
  gap: 16px;
}
```

- [ ] **Step 4: Re-run the logs filter regression**

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/logs/LogFilters.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/__tests__/LogFilters.spec.ts
git commit -m "fix: align dense console forms"
```

### Task 4: Final Frontend Verification

**Files:**
- Verify only: `frontend/src/components/ui/BaseField.vue`
- Verify only: `frontend/src/components/ui/GlassSelect.vue`
- Verify only: `frontend/src/components/forms/ChecksEditor.vue`
- Verify only: `frontend/src/components/forms/RecoveryEditor.vue`
- Verify only: `frontend/src/components/logs/LogFilters.vue`
- Verify only: `frontend/src/components/WanEditorDrawer.vue`

- [ ] **Step 1: Run targeted regression coverage**

Run: `npm test -- src/components/ui/__tests__/GlassSelect.spec.ts src/components/__tests__/WanEditorDrawer.spec.ts src/components/__tests__/LogFilters.spec.ts`
Expected: PASS

- [ ] **Step 2: Run the full frontend test suite**

Run: `npm test`
Expected: PASS

- [ ] **Step 3: Run typecheck**

Run: `npm run typecheck`
Expected: PASS

- [ ] **Step 4: Run production build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 5: Commit any remaining verification-driven adjustments**

```bash
git add frontend/src/components/ui/BaseField.vue frontend/src/components/ui/GlassSelect.vue frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/logs/LogFilters.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/ui/__tests__/GlassSelect.spec.ts frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/components/__tests__/LogFilters.spec.ts
git commit -m "test: verify dense form layout refresh"
```
