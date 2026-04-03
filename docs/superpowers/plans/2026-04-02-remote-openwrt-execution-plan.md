# Remote OpenWrt Execution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add configurable `host`/`ssh` system execution, SSH password/key auth, per-operation OpenWrt tool selection, interface-bound WAN checks, and authoritative runtime refresh after disruptive actions.

**Architecture:** Extend the global config model with system connection and tooling settings, route all OpenWrt interactions through a shared executor abstraction, and make discovery/check/recovery modules generate commands from the selected tool set. The frontend will expose these settings in Global Settings and surface transport/tool diagnostics without leaking secrets.

**Tech Stack:** Python 3.12, Sanic, Pinia, Vue 3, TypeScript, Vitest, pytest, SSH subprocess client or Paramiko-compatible transport layer.

---

## File Map

### Backend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
  Add global `system_connection` and `tooling` config models plus validation.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
  Serialize new config/runtime/diagnostic fields and redact secrets.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
  Return new runtime/tooling metadata and wire refresh behavior.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/app.py`
  Build executor, tool strategy registry, and shared runtime context objects.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/device/openwrt.py`
  Refactor discovery and managed WAN reads to use executor + selected tools.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/checks.py`
  Add interface-bound ping/http command execution helpers.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/runtime.py`
  Use executor-aware checks and targeted refresh after recovery.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/recovery/actions.py`
  Generate recovery commands from selected tool family.

### Backend files to create
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/executor.py`
  Shared executor abstraction and command result model.
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/host_executor.py`
  Local subprocess executor.
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/ssh_executor.py`
  SSH executor with password and key auth.
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/tooling.py`
  Tool selection enums, command builders, and capability checks.

### Backend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_worker.py`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_executor.py`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_tooling.py`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_config_system_connection.py`

### Frontend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
  Add global connection/tooling types and redacted secret fields.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
  Update request/response types for config/runtime metadata.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
  Persist new config fields and diagnostics.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/views/SettingsView.vue`
  Render the new global settings sections.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/settings/WanSettingsWorkspace.vue`
  Support expanded global settings layout.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/system/SystemStatusPanel.vue`
  Show connection mode and tooling summary.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/system/InterfaceDiscoveryPanel.vue`
  Show discovery transport and selected discovery tool.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`

### Frontend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/App.spec.ts`

---

### Task 1: Add Config Models For Connection And Tooling

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/config/models.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_config_system_connection.py`

- [ ] **Step 1: Write the failing config validation tests**

```python
from wan_monitor.config.models import AppConfig, ConfigValidationError


def test_app_config_accepts_ssh_password_connection():
    config = AppConfig.from_dict(
        {
            "global": {
                "system_connection": {
                    "mode": "ssh",
                    "ssh": {
                        "host": "192.168.1.1",
                        "port": 22,
                        "username": "root",
                        "auth_type": "password",
                        "password": "secret",
                    },
                },
                "tooling": {
                    "interface_discovery": "ubus",
                    "ping": "ping",
                    "http": "uclient-fetch",
                    "restart_interface": "ubus",
                    "redial": "ifupdown",
                },
            },
            "wans": [],
        }
    )

    assert config.global_settings.system_connection.mode.value == "ssh"
    assert config.global_settings.tooling.interface_discovery.value == "ubus"


def test_app_config_rejects_ssh_key_mode_without_private_key():
    try:
        AppConfig.from_dict(
            {
                "global": {
                    "system_connection": {
                        "mode": "ssh",
                        "ssh": {
                            "host": "192.168.1.1",
                            "port": 22,
                            "username": "root",
                            "auth_type": "key",
                        },
                    }
                },
                "wans": [],
            }
        )
    except ConfigValidationError as exc:
        assert "private_key" in str(exc)
    else:
        raise AssertionError("expected validation error")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_system_connection.py -q`
Expected: FAIL because `GlobalSettings` has no `system_connection` or `tooling` support.

- [ ] **Step 3: Implement the config models**

```python
class SystemConnectionMode(StrEnum):
    HOST = "host"
    SSH = "ssh"


class SshAuthType(StrEnum):
    PASSWORD = "password"
    KEY = "key"


class InterfaceDiscoveryTool(StrEnum):
    UBUS = "ubus"
    IFSTATUS = "ifstatus"
    IP = "ip"
```

Add:
- `SshConnectionConfig`
- `SystemConnectionConfig`
- `ToolingConfig`
- `GlobalSettings.system_connection`
- `GlobalSettings.tooling`
- `to_dict()` support for both

Implement validation rules from the spec, including password/key exclusivity.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_config_system_connection.py -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/config/models.py backend/tests/test_config_system_connection.py
git commit -m "feat: add system connection and tooling config"
```

### Task 2: Build Host And SSH Executors

**Files:**
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/executor.py`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/host_executor.py`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/ssh_executor.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_executor.py`

- [ ] **Step 1: Write the failing executor tests**

```python
from wan_monitor.system.host_executor import HostExecutor
from wan_monitor.system.ssh_executor import SshExecutor


def test_host_executor_returns_command_result(monkeypatch):
    executor = HostExecutor(command_timeout_seconds=5)

    async def fake_exec(*command, **_kwargs):
        class Proc:
            returncode = 0
            async def communicate(self):
                return b"ok", b""
        return Proc()

    monkeypatch.setattr("asyncio.create_subprocess_exec", fake_exec)
    result = asyncio.run(executor.run(["echo", "ok"]))

    assert result.ok is True
    assert result.stdout == "ok"


def test_ssh_executor_builds_key_based_ssh_command():
    executor = SshExecutor(
        host="192.168.1.1",
        port=22,
        username="root",
        auth_type="key",
        private_key="/tmp/id_ed25519",
        passphrase=None,
        command_timeout_seconds=5,
    )

    command = executor.build_ssh_command(["ubus", "call", "network.interface", "dump"])
    assert command[:3] == ["ssh", "-p", "22"]
    assert "root@192.168.1.1" in command
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_executor.py -q`
Expected: FAIL because executor modules do not exist.

- [ ] **Step 3: Implement executor modules**

```python
@dataclass(slots=True)
class CommandResult:
    ok: bool
    command: list[str]
    stdout: str
    stderr: str
    returncode: int | None
```

Implement:
- `HostExecutor.run()`
- `SshExecutor.build_ssh_command()`
- `SshExecutor.run()`

Use explicit timeout handling and never include secrets in stderr rewriting.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_executor.py -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/system backend/tests/test_executor.py
git commit -m "feat: add host and ssh executors"
```

### Task 3: Add Tool Strategy Builders

**Files:**
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/system/tooling.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/recovery/actions.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_tooling.py`

- [ ] **Step 1: Write the failing tooling tests**

```python
from wan_monitor.system.tooling import build_redial_command_sequence, build_ping_command


def test_build_redial_command_sequence_for_ifupdown():
    commands = build_redial_command_sequence(interface_name="wan", tool="ifupdown", delay_seconds=3)
    assert commands == [["ifdown", "wan"], ["sleep", "3"], ["ifup", "wan"]]


def test_build_ping_command_binds_interface():
    command = build_ping_command(tool="ping", interface_name="wan", target="223.5.5.5", timeout_seconds=3)
    assert any(flag in command for flag in ["-I", "-S"])
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_tooling.py -q`
Expected: FAIL because tooling builders do not exist.

- [ ] **Step 3: Implement tooling builders**

Add command builders for:
- discovery tools
- ping tool
- http tools
- restart tool
- redial tool

Update `build_redial_commands()` to delegate to tooling builders and selected config.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_tooling.py -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/system/tooling.py backend/src/wan_monitor/recovery/actions.py backend/tests/test_tooling.py
git commit -m "feat: add configurable openwrt tool builders"
```

### Task 4: Refactor Discovery To Use Executor And Tooling

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/device/openwrt.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/app.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`

- [ ] **Step 1: Write the failing discovery transport test**

```python
def test_system_interfaces_reports_ssh_mode_and_selected_tool(tmp_path):
    app = create_app(config_path=tmp_path / "config.yaml", enable_monitoring=False)
    app.ctx.config = AppConfig.from_dict(
        {
            "global": {
                "system_connection": {
                    "mode": "ssh",
                    "ssh": {
                        "host": "192.168.1.1",
                        "port": 22,
                        "username": "root",
                        "auth_type": "password",
                        "password": "secret",
                    },
                },
                "tooling": {"interface_discovery": "ubus"},
            },
            "wans": [],
        }
    )

    request, response = SanicTestClient(app).get("/api/system/interfaces")
    assert response.json["connection_mode"] == "ssh"
    assert response.json["tooling"]["interface_discovery"] == "ubus"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "connection_mode and interface_discovery" -q`
Expected: FAIL because the response does not include the new metadata.

- [ ] **Step 3: Implement executor-backed discovery wiring**

Update `create_app()` to:
- build executor from config
- attach executor and tooling settings to `app.ctx`
- make discovery code use the selected tool strategy

Update interface response serialization to include:
- `connection_mode`
- selected tooling map
- command/tool availability diagnostics

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "connection_mode and interface_discovery" -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/app.py backend/src/wan_monitor/device/openwrt.py backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py backend/tests/test_api.py
git commit -m "feat: route interface discovery through executor and tooling"
```

### Task 5: Bind Ping And HTTP Checks To WAN Interface

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/checks.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/runtime.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_worker.py`

- [ ] **Step 1: Write the failing interface-bound check tests**

```python
async def test_ping_check_uses_wan_interface_binding(monkeypatch):
    captured = {}

    async def fake_run(command):
        captured["command"] = command
        return CommandResult(ok=True, command=command, stdout="", stderr="", returncode=0)

    result = await run_ping(executor=fake_executor(fake_run), tool="ping", interface_name="wan", target="223.5.5.5", timeout_seconds=3)
    assert result.ok is True
    assert "wan" in captured["command"]


async def test_http_check_returns_error_when_tool_cannot_bind_interface():
    result = await run_http(executor=fake_executor(), tool="curl", interface_name="wan", url="https://example.com", timeout_seconds=5, allowed_status_codes=[204])
    assert result.ok is False
    assert result.reason_code == "monitor.check.tool.unsupported_binding"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_worker.py -k "binding or unsupported_binding" -q`
Expected: FAIL because checks are not executor-aware and do not bind interfaces.

- [ ] **Step 3: Implement interface-bound checks**

Refactor ping/http helpers to accept:
- executor
- selected tool
- interface name

Make `build_wan_checker()` pass these from config and global settings.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_worker.py -k "binding or unsupported_binding" -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/monitor/checks.py backend/src/wan_monitor/monitor/runtime.py backend/tests/test_worker.py
git commit -m "feat: bind wan checks to selected interface"
```

### Task 6: Add Recovery Refresh And Authoritative Runtime Sync

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/monitor/runtime.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/WanCard.vue`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_worker.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing refresh tests**

```python
async def test_recovery_finished_triggers_runtime_refresh(monkeypatch):
    refreshed = []
    await trigger_post_recovery_refresh(lambda wan_id: refreshed.append(wan_id), "wan-main")
    assert refreshed == ["wan-main"]
```

```typescript
test("receiveStreamEvent refreshes runtime status after recovery", async () => {
  const store = useAppStore();
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });

  store.receiveStreamEvent({ type: "recovery_finished", wan_id: "wan-main", ok: true });

  await Promise.resolve();
  expect(api.fetchStatus).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_worker.py -k "runtime_refresh" -q`
Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: FAIL because there is no explicit post-recovery refresh contract.

- [ ] **Step 3: Implement authoritative refresh flow**

- After recovery completes, refresh managed WAN and interface snapshots.
- Ensure `/api/status` reflects updated `current_ip`, `last_result`, and `consecutive_failures`.
- Keep frontend optimistic update, then reconcile with fresh status.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_worker.py -k "runtime_refresh" -q`
Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/monitor/runtime.py backend/src/wan_monitor/api/schemas.py frontend/src/stores/app.ts frontend/src/components/WanCard.vue backend/tests/test_worker.py frontend/src/stores/__tests__/app.spec.ts
git commit -m "fix: refresh wan runtime after disruptive actions"
```

### Task 7: Expose Global Settings UI For Connection And Tooling

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/views/SettingsView.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/settings/WanSettingsWorkspace.vue`
- Create: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts`

- [ ] **Step 1: Write the failing frontend form tests**

```typescript
test("shows ssh fields only in ssh mode", async () => {
  const wrapper = mount(SettingsView, { /* pinia + router */ });
  expect(wrapper.text()).not.toContain("SSH host");
  await wrapper.find('[data-test="connection-mode-ssh"]').trigger("click");
  expect(wrapper.text()).toContain("SSH host");
  expect(wrapper.text()).toContain("Private key");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
Expected: FAIL because the form does not exist.

- [ ] **Step 3: Implement the settings UI**

Add fields for:
- mode selector
- ssh host/port/user
- auth type selector
- password/private key/passphrase
- tool selectors

Make secrets write-only in the UI after save unless the user overwrites them.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/components/__tests__/GlobalSystemConnectionForm.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/types.ts frontend/src/lib/api.ts frontend/src/views/SettingsView.vue frontend/src/components/settings/WanSettingsWorkspace.vue frontend/src/components/__tests__/GlobalSystemConnectionForm.spec.ts
git commit -m "feat: add system connection and tooling settings ui"
```

### Task 8: Add Diagnostics And Secret Redaction

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/system/SystemStatusPanel.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/App.spec.ts`

- [ ] **Step 1: Write the failing diagnostics test**

```typescript
test("system page shows connection mode and selected tools", async () => {
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [],
    source: "ip-json",
    errors: [],
    connection_mode: "ssh",
    tooling: { interface_discovery: "ubus", redial: "ubus" },
  });

  const wrapper = mount(App, { /* plugins */ });
  expect(wrapper.text()).toContain("SSH");
  expect(wrapper.text()).toContain("ubus");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/App.spec.ts`
Expected: FAIL because those diagnostics are not rendered.

- [ ] **Step 3: Implement diagnostics and redaction**

- Redact password/private key/passphrase in config serializers.
- Add runtime/system panels for mode, auth type, and selected tools.
- Add localized strings for the new UI and error conditions.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/App.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/api/schemas.py frontend/src/components/system/SystemStatusPanel.vue frontend/src/components/system/InterfaceDiscoveryPanel.vue frontend/src/i18n/messages/en-US.ts frontend/src/i18n/messages/zh-CN.ts frontend/src/App.spec.ts
git commit -m "feat: show execution diagnostics and redact secrets"
```

### Task 9: Final Verification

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

- [ ] **Step 4: Review config serialization manually**

Run: `git diff -- backend/src/wan_monitor/api/schemas.py frontend/src/types.ts frontend/src/lib/api.ts`
Expected: secrets are redacted in API responses and frontend types match backend fields.

- [ ] **Step 5: Commit final verification fixes**

```bash
git add -A
git commit -m "chore: finalize remote openwrt execution rollout"
```
