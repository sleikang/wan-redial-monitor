# Event Pagination, Recovery History, And Config Compatibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add buffered recovery-attempt history to WAN cards, replace full-buffer event loading with paginated `/api/events`, record executed recovery commands in events, and make config upgrades auto-repair into a single tested YAML template.

**Architecture:** Keep the in-memory event buffer as the single recent-history source, derive per-WAN recovery-attempt counts from buffered `recovery_started` events, and expose them through `/api/status`. Normalize configs on load so old or malformed structures are repaired and written back, collapse duplicate example configs into one canonical template, and update the frontend logs flow to load paged history while showing accurate loaded-vs-buffered totals and full recovery command details.

**Tech Stack:** Python 3.12, Sanic, PyYAML, Pinia, Vue 3, TypeScript, Vitest, pytest.

---

## File Map

### Backend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
  Add `limit` / `cursor` handling on `/api/events` and preserve full recovery command data in manual actions.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
  Add paginated event serialization and recovery-attempt aggregation into WAN status payloads.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/store.py`
  Normalize legacy or malformed config structures on load and write repaired files back to disk.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
  Provide reusable default config data and helpers for normalization when needed.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/worker.py`
  Include `commands` when publishing automatic recovery events.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/config/config.example.yaml`
  Keep one canonical example config with the current schema.
- Delete: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/config.example.yaml`
  Remove the duplicate template.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/Dockerfile`
  Update bootstrap logic if it still depends on the removed duplicate template.

### Backend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`
  Cover paginated event reads, status-level recovery-attempt counts, and command-bearing recovery events.
- Create or Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_config_store.py`
  Cover load-time config normalization and rewrite behavior.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_config_system_connection.py`
  Cover old-config compatibility for new global sections.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_worker.py`
  Verify automatic recovery events include concrete commands.
- Create or Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_example_config.py`
  Verify the single example config parses with the current schema.

### Frontend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
  Add paginated event response types, `recovery_attempts_in_window`, and command-bearing event detail shape.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
  Keep paginated `fetchEvents` and confirm full-config save payload shape.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
  Store paged history state, cursor state, append/prepend logic, loaded-vs-buffered counters, and full-config save shape.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/logs.ts`
  Keep filters working against paged event state.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/WanCard.vue`
  Render `recovery_attempts_in_window`.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
  Add infinite scroll and loaded-vs-buffered summary.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/eventMessage.ts`
  Support richer event text/detail when commands are present.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`

### Frontend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/__tests__/LogList.spec.ts`
- Create or Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/settings/__tests__/GlobalSettingsCard.spec.ts`
  Verify global settings save emits a valid full config object.

---

### Task 1: Lock Down Config Compatibility And Example Template

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/store.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/config/config.example.yaml`
- Delete: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/config.example.yaml`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_config_store.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_example_config.py`

- [ ] **Step 1: Write the failing normalization and example-config tests**
- [ ] **Step 2: Run the tests and verify they fail for missing legacy repair and duplicate-template assumptions**
- [ ] **Step 3: Implement config normalization, startup rewrite behavior, and the single canonical example config**
- [ ] **Step 4: Run the focused tests and verify they pass**
- [ ] **Step 5: Commit**

### Task 2: Preserve Valid Full-Object Global Config Saves

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/settings/GlobalSettingsCard.vue`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/settings/__tests__/GlobalSettingsCard.spec.ts`

- [ ] **Step 1: Write the failing save-shape test**
- [ ] **Step 2: Run the test and verify it fails**
- [ ] **Step 3: Implement the minimal save-shape fix so global settings always emit a valid full config object**
- [ ] **Step 4: Run the focused test and verify it passes**
- [ ] **Step 5: Commit**

### Task 3: Add Backend Event Pagination And Recovery Totals

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`

- [ ] **Step 1: Write the failing pagination and recovery-total tests**
- [ ] **Step 2: Run the tests and verify they fail**
- [ ] **Step 3: Implement paginated event serialization and status aggregation**
- [ ] **Step 4: Run the focused tests and verify they pass**
- [ ] **Step 5: Commit**

### Task 4: Record Full Recovery Commands In Event History

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/worker.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_worker.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`

- [ ] **Step 1: Write the failing tests for automatic and manual recovery events carrying `commands`**
- [ ] **Step 2: Run the tests and verify they fail**
- [ ] **Step 3: Implement command-bearing recovery events for both paths**
- [ ] **Step 4: Run the focused tests and verify they pass**
- [ ] **Step 5: Commit**

### Task 5: Reshape Frontend Event Loading And Counters

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/logs.ts`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing store tests for paged loading, live event prepending, and loaded-vs-buffered totals**
- [ ] **Step 2: Run the tests and verify they fail**
- [ ] **Step 3: Implement the paged store state, dedupe logic, and accurate total semantics**
- [ ] **Step 4: Run the focused tests and verify they pass**
- [ ] **Step 5: Commit**

### Task 6: Update Logs And WAN Card UI

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/WanCard.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/eventMessage.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/__tests__/LogList.spec.ts`

- [ ] **Step 1: Write the failing UI tests for recovery totals, log summary semantics, infinite scroll, and command detail rendering**
- [ ] **Step 2: Run the tests and verify they fail**
- [ ] **Step 3: Implement the minimal UI changes**
- [ ] **Step 4: Run the focused tests and verify they pass**
- [ ] **Step 5: Commit**

### Task 7: Full Verification

**Files:**
- Modify as needed from previous tasks only.

- [ ] **Step 1: Run backend full test suite**
Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest -q`
Expected: PASS.

- [ ] **Step 2: Run frontend full test suite**
Run: `cd frontend; npm test`
Expected: PASS.

- [ ] **Step 3: Run frontend production build**
Run: `cd frontend; npm run build`
Expected: PASS and assets written into `C:/Users/sleik/Documents/wan-redial-monitor/backend/dist`.

- [ ] **Step 4: Review the focused diff**
Run: `git diff -- backend/src/wan_monitor/config backend/src/wan_monitor/api frontend/src/stores frontend/src/components/logs frontend/src/components/WanCard.vue`
Expected: config normalization, single-template cleanup, paginated event history, recovery command logging, and corrected log counters all present without unrelated changes.

- [ ] **Step 5: Commit**
```bash
git add -A
git commit -m "fix: harden config upgrades and event history"
```
