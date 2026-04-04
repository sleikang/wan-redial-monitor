# Responsive Content Breakpoint Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the logs, system, settings, and monitor content areas to use their existing mobile layouts at new desktop-tablet thresholds without changing navigation breakpoints.

**Architecture:** Keep the current page/component structure and only retarget responsive thresholds in the content-area styles and media-query-driven behavior. Reuse the existing mobile log tab switcher and existing compact layouts rather than introducing new layout systems.

**Tech Stack:** Vue 3, Pinia, Vite, Vitest, scoped CSS

---

### Task 1: Lock the target breakpoints with failing tests

**Files:**
- Modify: `frontend/src/__tests__/surface-hierarchy.spec.ts`

- [ ] Add assertions for logs at `1260px`, system at `920px`, settings at `1180px`, and monitor at `1180px`
- [ ] Run the focused Vitest file and confirm it fails on the old breakpoints

### Task 2: Update the content-area breakpoints

**Files:**
- Modify: `frontend/src/views/LogsView.vue`
- Modify: `frontend/src/views/SystemView.vue`
- Modify: `frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Modify: `frontend/src/components/system/SystemStatusPanel.vue`
- Modify: `frontend/src/components/system/ConfigFilePanel.vue`
- Modify: `frontend/src/components/settings/WanSettingsWorkspace.vue`
- Modify: `frontend/src/components/settings/GlobalSettingsCard.vue`
- Modify: `frontend/src/components/monitor/MonitorOverview.vue`

- [ ] Retarget the logs mobile switcher to `1260px`
- [ ] Retarget system mobile layout rules to `920px`
- [ ] Retarget settings mobile layout rules to `1180px`
- [ ] Retarget monitor mobile layout rules and `matchMedia` handling to `1180px`

### Task 3: Verify the behavior

**Files:**
- Test: `frontend/src/__tests__/surface-hierarchy.spec.ts`

- [ ] Re-run the focused Vitest file and confirm it passes
- [ ] Run frontend typecheck to catch any regressions from the touched files
