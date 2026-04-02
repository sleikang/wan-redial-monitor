# OpenWrt System Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace placeholder system-page data with real OpenWrt-backed runtime information and remove the background overlay artifact.

**Architecture:** Add a default OpenWrt runtime provider in the backend, expose dedicated system metadata and maintenance endpoints, then wire the frontend panels to those endpoints while keeping current WAN reconciliation behavior intact. Visual polish stays local to CSS and does not change information architecture.

**Tech Stack:** Python 3.12, Sanic, pytest, Vue 3, Pinia, Vitest

---

### Task 1: Lock backend behavior with failing API tests

**Files:**
- Modify: `backend/tests/test_api.py`
- Test: `backend/tests/test_api.py`

- [ ] Add tests for `GET /api/system/config-file`, `GET /api/system/maintenance`, and maintenance action POSTs.
- [ ] Add tests covering default runtime discovery fallback behavior through provider helpers.
- [ ] Run focused pytest commands to confirm the new expectations fail before implementation.

### Task 2: Implement OpenWrt runtime providers and system APIs

**Files:**
- Modify: `backend/src/wan_monitor/app.py`
- Modify: `backend/src/wan_monitor/api/routes.py`
- Modify: `backend/src/wan_monitor/device/openwrt.py`
- Modify: `backend/src/wan_monitor/api/schemas.py`

- [ ] Add a default interface discovery provider that shells out to `ubus` first and `ip -json` second.
- [ ] Add config-file metadata and maintenance capability/action helpers.
- [ ] Wire the new helpers into the app context and expose JSON endpoints.
- [ ] Run focused pytest commands until the new backend tests pass.

### Task 3: Lock frontend system-page behavior with failing tests

**Files:**
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
- Test: `frontend/src/stores/__tests__/app.spec.ts`

- [ ] Add tests for loading system metadata/capabilities and executing maintenance actions.
- [ ] Add a regression test for rendering real metadata instead of the placeholder text when the API succeeds.
- [ ] Run focused Vitest commands to confirm the new expectations fail before implementation.

### Task 4: Implement frontend wiring and overlay fix

**Files:**
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/stores/app.ts`
- Modify: `frontend/src/types.ts`
- Modify: `frontend/src/components/system/ConfigFilePanel.vue`
- Modify: `frontend/src/components/system/MaintenancePanel.vue`
- Modify: `frontend/src/components/system/SystemStatusPanel.vue`
- Modify: `frontend/src/styles.css`

- [ ] Add frontend API clients and store state for config metadata and maintenance capabilities.
- [ ] Replace placeholder panel content with real data and action handling.
- [ ] Remove or localize the global overlay causing the top haze artifact.
- [ ] Run focused Vitest commands until the new frontend tests pass.

### Task 5: Full verification and integration

**Files:**
- Modify: `README.md` if behavior changes need operator documentation
- Modify: `README.zh-CN.md` if behavior changes need operator documentation

- [ ] Run backend pytest suite.
- [ ] Run frontend test suite.
- [ ] Run frontend build.
- [ ] Update docs only if the new maintenance/config endpoints change operator expectations.
