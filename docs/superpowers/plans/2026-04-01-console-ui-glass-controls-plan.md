# Console UI Glass Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the remaining glass-control polish by upgrading footer buttons, select controls, and low-contrast placeholder text without changing behavior.

**Architecture:** Reuse the existing `field-control` and drawer button styling hooks. Keep the work limited to presentation-layer CSS and any minimal tests needed to lock the drawer contract.

**Tech Stack:** Vue 3, scoped CSS, Vitest, Vite

---

## File Structure

### Existing files to modify

- `frontend/src/components/ui/BaseField.vue`
- `frontend/src/components/WanEditorDrawer.vue`
- `frontend/src/components/forms/ChecksEditor.vue`
- `frontend/src/components/forms/RecoveryEditor.vue`
- `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

### Runtime assumptions

- No store or backend changes are needed.
- Existing unrelated local changes in `Dockerfile`, `backend/src/wan_monitor/app.py`, and `backend/tests/test_api.py` remain out of scope.

---

### Task 1: Strengthen Glass Styling For Buttons, Selects, And Placeholders

**Files:**
- Modify: `frontend/src/components/ui/BaseField.vue`
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Modify: `frontend/src/components/forms/ChecksEditor.vue`
- Modify: `frontend/src/components/forms/RecoveryEditor.vue`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Add a small drawer rendering assertion if needed**

```ts
test("keeps footer actions visible after the glass control polish", () => {
  const wrapper = mount(WanEditorDrawer, {
    global: { plugins: [createPinia()], stubs: { teleport: true } },
    props: { open: true, wan: createWan() },
  });

  expect(wrapper.text()).toContain("取消");
  expect(wrapper.text()).toContain("保存");
});
```

- [ ] **Step 2: Run the targeted test baseline**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: PASS or stable baseline before style-only changes.

- [ ] **Step 3: Apply the glass-control polish**

```css
/* frontend/src/components/ui/BaseField.vue */
.base-field :deep(.field-control::placeholder) {
  color: color-mix(in srgb, var(--text) 52%, transparent);
}

.base-field :deep(select.field-control) {
  border-color: color-mix(in srgb, var(--surface-border) 92%, rgba(255, 255, 255, 0.18));
  background-image:
    linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.14)),
    linear-gradient(45deg, transparent 50%, var(--text) 50%),
    linear-gradient(135deg, var(--text) 50%, transparent 50%);
}
```

```css
/* frontend/src/components/WanEditorDrawer.vue */
.secondary-button,
.primary-button {
  backdrop-filter: blur(18px) saturate(160%);
}

.secondary-button {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(255, 255, 255, 0.16));
}

.primary-button {
  border-color: color-mix(in srgb, var(--accent) 55%, rgba(255, 255, 255, 0.2));
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0)),
    linear-gradient(180deg, color-mix(in srgb, var(--accent) 88%, white), var(--accent));
}
```

- [ ] **Step 4: Run focused verification**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ui/BaseField.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "fix: refine glass controls"
```

### Task 2: Run Final Frontend Verification

**Files:**
- Verify current frontend only

- [ ] **Step 1: Run full frontend tests**

Run: `npm test`  
Expected: PASS

- [ ] **Step 2: Run typecheck and build**

Run: `npm run typecheck`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 3: Commit any final test alignment**

```bash
git add frontend/src/components/ui/BaseField.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "test: align glass control polish coverage"
```

## Self-Review

### Spec coverage

- Footer buttons feel more glass-like
  - Covered by Task 1.
- Select dropdowns use unified glass style
  - Covered by Task 1.
- Logs search placeholder readability improves
  - Covered by Task 1 via shared placeholder styling.
- No behavior changes
  - Verified in Task 2.

### Placeholder scan

- No unfinished placeholders remain.

### Type consistency

- All changes stay inside existing `field-control` / drawer button styling hooks.
