# Auto-Discovered WAN Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically reconcile monitor config with real device interfaces, keep existing WAN config intact, and let users enable monitoring and create/edit WAN entries by selecting from all discovered interfaces.

**Architecture:** Add a backend runtime interface discovery and config reconciliation layer that supplements persisted WAN config without overwriting user edits. Extend API payloads with interface linkage metadata, then update the settings UI so WAN records are created and edited through a discovered-interface selector instead of free text.

**Tech Stack:** Python 3.12, Sanic, PyYAML, pytest, Vue 3, Pinia, Vitest

---

## File Map

- Modify: `backend/src/wan_monitor/device/openwrt.py`
  Runtime interface discovery and normalization helpers.
- Modify: `backend/src/wan_monitor/app.py`
  Wire runtime discovery provider and config reconciliation into startup.
- Modify: `backend/src/wan_monitor/api/routes.py`
  Return reconciled config and expose enriched interface data.
- Modify: `backend/src/wan_monitor/api/schemas.py`
  Serialize discovered interface payloads and WAN runtime linkage state.
- Modify: `backend/src/wan_monitor/config/models.py`
  Add helper constructors for default WAN entries if needed.
- Create: `backend/src/wan_monitor/config/reconcile.py`
  Single-purpose reconciliation helper for app startup and config loading.
- Modify: `backend/tests/test_api.py`
  API and startup reconciliation regression coverage.
- Modify: `backend/tests/test_config_models.py`
  Default WAN entry generation coverage.
- Modify: `frontend/src/types.ts`
  Add discovered interface and WAN linkage fields.
- Modify: `frontend/src/lib/api.ts`
  Add typed fetch for system interfaces if needed by the store.
- Modify: `frontend/src/stores/app.ts`
  Hold discovered interfaces and merge runtime linkage flags into WAN state.
- Modify: `frontend/src/components/WanEditorDrawer.vue`
  Replace free-text interface field with selector.
- Modify: `frontend/src/components/settings/WanSettingsWorkspace.vue`
  Add manual WAN creation entry point and wire save behavior for new/existing WANs.
- Modify: `frontend/src/components/system/InterfaceDiscoveryPanel.vue`
  Show discovered interface status against configured WAN coverage.
- Modify: `frontend/src/components/WanCard.vue`
  Show missing/present state clearly for configured WANs.
- Modify: `frontend/src/lib/__tests__/api.spec.ts`
  API typing and fetch contract updates.
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
  Store coverage for discovered interfaces and WAN creation/editing behavior.
- Modify: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
  Selector-driven editing coverage.
- Modify: `frontend/src/components/__tests__/WanCard.spec.ts`
  UI flags for disabled/missing WANs.
- Modify: `README.md`
- Modify: `README.zh-CN.md`
  Document auto-discovery and interface selection behavior.

### Task 1: Backend Runtime Interface Discovery

**Files:**
- Modify: `backend/src/wan_monitor/device/openwrt.py`
- Modify: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing discovery tests**

```python
def test_parse_interface_dump_returns_all_interfaces_without_wan_name_filter():
    dump = {
        "interface": [
            {"interface": "wan", "up": True, "device": "eth0.2", "ipv4-address": [{"address": "198.51.100.10"}]},
            {"interface": "fiber_primary", "up": True, "device": "eth1.20", "ipv4-address": [{"address": "203.0.113.8"}]},
            {"interface": "lte_backup", "up": False, "device": "wwan0", "ipv4-address": []},
        ]
    }

    results = parse_interface_dump(dump)

    assert [item["interface_name"] for item in results] == ["fiber_primary", "lte_backup", "wan"]
    assert results[0]["is_up"] is True
    assert results[0]["device_name"] == "eth1.20"
    assert results[0]["ipv4"] == ["203.0.113.8"]


def test_system_interfaces_endpoint_marks_configured_interfaces(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {
        "interface": [
            {"interface": "wan", "up": True, "device": "eth0.2", "ipv4-address": [{"address": "198.51.100.10"}]},
            {"interface": "fiber_primary", "up": True, "device": "eth1.20", "ipv4-address": []},
        ]
    }

    _request, response = SanicTestClient(app).get("/api/system/interfaces")

    assert response.status_code == 200
    assert response.json["items"] == [
        {
            "interface_name": "fiber_primary",
            "device_name": "eth1.20",
            "is_up": True,
            "ipv4": [],
            "configured_wan_id": None,
            "configured": False,
        },
        {
            "interface_name": "wan",
            "device_name": "eth0.2",
            "is_up": True,
            "ipv4": ["198.51.100.10"],
            "configured_wan_id": "wan-main",
            "configured": True,
        },
    ]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -q`

Expected: FAIL because `parse_interface_dump` still filters by WAN-like names and interface serialization does not include `configured`, `configured_wan_id`, or normalized `ipv4`.

- [ ] **Step 3: Write minimal discovery implementation**

```python
def parse_interface_dump(dump: Any) -> list[dict[str, Any]]:
    if not isinstance(dump, dict):
        return []

    interfaces = dump.get("interface")
    if not isinstance(interfaces, list):
        return []

    results: list[dict[str, Any]] = []
    for interface in interfaces:
        if not isinstance(interface, dict):
            continue
        interface_name = interface.get("interface")
        if not isinstance(interface_name, str) or not interface_name.strip():
            continue

        ipv4 = [
            item["address"]
            for item in interface.get("ipv4-address", [])
            if isinstance(item, dict) and isinstance(item.get("address"), str)
        ]

        results.append(
            {
                "interface_name": interface_name,
                "device_name": interface.get("device") or interface.get("l3_device"),
                "is_up": bool(interface.get("up")),
                "ipv4": ipv4,
            }
        )

    return sorted(results, key=lambda item: item["interface_name"])
```

```python
def serialize_interfaces(
    interfaces: Iterable[Mapping[str, Any]],
    configured_wans: Iterable[WanConfig],
) -> dict[str, list[dict[str, Any]]]:
    configured_by_interface = {
        wan.interface_name: wan.id
        for wan in configured_wans
    }
    return {
        "items": [
            {
                **dict(interface),
                "configured": dict(interface)["interface_name"] in configured_by_interface,
                "configured_wan_id": configured_by_interface.get(dict(interface)["interface_name"]),
            }
            for interface in interfaces
        ]
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -q`

Expected: PASS for the new discovery assertions.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/device/openwrt.py backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py backend/tests/test_api.py
git commit -m "feat: normalize discovered interfaces"
```

### Task 2: Config Reconciliation With Auto-Added Disabled WANs

**Files:**
- Create: `backend/src/wan_monitor/config/reconcile.py`
- Modify: `backend/src/wan_monitor/app.py`
- Modify: `backend/src/wan_monitor/config/models.py`
- Modify: `backend/tests/test_api.py`
- Modify: `backend/tests/test_config_models.py`

- [ ] **Step 1: Write the failing reconciliation tests**

```python
def test_create_app_adds_discovered_interfaces_without_overwriting_existing_wans(tmp_path: Path, monkeypatch):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global: {}
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )
    monkeypatch.setenv("WAN_MONITOR_CONFIG", str(config_path))

    app = create_app(interface_dump_provider=lambda: {
        "interface": [
            {"interface": "wan", "up": True},
            {"interface": "fiber_primary", "up": True},
        ]
    })

    assert [wan.id for wan in app.ctx.config.wans] == ["wan-main", "wan-fiber-primary"]
    assert app.ctx.config.wans[1].enabled is False
    assert app.ctx.config.wans[1].interface_name == "fiber_primary"


def test_create_app_keeps_configured_missing_interfaces_in_place(tmp_path: Path, monkeypatch):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {"interface": []}

    _request, response = SanicTestClient(app).get("/api/config")

    assert response.status_code == 200
    assert response.json["wans"][0]["interface_name"] == "wan"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py tests/test_config_models.py -q`

Expected: FAIL because there is no reconciliation helper and discovered interfaces are not appended to config.

- [ ] **Step 3: Write minimal reconciliation implementation**

```python
def build_default_wan_config(interface_name: str) -> WanConfig:
    return WanConfig.from_dict(
        {
            "id": f"wan-{interface_name.replace('_', '-').replace('.', '-')}",
            "enabled": False,
            "display_name": interface_name,
            "interface_name": interface_name,
            "check_interval_seconds": 10,
            "failure_threshold": 3,
            "cooldown_seconds": 60,
            "checks": [
                {
                    "type": "ping",
                    "enabled": True,
                    "targets": ["223.5.5.5"],
                    "timeout_seconds": 3,
                }
            ],
            "recovery": {
                "type": "redial",
                "delay_seconds": 3,
            },
        }
    )


def reconcile_config_with_interfaces(config: AppConfig, interfaces: list[dict[str, Any]]) -> tuple[AppConfig, bool]:
    configured = {wan.interface_name for wan in config.wans}
    additions = [
        build_default_wan_config(interface["interface_name"])
        for interface in interfaces
        if interface["interface_name"] not in configured
    ]
    if not additions:
        return config, False
    return AppConfig(global_settings=config.global_settings, wans=[*config.wans, *additions]), True
```

```python
resolved_interfaces = parse_interface_dump(interface_dump_provider())
config = ConfigStore.load(resolved_config_path)
config, changed = reconcile_config_with_interfaces(config, resolved_interfaces)
if changed:
    ConfigStore.save(config, resolved_config_path)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py tests/test_config_models.py -q`

Expected: PASS for reconciled config behavior, with new WANs defaulting to disabled.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/config/reconcile.py backend/src/wan_monitor/config/models.py backend/src/wan_monitor/app.py backend/tests/test_api.py backend/tests/test_config_models.py
git commit -m "feat: reconcile config with discovered interfaces"
```

### Task 3: WAN Runtime Linkage And Duplicate Protection

**Files:**
- Modify: `backend/src/wan_monitor/api/schemas.py`
- Modify: `backend/src/wan_monitor/api/routes.py`
- Modify: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing linkage and validation tests**

```python
def test_status_marks_configured_wan_interface_presence(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {
        "interface": [{"interface": "fiber_primary", "up": True}]
    }

    _request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    assert response.json["wans"][0]["interface_present"] is False


def test_patch_wan_config_rejects_duplicate_interface_name(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global: {}
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
  - id: wan-backup
    enabled: false
    display_name: Backup WAN
    interface_name: fiber_primary
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )
    app = create_app(config_path=config_path)

    _request, response = SanicTestClient(app).patch(
        "/api/config/wans/wan-main",
        json={"interface_name": "fiber_primary"},
    )

    assert response.status_code == 400
    assert response.json["code"] == "wan.interface_conflict"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -q`

Expected: FAIL because status payloads do not include `interface_present` and patch validation allows duplicate interface assignment.

- [ ] **Step 3: Write minimal runtime linkage implementation**

```python
def serialize_wan_status(wan: WanConfig, running: bool, present_interfaces: set[str]) -> dict[str, Any]:
    payload = wan.to_dict()
    payload["running"] = running
    payload["interface_present"] = wan.interface_name in present_interfaces
    return payload
```

```python
if "interface_name" in patch:
    target_interface = patch["interface_name"]
    conflict = next(
        (
            item for item in config.wans
            if item.id != wan_id and item.interface_name == target_interface
        ),
        None,
    )
    if conflict is not None:
        return error_response(request, status=400, code="wan.interface_conflict")
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -q`

Expected: PASS with new status metadata and duplicate protection.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py backend/tests/test_api.py
git commit -m "feat: expose wan interface linkage state"
```

### Task 4: Frontend Store And Interface Selector

**Files:**
- Modify: `frontend/src/types.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/stores/app.ts`
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Modify: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
- Modify: `frontend/src/lib/__tests__/api.spec.ts`

- [ ] **Step 1: Write the failing frontend tests**

```ts
it("loads discovered interfaces into app state", async () => {
  vi.spyOn(api, "fetchSystemInterfaces").mockResolvedValue({
    items: [
      { interface_name: "wan", device_name: "eth0.2", is_up: true, ipv4: ["198.51.100.10"], configured: true, configured_wan_id: "wan-main" },
      { interface_name: "fiber_primary", device_name: "eth1.20", is_up: true, ipv4: [], configured: false, configured_wan_id: null },
    ],
  });

  const store = useAppStore();
  await store.loadDashboard();

  expect(store.discoveredInterfaces.map((item) => item.interfaceName)).toEqual(["fiber_primary", "wan"]);
});


it("renders interface selector options instead of free text input", async () => {
  render(WanEditorDrawer, {
    props: {
      open: true,
      inline: true,
      wan: sampleWan,
      availableInterfaces: [
        { interface_name: "wan", device_name: "eth0.2", is_up: true, ipv4: [], configured: true, configured_wan_id: "wan-main" },
        { interface_name: "fiber_primary", device_name: "eth1.20", is_up: true, ipv4: [], configured: false, configured_wan_id: null },
      ],
    },
  });

  expect(screen.getByDisplayValue("wan")).toBeInTheDocument();
  expect(screen.getByRole("combobox")).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: /interface/i })).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- --runInBand`

Expected: FAIL because the store does not fetch interfaces and the editor still renders a text input for interface name.

- [ ] **Step 3: Write minimal frontend implementation**

```ts
export interface SystemInterface {
  interface_name: string;
  device_name?: string | null;
  is_up: boolean;
  ipv4: string[];
  configured: boolean;
  configured_wan_id?: string | null;
}

export function fetchSystemInterfaces() {
  return requestJson<{ items: SystemInterface[] }>("/system/interfaces");
}
```

```ts
state: () => ({
  discoveredInterfaceItems: [] as SystemInterface[],
}),

actions: {
  setDiscoveredInterfaces(items: SystemInterface[]) {
    this.discoveredInterfaceItems = [...items].sort((left, right) =>
      left.interface_name.localeCompare(right.interface_name),
    );
  },
  async loadDashboard() {
    const [config, interfaces] = await Promise.all([fetchConfig(), fetchSystemInterfaces()]);
    this.setConfig(config);
    this.setDiscoveredInterfaces(interfaces.items);
  },
}
```

```ts
const props = defineProps<{
  open: boolean;
  wan: WanConfig | null;
  availableInterfaces: SystemInterface[];
  saving?: boolean;
  inline?: boolean;
}>();
```

```ts
h("select", {
  class: "field-control",
  value: draft.value?.interface_name ?? "",
  onChange: (event: Event) => {
    if (draft.value) {
      draft.value.interface_name = (event.target as HTMLSelectElement).value;
    }
  },
}, props.availableInterfaces.map((item) =>
  h("option", { value: item.interface_name }, item.interface_name),
))
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- --runInBand`

Expected: PASS for store loading and selector rendering.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/types.ts frontend/src/lib/api.ts frontend/src/stores/app.ts frontend/src/components/WanEditorDrawer.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/stores/__tests__/app.spec.ts frontend/src/lib/__tests__/api.spec.ts
git commit -m "feat: drive wan editor from discovered interfaces"
```

### Task 5: Manual WAN Creation And UI Status Flags

**Files:**
- Modify: `frontend/src/components/settings/WanSettingsWorkspace.vue`
- Modify: `frontend/src/components/WanCard.vue`
- Modify: `frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Modify: `frontend/src/components/__tests__/WanCard.spec.ts`
- Modify: `frontend/src/views/SystemView.vue`
- Modify: `README.md`
- Modify: `README.zh-CN.md`

- [ ] **Step 1: Write the failing UI tests**

```ts
it("allows opening the editor for a new wan", async () => {
  render(WanSettingsWorkspace, { global: { plugins: [pinia] } });

  await user.click(screen.getByRole("button", { name: /add wan/i }));

  expect(screen.getByRole("heading", { name: /new wan/i })).toBeInTheDocument();
});


it("shows missing interface state on wan cards", () => {
  render(WanCard, {
    props: {
      wan: { ...sampleWan, enabled: true, running: false, interface_present: false },
    },
  });

  expect(screen.getByText(/interface missing/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- --runInBand`

Expected: FAIL because there is no add-WAN button/flow and the WAN card has no missing-interface state.

- [ ] **Step 3: Write minimal UI implementation**

```ts
function createDraftWan(interfaceName: string): WanConfig {
  return {
    id: `wan-${interfaceName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`,
    enabled: false,
    display_name: interfaceName,
    interface_name: interfaceName,
    check_interval_seconds: 10,
    failure_threshold: 3,
    cooldown_seconds: 60,
    checks: [{ type: "ping", enabled: true, targets: ["223.5.5.5"], timeout_seconds: 3 }],
    recovery: { type: "redial", delay_seconds: 3 },
    running: false,
  };
}
```

```vue
<button class="wan-settings-workspace__add" type="button" @click="openCreateWan">
  {{ t(resolvedLocale, "settings.workspace.addWan") }}
</button>
```

```ts
const tone = computed(() => {
  if (props.wan.interface_present === false) {
    return "missing";
  }
  if (!props.wan.enabled) {
    return "paused";
  }
  return props.wan.running ? "healthy" : "watching";
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- --runInBand`

Expected: PASS with add-WAN flow available and missing-interface state rendered.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/settings/WanSettingsWorkspace.vue frontend/src/components/WanCard.vue frontend/src/components/system/InterfaceDiscoveryPanel.vue frontend/src/components/__tests__/WanCard.spec.ts frontend/src/views/SystemView.vue README.md README.zh-CN.md
git commit -m "feat: add discovered wan creation flow"
```

### Task 6: Final Verification

**Files:**
- Test: `backend/tests/test_api.py`
- Test: `backend/tests/test_config_models.py`
- Test: `frontend/src/components/__tests__/WanCard.spec.ts`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
- Test: `frontend/src/stores/__tests__/app.spec.ts`
- Test: `frontend/src/lib/__tests__/api.spec.ts`

- [ ] **Step 1: Run backend verification**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest -q`

Expected: PASS with reconciliation, discovery, and duplicate protection coverage green.

- [ ] **Step 2: Run frontend verification**

Run: `cd frontend; npm test -- --runInBand`

Expected: PASS with selector-driven editing, add flow, and status UI coverage green.

- [ ] **Step 3: Run frontend build**

Run: `cd frontend; npm run build`

Expected: Vite build succeeds and writes the production assets used by the backend image.

- [ ] **Step 4: Review changed files**

Run: `git diff --stat`

Expected: Changes are limited to discovery, reconciliation, WAN editing, tests, and docs.

- [ ] **Step 5: Commit final verification-only adjustments**

```bash
git add backend frontend README.md README.zh-CN.md
git commit -m "test: verify auto-discovered wan management flow"
```
