# Shared Theme Mode, Light Glass Refresh, And Mobile WAN Flash Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a backend-persisted shared theme mode, rebuild the light glass visual hierarchy, remove nested gray backing layers, and eliminate the mobile WAN-edit flashing artifact without changing the approved WAN editing UX.

**Architecture:** Extend the existing global-config pipeline with `theme_mode`, mirror the `locale_mode` flow into a dedicated frontend theme store, and apply the resolved theme at the document level. Rework shared CSS tokens so route shells, section cards, and controls each render with a clearer bright-glass tier, then simplify nested scroll wrappers and WAN tab rendering so mobile route changes no longer flash through translucent intermediate layers.

**Tech Stack:** Python 3.12, Sanic, PyYAML, Vue 3, Pinia, TypeScript, Vitest, pytest, Vite.

---

## File Map

### Backend files to modify
- Modify: `D:/Data/Project/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
  Add `ThemeMode`, include `theme_mode` in defaults and config validation.
- Modify: `D:/Data/Project/wan-redial-monitor/backend/src/wan_monitor/config/store.py`
  Normalize missing or invalid `theme_mode` to `"auto"` while preserving existing config values.
- Modify: `D:/Data/Project/wan-redial-monitor/backend/tests/test_config_models.py`
  Cover valid `theme_mode` parsing and invalid-value rejection.
- Modify: `D:/Data/Project/wan-redial-monitor/backend/tests/test_config_store.py`
  Cover legacy-config repair for missing `theme_mode`.
- Modify: `D:/Data/Project/wan-redial-monitor/backend/tests/test_example_config.py`
  Ensure the example config parses with the new field.
- Modify: `D:/Data/Project/wan-redial-monitor/backend/config/config.example.yaml`
  Add the canonical `theme_mode` example field.

### Frontend state and config files to modify
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/types.ts`
  Add frontend `ThemeMode` and extend `GlobalConfig`.
- Create: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/theme.ts`
  Resolve configured theme against system preference and apply it to the document.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/app.ts`
  Include `theme_mode` in defaults, normalization, config save payloads, and post-load store syncing.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/locale.ts`
  Keep locale-specific responsibilities only; avoid mixing theme resolution here.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/App.vue`
  Ensure theme application initializes during app setup and survives route switches.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/GlobalSettingsCard.vue`
  Add the theme selector beside language with shared save/reset behavior.

### Frontend styling files to modify
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/styles.css`
  Rebuild shared light-glass tokens, reduce banding, and remove light-mode decorative glow conflicts.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/WanCard.vue`
  Update monitor card hierarchy and long-value overflow styling.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/EventStream.vue`
  Move event-stream panel into the new section-card tier.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/GlobalSettingsCard.vue`
  Remove extra gray backing and move controls to the control tier.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/WanSettingsWorkspace.vue`
  Keep the approved WAN-tab UX while using a stable in-place menu and transparent structural wrappers.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/ui/BaseField.vue`
  Align input glass surfaces with the new control tier.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/ui/GlassSelect.vue`
  Align dropdown surfaces with the new control and popover tiers.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogFilters.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogDetailPanel.vue`
  Remove gray intermediate backing and adopt the new nested-card hierarchy.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/SystemStatusPanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/ConfigFilePanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/MaintenancePanel.vue`
  Remove non-card translucent wrappers and align internal cards with the new section/control tiers.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/monitor/MonitorOverview.vue`
  Preserve two-up monitor cards on mobile and keep event stream pinned after the token refactor.

### Frontend tests to modify or add
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`
  Cover `theme_mode` normalization and config-save behavior.
- Create: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/__tests__/theme.spec.ts`
  Cover auto/light/dark theme resolution and document-theme application.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
  Extend the global settings form test to cover the new theme field and emitted config shape.
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`
  Verify long-value rendering still works and monitor cards preserve the compact two-column detail layout.

---

### Task 1: Add `theme_mode` To Backend Config Models And Fixtures

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
- Modify: `D:/Data/Project/wan-redial-monitor/backend/config/config.example.yaml`
- Test: `D:/Data/Project/wan-redial-monitor/backend/tests/test_config_models.py`
- Test: `D:/Data/Project/wan-redial-monitor/backend/tests/test_example_config.py`

- [ ] **Step 1: Write the failing backend config-model tests**

```python
def test_global_config_accepts_theme_mode_light() -> None:
    config = AppConfig.from_dict(
        {
            "global": {
                "event_buffer_size": 200,
                "command_timeout_seconds": 20,
                "default_cooldown_seconds": 60,
                "locale_mode": "auto",
                "theme_mode": "light",
                "system_connection": {"mode": "host", "ssh": default_ssh_connection_payload()},
                "tooling": default_tooling_payload(),
            },
            "wans": [],
        }
    )

    assert config.global.theme_mode.value == "light"


def test_global_config_rejects_unknown_theme_mode() -> None:
    with pytest.raises(ConfigValidationError, match="theme_mode"):
        AppConfig.from_dict(
            {
                "global": {
                    "event_buffer_size": 200,
                    "command_timeout_seconds": 20,
                    "default_cooldown_seconds": 60,
                    "locale_mode": "auto",
                    "theme_mode": "sepia",
                    "system_connection": {"mode": "host", "ssh": default_ssh_connection_payload()},
                    "tooling": default_tooling_payload(),
                },
                "wans": [],
            }
        )
```

- [ ] **Step 2: Run the focused backend tests and verify they fail**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_models.py tests/test_example_config.py -q`
Expected: FAIL because `theme_mode` is not yet part of the schema or example config.

- [ ] **Step 3: Implement the minimal backend schema change**

```python
class ThemeMode(StrEnum):
    AUTO = "auto"
    LIGHT = "light"
    DARK = "dark"


def default_global_settings_payload() -> dict[str, Any]:
    return {
        "event_buffer_size": 200,
        "command_timeout_seconds": 20,
        "default_cooldown_seconds": 60,
        "locale_mode": "auto",
        "theme_mode": "auto",
        "system_connection": default_system_connection_payload(),
        "tooling": default_tooling_payload(),
    }
```

- [ ] **Step 4: Re-run the focused backend tests and verify they pass**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_models.py tests/test_example_config.py -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/config/models.py backend/tests/test_config_models.py backend/tests/test_example_config.py backend/config/config.example.yaml
git commit -m "feat: add backend theme mode config"
```

### Task 2: Normalize Legacy Configs Missing `theme_mode`

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/backend/src/wan_monitor/config/store.py`
- Test: `D:/Data/Project/wan-redial-monitor/backend/tests/test_config_store.py`

- [ ] **Step 1: Write the failing config-store regression test**

```python
def test_load_repairs_missing_theme_mode(tmp_path: Path) -> None:
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        yaml.safe_dump(
            {
                "global": {
                    "event_buffer_size": 200,
                    "command_timeout_seconds": 20,
                    "default_cooldown_seconds": 60,
                    "locale_mode": "auto",
                    "system_connection": {"mode": "host", "ssh": default_ssh_connection_payload()},
                    "tooling": default_tooling_payload(),
                },
                "wans": [],
            },
            sort_keys=False,
        ),
        encoding="utf-8",
    )

    config = ConfigStore.load(config_path)

    assert config.global.theme_mode.value == "auto"
    repaired = yaml.safe_load(config_path.read_text(encoding="utf-8"))
    assert repaired["global"]["theme_mode"] == "auto"
```

- [ ] **Step 2: Run the focused config-store test and verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_store.py -q`
Expected: FAIL because missing `theme_mode` is not yet repaired.

- [ ] **Step 3: Implement normalization for missing or invalid `theme_mode`**

```python
def normalize_config_payload(raw_config: Any) -> dict[str, Any]:
    default_payload = default_app_config_payload()
    if not isinstance(raw_config, dict):
        raw_config = {}

    normalized = dict(raw_config)
    normalized["global"] = _normalize_mapping(raw_config.get("global"), default_payload["global"])
    if normalized["global"].get("theme_mode") not in {"auto", "light", "dark"}:
        normalized["global"]["theme_mode"] = default_payload["global"]["theme_mode"]
    ...
```

- [ ] **Step 4: Re-run the focused config-store test and verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_store.py -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/config/store.py backend/tests/test_config_store.py
git commit -m "fix: normalize missing theme mode"
```

### Task 3: Extend Frontend Types And App Store For Shared Theme Mode

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/types.ts`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/app.ts`
- Test: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing frontend store tests**

```ts
it("normalizes missing theme_mode to auto", () => {
  const store = useAppStore()
  store.applyConfig({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
      locale_mode: "auto",
      system_connection: { mode: "host", ssh: createSshConfig() },
      tooling: createToolingConfig(),
    },
    wans: [],
  } as AppConfig)

  expect(store.global.theme_mode).toBe("auto")
})

it("includes theme_mode in full-config saves", async () => {
  const store = useAppStore()
  store.global.theme_mode = "dark"

  await store.saveWholeConfig({ global: store.global, wans: [] })

  expect(saveConfig).toHaveBeenCalledWith(
    expect.objectContaining({
      global: expect.objectContaining({ theme_mode: "dark" }),
    }),
  )
})
```

- [ ] **Step 2: Run the focused frontend store test and verify it fails**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: FAIL because `theme_mode` does not yet exist in the frontend config model.

- [ ] **Step 3: Implement the minimal shared config change**

```ts
export type ThemeMode = "auto" | "light" | "dark"

export interface GlobalConfig {
  event_buffer_size: number
  command_timeout_seconds: number
  default_cooldown_seconds: number
  locale_mode?: LocaleMode
  theme_mode?: ThemeMode
  system_connection: SystemConnectionConfig
  tooling: ToolingConfig
}
```

- [ ] **Step 4: Re-run the focused frontend store test and verify it passes**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/types.ts frontend/src/stores/app.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: carry theme mode through app config"
```

### Task 4: Add A Dedicated Theme Store And Apply Resolved Theme At Startup

**Files:**
- Create: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/theme.ts`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/App.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/app.ts`
- Test: `D:/Data/Project/wan-redial-monitor/frontend/src/stores/__tests__/theme.spec.ts`

- [ ] **Step 1: Write the failing theme-resolution tests**

```ts
it("resolves auto mode from prefers-color-scheme", () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as any
  const store = useThemeStore()
  store.setThemeMode("auto")

  expect(store.resolvedTheme).toBe("dark")
})

it("applies resolved theme to document element", () => {
  const store = useThemeStore()
  store.setThemeMode("light")

  expect(document.documentElement.dataset.theme).toBe("light")
})
```

- [ ] **Step 2: Run the focused theme-store tests and verify they fail**

Run: `cd frontend; npm test -- src/stores/__tests__/theme.spec.ts`
Expected: FAIL because the theme store does not yet exist.

- [ ] **Step 3: Implement the theme store and startup application hook**

```ts
export const useThemeStore = defineStore("theme", {
  state: () => ({
    themeMode: "auto" as ThemeMode,
    prefersDark: false,
  }),
  getters: {
    resolvedTheme(state): "light" | "dark" {
      if (state.themeMode === "light" || state.themeMode === "dark") return state.themeMode
      return state.prefersDark ? "dark" : "light"
    },
  },
  actions: {
    setThemeMode(mode: ThemeMode) {
      this.themeMode = mode
      document.documentElement.dataset.theme = this.resolvedTheme
    },
  },
})
```

- [ ] **Step 4: Re-run the focused theme-store tests and verify they pass**

Run: `cd frontend; npm test -- src/stores/__tests__/theme.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/stores/theme.ts frontend/src/stores/__tests__/theme.spec.ts frontend/src/stores/app.ts frontend/src/App.vue
git commit -m "feat: apply shared theme mode in frontend"
```

### Task 5: Add Theme Selection To Global Settings

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/GlobalSettingsCard.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts`

- [ ] **Step 1: Write the failing global-settings form test**

```ts
it("emits theme_mode with the saved global config", async () => {
  const wrapper = mount(GlobalSettingsCard, { props: { global: createGlobalConfig(), saving: false } })

  await wrapper.find('[aria-label="主题"]').trigger("click")
  // select "dark"
  await wrapper.find("form").trigger("submit.prevent")

  expect(wrapper.emitted("save")?.[0]?.[0]).toEqual(
    expect.objectContaining({ theme_mode: "dark" }),
  )
})
```

- [ ] **Step 2: Run the focused component test and verify it fails**

Run: `cd frontend; npm test -- src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
Expected: FAIL because the theme selector is not yet rendered or emitted.

- [ ] **Step 3: Implement the minimal form change**

```vue
<BaseField :label="t(resolvedLocale, 'settings.global.theme')" required>
  <GlassSelect
    :label="t(resolvedLocale, 'settings.global.theme')"
    :model-value="draft.theme_mode ?? 'auto'"
    :options="themeModeOptions"
    @update:model-value="draft.theme_mode = $event as typeof draft.theme_mode"
  />
</BaseField>
```

- [ ] **Step 4: Re-run the focused component test and verify it passes**

Run: `cd frontend; npm test -- src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/settings/GlobalSettingsCard.vue frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts
git commit -m "feat: add theme mode selector to settings"
```

### Task 6: Rebuild Shared Light-Glass Tokens And Remove Light-Mode Banding

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/styles.css`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/ui/BaseField.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/ui/GlassSelect.vue`

- [ ] **Step 1: Write the failing UI token regression test or snapshot**

```ts
it("applies the resolved light theme attribute to the app shell", () => {
  document.documentElement.dataset.theme = "light"
  const wrapper = mount(App)

  expect(wrapper.find(".route-view").exists()).toBe(true)
  expect(document.documentElement.dataset.theme).toBe("light")
})
```

- [ ] **Step 2: Run the focused test and verify it fails or lacks the expected theme attribute path**

Run: `cd frontend; npm test -- src/App.spec.ts`
Expected: FAIL or missing assertions for the new theme application path.

- [ ] **Step 3: Implement the shared token refactor**

```css
:root[data-theme="light"] {
  --glass-shell-bg: linear-gradient(180deg, rgba(244, 248, 255, 0.74), rgba(226, 236, 252, 0.58));
  --glass-section-bg: linear-gradient(180deg, rgba(248, 251, 255, 0.88), rgba(234, 242, 255, 0.72));
  --glass-control-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.92), rgba(236, 244, 255, 0.78));
  --glass-shell-shadow: 0 18px 48px rgba(125, 156, 205, 0.12);
  --glass-section-shadow: 0 12px 26px rgba(125, 156, 205, 0.1);
}
```

- [ ] **Step 4: Re-run the focused test and build to verify tokens apply cleanly**

Run: `cd frontend; npm test -- src/App.spec.ts`
Expected: PASS.

Run: `cd frontend; npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles.css frontend/src/components/ui/BaseField.vue frontend/src/components/ui/GlassSelect.vue frontend/src/App.vue
git commit -m "style: refresh shared light glass tokens"
```

### Task 7: Remove Nested Gray Backing And Re-Tier Page Cards

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/WanCard.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/EventStream.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogFilters.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogDetailPanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/SystemStatusPanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/ConfigFilePanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/system/MaintenancePanel.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/GlobalSettingsCard.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/monitor/MonitorOverview.vue`
- Test: `D:/Data/Project/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`

- [ ] **Step 1: Write the failing monitor-card regression test**

```ts
it("keeps compact WAN cards in a two-column detail grid with scrollable long values", () => {
  const wrapper = mount(WanCard, {
    props: {
      wan: createWan({ current_ip: "123.123.123.123/very/long/value" }),
      compact: true,
    },
  })

  expect(wrapper.find(".wan-card__details").classes()).not.toContain("single-column")
  expect(wrapper.find(".wan-card__value-scroll").exists()).toBe(true)
})
```

- [ ] **Step 2: Run the focused WAN card test and verify it fails if current layout or value handling is wrong**

Run: `cd frontend; npm test -- src/components/__tests__/WanCard.spec.ts`
Expected: FAIL or reveal missing assertions for the compact layout contract.

- [ ] **Step 3: Implement the minimal nested-surface cleanup**

```css
.route-workspace,
.route-grid,
.global-settings-card__form,
.system-panel__meta,
.logs-desktop-layout {
  background: transparent;
  box-shadow: none;
}
```

- [ ] **Step 4: Re-run the focused WAN card test and production build**

Run: `cd frontend; npm test -- src/components/__tests__/WanCard.spec.ts`
Expected: PASS.

Run: `cd frontend; npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/WanCard.vue frontend/src/components/EventStream.vue frontend/src/components/logs/LogFilters.vue frontend/src/components/logs/LogList.vue frontend/src/components/logs/LogDetailPanel.vue frontend/src/components/system/InterfaceDiscoveryPanel.vue frontend/src/components/system/SystemStatusPanel.vue frontend/src/components/system/ConfigFilePanel.vue frontend/src/components/system/MaintenancePanel.vue frontend/src/components/settings/GlobalSettingsCard.vue frontend/src/components/monitor/MonitorOverview.vue
git commit -m "style: clarify nested glass card hierarchy"
```

### Task 8: Fix Mobile WAN Editing Flash Without Changing The UX Contract

**Files:**
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/components/settings/WanSettingsWorkspace.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/views/SettingsView.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/views/LogsView.vue`
- Modify: `D:/Data/Project/wan-redial-monitor/frontend/src/App.vue`
- Test: `D:/Data/Project/wan-redial-monitor/frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Write the failing WAN interaction regression test**

```ts
it("closes the WAN selector before leaving WAN editing", async () => {
  const wrapper = mount(WanSettingsWorkspace, { props: createSettingsProps() })

  await wrapper.find('[data-settings-tab="wan"]').trigger("click")
  await wrapper.find('[data-settings-tab="wan"]').trigger("click")
  expect(wrapper.find(".wan-settings-workspace__tab-menu").exists()).toBe(true)

  await wrapper.find('[data-settings-tab="global"]').trigger("click")

  expect(wrapper.find(".wan-settings-workspace__tab-menu").exists()).toBe(false)
})
```

- [ ] **Step 2: Run the focused WAN interaction test and verify it fails**

Run: `cd frontend; npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`
Expected: FAIL because the menu lifecycle is not yet coordinated with route/tab transitions.

- [ ] **Step 3: Implement the stable WAN selector lifecycle**

```ts
watch(
  () => route.fullPath,
  () => {
    wanMenuOpen.value = false
  },
)

watch([selectedSettingsTab, selectedWanId], () => {
  if (selectedSettingsTab.value !== "wan") {
    wanMenuOpen.value = false
  }
})
```

- [ ] **Step 4: Re-run the focused WAN interaction test and verify it passes**

Run: `cd frontend; npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/settings/WanSettingsWorkspace.vue frontend/src/views/SettingsView.vue frontend/src/views/LogsView.vue frontend/src/App.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts
git commit -m "fix: stabilize mobile wan editor transitions"
```

### Task 9: Full Verification

**Files:**
- Modify as needed from previous tasks only.

- [ ] **Step 1: Run backend targeted config tests**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_models.py tests/test_config_store.py tests/test_example_config.py -q`
Expected: PASS.

- [ ] **Step 2: Run frontend targeted state and component tests**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts src/stores/__tests__/theme.spec.ts src/components/__tests__/GlobalSystemConnectionForm.spec.ts src/components/__tests__/WanCard.spec.ts src/components/__tests__/WanEditorDrawer.spec.ts`
Expected: PASS.

- [ ] **Step 3: Run frontend production build**

Run: `cd frontend; npm run build`
Expected: PASS and assets written into `D:/Data/Project/wan-redial-monitor/backend/dist`.

- [ ] **Step 4: Review the focused diff**

Run: `git diff -- backend/src/wan_monitor/config backend/tests frontend/src/types.ts frontend/src/stores frontend/src/components/settings frontend/src/components/system frontend/src/components/logs frontend/src/components/ui frontend/src/components/WanCard.vue frontend/src/components/EventStream.vue frontend/src/styles.css`
Expected: diff contains only shared theme-mode plumbing, light glass hierarchy refresh, gray-backing cleanup, and WAN flash stabilization.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add shared theme mode and refresh glass hierarchy"
```
