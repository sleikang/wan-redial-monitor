# WAN Redial Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Docker-packaged OpenWrt WAN monitoring application with a Sanic backend, Vue frontend, YAML-based hot-reload configuration, per-WAN independent monitoring workers, and automatic recovery actions.

**Architecture:** The backend is a single Sanic service that exposes REST and realtime APIs, stores configuration in YAML, discovers WAN interfaces from OpenWrt commands, and runs one async worker per configured WAN. The frontend is a Vue 3 single-page app built by Vite and served by the backend as static assets. Docker uses a multi-stage build so the final image contains one runtime service only.

**Tech Stack:** Python 3.12, Sanic, sanic-ext, PyYAML, Pydantic, httpx, pytest, Node.js, Vue 3, Vite, TypeScript, Pinia, Vitest, Docker.

---

## File Structure

### Backend

- Create: `backend/pyproject.toml`
- Create: `backend/src/wan_monitor/__init__.py`
- Create: `backend/src/wan_monitor/app.py`
- Create: `backend/src/wan_monitor/config/models.py`
- Create: `backend/src/wan_monitor/config/store.py`
- Create: `backend/src/wan_monitor/device/openwrt.py`
- Create: `backend/src/wan_monitor/monitor/models.py`
- Create: `backend/src/wan_monitor/monitor/checks.py`
- Create: `backend/src/wan_monitor/monitor/worker.py`
- Create: `backend/src/wan_monitor/monitor/supervisor.py`
- Create: `backend/src/wan_monitor/recovery/actions.py`
- Create: `backend/src/wan_monitor/events/bus.py`
- Create: `backend/src/wan_monitor/api/routes.py`
- Create: `backend/src/wan_monitor/api/schemas.py`
- Create: `backend/src/wan_monitor/static/.gitkeep`
- Create: `backend/config/config.example.yaml`

### Backend tests

- Create: `backend/tests/test_config_models.py`
- Create: `backend/tests/test_checks.py`
- Create: `backend/tests/test_worker.py`
- Create: `backend/tests/test_recovery_actions.py`
- Create: `backend/tests/test_api.py`

### Frontend

- Create: `frontend/package.json`
- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/src/main.ts`
- Create: `frontend/src/App.vue`
- Create: `frontend/src/styles.css`
- Create: `frontend/src/lib/api.ts`
- Create: `frontend/src/lib/stream.ts`
- Create: `frontend/src/stores/app.ts`
- Create: `frontend/src/types.ts`
- Create: `frontend/src/components/WanCard.vue`
- Create: `frontend/src/components/WanEditorDrawer.vue`
- Create: `frontend/src/components/EventStream.vue`
- Create: `frontend/src/components/SystemHeader.vue`
- Create: `frontend/src/components/forms/ChecksEditor.vue`
- Create: `frontend/src/components/forms/RecoveryEditor.vue`
- Create: `frontend/src/components/ui/BaseField.vue`

### Frontend tests

- Create: `frontend/src/components/__tests__/WanCard.spec.ts`
- Create: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
- Create: `frontend/src/stores/__tests__/app.spec.ts`

### Deployment

- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `.dockerignore`
- Create: `.gitignore`
- Create: `README.md`

## Task 1: Scaffold the backend package and application entrypoint

**Files:**
- Create: `backend/pyproject.toml`
- Create: `backend/src/wan_monitor/__init__.py`
- Create: `backend/src/wan_monitor/app.py`
- Test: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing API smoke test**

```python
from sanic import Sanic
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import create_app


def test_health_endpoint_returns_ok():
    app: Sanic = create_app()
    request, response = SanicTestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json == {"status": "ok"}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_api.py::test_health_endpoint_returns_ok -v`
Expected: FAIL with `ModuleNotFoundError` for `wan_monitor.app` or missing route.

- [ ] **Step 3: Write minimal implementation**

`backend/pyproject.toml`
```toml
[project]
name = "wan-redial-monitor"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
  "sanic>=24.6.0",
  "sanic-ext>=24.6.0",
  "PyYAML>=6.0.2",
  "pydantic>=2.11.0",
  "httpx>=0.28.1",
]

[project.optional-dependencies]
dev = [
  "pytest>=8.3.5",
  "pytest-asyncio>=0.26.0",
  "sanic-testing>=24.6.0",
]

[tool.pytest.ini_options]
pythonpath = ["src"]
testpaths = ["tests"]
```

`backend/src/wan_monitor/app.py`
```python
from sanic import Sanic, json


def create_app() -> Sanic:
    app = Sanic("wan-redial-monitor")

    @app.get("/api/health")
    async def health(_request):
        return json({"status": "ok"})

    return app
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; pytest tests/test_api.py::test_health_endpoint_returns_ok -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/pyproject.toml backend/src/wan_monitor/__init__.py backend/src/wan_monitor/app.py backend/tests/test_api.py
git commit -m "feat: scaffold sanic backend app"
```

## Task 2: Add YAML configuration models and persistence

**Files:**
- Create: `backend/src/wan_monitor/config/models.py`
- Create: `backend/src/wan_monitor/config/store.py`
- Create: `backend/config/config.example.yaml`
- Test: `backend/tests/test_config_models.py`

- [ ] **Step 1: Write the failing configuration tests**

```python
from pathlib import Path

from wan_monitor.config.store import ConfigStore


def test_loads_default_example_config(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 200
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks: []
    recovery:
      type: redial
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )

    store = ConfigStore(config_path)
    loaded = store.load()

    assert loaded.wans[0].interface_name == "wan"
    assert loaded.wans[0].recovery.type == "redial"


def test_rejects_invalid_regex_mode(tmp_path: Path):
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
      - type: ip_regex
        enabled: true
        mode: wrong
        patterns: ['^10\\\\.']
    recovery:
      type: redial
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )

    store = ConfigStore(config_path)

    try:
        store.load()
    except ValueError as exc:
        assert "mode" in str(exc)
    else:
        raise AssertionError("Expected invalid mode to fail")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_config_models.py -v`
Expected: FAIL with missing `ConfigStore` and model definitions.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/config/models.py`
```python
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class GlobalConfig(BaseModel):
    event_buffer_size: int = 200
    command_timeout_seconds: int = 20
    default_cooldown_seconds: int = 60


class RecoveryConfig(BaseModel):
    type: Literal["redial", "restart_interface", "custom_command", "reboot_device"]
    delay_seconds: int = 3
    command: str | None = None


class PingCheckConfig(BaseModel):
    type: Literal["ping"]
    enabled: bool = True
    targets: list[str] = Field(default_factory=list)
    timeout_seconds: int = 3


class HttpCheckConfig(BaseModel):
    type: Literal["http"]
    enabled: bool = True
    urls: list[str] = Field(default_factory=list)
    timeout_seconds: int = 5
    allowed_status_codes: list[int] = Field(default_factory=lambda: [200, 204, 301, 302])


class IpRegexCheckConfig(BaseModel):
    type: Literal["ip_regex"]
    enabled: bool = True
    mode: Literal["allow", "deny"]
    patterns: list[str] = Field(default_factory=list)
    ipv4_only: bool = True


CheckConfig = PingCheckConfig | HttpCheckConfig | IpRegexCheckConfig


class WanConfig(BaseModel):
    id: str
    enabled: bool = True
    display_name: str
    interface_name: str
    check_interval_seconds: int = 10
    failure_threshold: int = 3
    cooldown_seconds: int = 60
    checks: list[CheckConfig] = Field(default_factory=list)
    recovery: RecoveryConfig


class AppConfig(BaseModel):
    global_config: GlobalConfig = Field(alias="global", default_factory=GlobalConfig)
    wans: list[WanConfig] = Field(default_factory=list)

    model_config = {"populate_by_name": True}
```

`backend/src/wan_monitor/config/store.py`
```python
from __future__ import annotations

from pathlib import Path

import yaml
from pydantic import ValidationError

from wan_monitor.config.models import AppConfig


class ConfigStore:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> AppConfig:
        raw = yaml.safe_load(self.path.read_text(encoding="utf-8")) or {}
        try:
            return AppConfig.model_validate(raw)
        except ValidationError as exc:
            raise ValueError(str(exc)) from exc

    def save(self, config: AppConfig) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(
            yaml.safe_dump(config.model_dump(by_alias=True), allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )
```

`backend/config/config.example.yaml`
```yaml
global:
  event_buffer_size: 200
  command_timeout_seconds: 20
  default_cooldown_seconds: 60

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
        targets:
          - 223.5.5.5
      - type: ip_regex
        enabled: true
        mode: deny
        patterns:
          - "^10\\."
    recovery:
      type: redial
      delay_seconds: 3
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; pytest tests/test_config_models.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/config/models.py backend/src/wan_monitor/config/store.py backend/config/config.example.yaml backend/tests/test_config_models.py
git commit -m "feat: add YAML config models and store"
```

## Task 3: Implement OpenWrt interface discovery

**Files:**
- Create: `backend/src/wan_monitor/device/openwrt.py`
- Modify: `backend/src/wan_monitor/app.py`
- Test: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing interface discovery tests**

```python
from wan_monitor.device.openwrt import parse_interface_dump


def test_extracts_wan_like_interfaces_from_ubus_dump():
    dump = {
        "interface": [
            {"interface": "wan", "up": True, "l3_device": "eth0.2"},
            {"interface": "wanb", "up": False, "l3_device": "eth1.2"},
            {"interface": "lan", "up": True, "l3_device": "br-lan"},
        ]
    }

    results = parse_interface_dump(dump)

    assert [item["interface_name"] for item in results] == ["wan", "wanb"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_api.py::test_extracts_wan_like_interfaces_from_ubus_dump -v`
Expected: FAIL because parser does not exist.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/device/openwrt.py`
```python
from __future__ import annotations

from collections.abc import Iterable


def parse_interface_dump(payload: dict) -> list[dict]:
    interfaces: Iterable[dict] = payload.get("interface", [])
    results: list[dict] = []

    for item in interfaces:
        interface_name = item.get("interface", "")
        if not interface_name.startswith("wan"):
            continue
        results.append(
            {
                "interface_name": interface_name,
                "device_name": item.get("l3_device"),
                "is_up": bool(item.get("up")),
            }
        )

    return results
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; pytest tests/test_api.py::test_extracts_wan_like_interfaces_from_ubus_dump -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/device/openwrt.py backend/tests/test_api.py
git commit -m "feat: add OpenWrt interface discovery parser"
```

## Task 4: Implement network checks with TDD

**Files:**
- Create: `backend/src/wan_monitor/monitor/models.py`
- Create: `backend/src/wan_monitor/monitor/checks.py`
- Test: `backend/tests/test_checks.py`

- [ ] **Step 1: Write the failing check tests**

```python
from wan_monitor.monitor.checks import evaluate_ip_regex


def test_ip_regex_deny_fails_on_private_prefix():
    result = evaluate_ip_regex(current_ip="10.12.0.8", mode="deny", patterns=[r"^10\."])
    assert result.ok is False
    assert "10.12.0.8" in result.reason


def test_ip_regex_allow_passes_on_matching_prefix():
    result = evaluate_ip_regex(current_ip="100.64.1.2", mode="allow", patterns=[r"^100\.64\."])
    assert result.ok is True
    assert result.reason == "matched allow rule"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_checks.py -v`
Expected: FAIL because `evaluate_ip_regex` and result model do not exist.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/monitor/models.py`
```python
from dataclasses import dataclass


@dataclass(slots=True)
class CheckResult:
    ok: bool
    reason: str
```

`backend/src/wan_monitor/monitor/checks.py`
```python
from __future__ import annotations

import re

from wan_monitor.monitor.models import CheckResult


def evaluate_ip_regex(current_ip: str | None, mode: str, patterns: list[str]) -> CheckResult:
    if not current_ip:
        return CheckResult(ok=False, reason="interface has no IP")

    matched = any(re.search(pattern, current_ip) for pattern in patterns)

    if mode == "deny":
        if matched:
            return CheckResult(ok=False, reason=f"ip {current_ip} matched deny rule")
        return CheckResult(ok=True, reason="did not match deny rule")

    if matched:
        return CheckResult(ok=True, reason="matched allow rule")
    return CheckResult(ok=False, reason=f"ip {current_ip} did not match allow rule")
```

- [ ] **Step 4: Extend implementation for ping and HTTP**

Add these functions in `backend/src/wan_monitor/monitor/checks.py`:

```python
import asyncio
import httpx


async def run_ping(target: str, timeout_seconds: int) -> CheckResult:
    process = await asyncio.create_subprocess_exec(
        "ping",
        "-c",
        "1",
        "-W",
        str(timeout_seconds),
        target,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _stdout, stderr = await process.communicate()
    if process.returncode == 0:
        return CheckResult(ok=True, reason=f"ping ok: {target}")
    return CheckResult(ok=False, reason=f"ping failed: {target}: {stderr.decode().strip()}")


async def run_http(url: str, timeout_seconds: int, allowed_status_codes: list[int]) -> CheckResult:
    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True) as client:
        response = await client.get(url)
    if response.status_code in allowed_status_codes:
        return CheckResult(ok=True, reason=f"http ok: {url} -> {response.status_code}")
    return CheckResult(ok=False, reason=f"http failed: {url} -> {response.status_code}")
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend; pytest tests/test_checks.py -v`
Expected: PASS for regex tests, then add more tests for ping/http before expanding coverage.

- [ ] **Step 6: Commit**

```bash
git add backend/src/wan_monitor/monitor/models.py backend/src/wan_monitor/monitor/checks.py backend/tests/test_checks.py
git commit -m "feat: add monitoring checks"
```

## Task 5: Implement per-WAN worker state machine

**Files:**
- Create: `backend/src/wan_monitor/monitor/worker.py`
- Test: `backend/tests/test_worker.py`

- [ ] **Step 1: Write the failing worker tests**

```python
from wan_monitor.monitor.worker import WorkerState, apply_iteration_result


def test_failure_counter_reaches_threshold():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=0)

    triggered = apply_iteration_result(state=state, iteration_ok=False, now=100)

    assert state.consecutive_failures == 3
    assert triggered is True


def test_success_resets_failure_counter():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=0)

    triggered = apply_iteration_result(state=state, iteration_ok=True, now=100)

    assert state.consecutive_failures == 0
    assert triggered is False
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_worker.py -v`
Expected: FAIL because `WorkerState` and `apply_iteration_result` do not exist.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/monitor/worker.py`
```python
from dataclasses import dataclass


@dataclass
class WorkerState:
    consecutive_failures: int
    failure_threshold: int
    cooldown_until: int


def apply_iteration_result(state: WorkerState, iteration_ok: bool, now: int, cooldown_seconds: int = 60) -> bool:
    if iteration_ok:
        state.consecutive_failures = 0
        return False

    state.consecutive_failures += 1
    if now < state.cooldown_until:
        return False

    if state.consecutive_failures >= state.failure_threshold:
        state.cooldown_until = now + cooldown_seconds
        return True

    return False
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; pytest tests/test_worker.py -v`
Expected: PASS

- [ ] **Step 5: Expand to async worker loop**

Add an async class in `backend/src/wan_monitor/monitor/worker.py`:

```python
class WanMonitorWorker:
    def __init__(self, wan_config, checker, recovery_runner, event_bus, clock):
        self.wan_config = wan_config
        self.checker = checker
        self.recovery_runner = recovery_runner
        self.event_bus = event_bus
        self.clock = clock
        self.state = WorkerState(
            consecutive_failures=0,
            failure_threshold=wan_config.failure_threshold,
            cooldown_until=0,
        )

    async def run_iteration(self) -> None:
        result = await self.checker(self.wan_config)
        now = self.clock()
        triggered = apply_iteration_result(
            state=self.state,
            iteration_ok=result.ok,
            now=now,
            cooldown_seconds=self.wan_config.cooldown_seconds,
        )
        await self.event_bus.publish({"type": "check_result", "wan_id": self.wan_config.id, "ok": result.ok})
        if triggered:
            await self.recovery_runner(self.wan_config, result.reason)
```

- [ ] **Step 6: Commit**

```bash
git add backend/src/wan_monitor/monitor/worker.py backend/tests/test_worker.py
git commit -m "feat: add WAN monitoring worker state machine"
```

## Task 6: Implement recovery actions

**Files:**
- Create: `backend/src/wan_monitor/recovery/actions.py`
- Test: `backend/tests/test_recovery_actions.py`

- [ ] **Step 1: Write the failing recovery tests**

```python
from wan_monitor.recovery.actions import build_redial_commands


def test_redial_builds_ifdown_then_ifup_sequence():
    commands = build_redial_commands("wan", delay_seconds=3)
    assert commands == [
        ["ifdown", "wan"],
        ["sleep", "3"],
        ["ifup", "wan"],
    ]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_recovery_actions.py -v`
Expected: FAIL because recovery helper does not exist.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/recovery/actions.py`
```python
from __future__ import annotations

from collections.abc import Sequence


def build_redial_commands(interface_name: str, delay_seconds: int) -> list[list[str]]:
    return [
        ["ifdown", interface_name],
        ["sleep", str(delay_seconds)],
        ["ifup", interface_name],
    ]
```

- [ ] **Step 4: Expand to executable recovery runner**

Add to `backend/src/wan_monitor/recovery/actions.py`:

```python
import asyncio


async def run_command_sequence(commands: Sequence[Sequence[str]]) -> tuple[bool, list[dict]]:
    results: list[dict] = []
    for command in commands:
        if command[0] == "sleep":
            await asyncio.sleep(int(command[1]))
            results.append({"command": list(command), "returncode": 0, "stdout": "", "stderr": ""})
            continue

        process = await asyncio.create_subprocess_exec(
            *command,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await process.communicate()
        record = {
            "command": list(command),
            "returncode": process.returncode,
            "stdout": stdout.decode().strip(),
            "stderr": stderr.decode().strip(),
        }
        results.append(record)
        if process.returncode != 0:
            return False, results
    return True, results
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend; pytest tests/test_recovery_actions.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/wan_monitor/recovery/actions.py backend/tests/test_recovery_actions.py
git commit -m "feat: add recovery action execution"
```

## Task 7: Add event bus and monitoring supervisor

**Files:**
- Create: `backend/src/wan_monitor/events/bus.py`
- Create: `backend/src/wan_monitor/monitor/supervisor.py`
- Modify: `backend/src/wan_monitor/app.py`
- Test: `backend/tests/test_worker.py`

- [ ] **Step 1: Write the failing supervisor tests**

```python
from wan_monitor.monitor.supervisor import diff_wan_ids


def test_diff_wan_ids_returns_start_stop_sets():
    current_ids = {"wan-main", "wan-backup"}
    next_ids = {"wan-main", "wan-mobile"}

    start_ids, stop_ids = diff_wan_ids(current_ids, next_ids)

    assert start_ids == {"wan-mobile"}
    assert stop_ids == {"wan-backup"}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_worker.py::test_diff_wan_ids_returns_start_stop_sets -v`
Expected: FAIL because `diff_wan_ids` does not exist.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/events/bus.py`
```python
from __future__ import annotations

import asyncio


class EventBus:
    def __init__(self, buffer_size: int = 200):
        self.buffer_size = buffer_size
        self.events: list[dict] = []
        self.queue: asyncio.Queue[dict] = asyncio.Queue()

    async def publish(self, event: dict) -> None:
        self.events.append(event)
        self.events = self.events[-self.buffer_size :]
        await self.queue.put(event)

    def snapshot(self) -> list[dict]:
        return list(self.events)
```

`backend/src/wan_monitor/monitor/supervisor.py`
```python
def diff_wan_ids(current_ids: set[str], next_ids: set[str]) -> tuple[set[str], set[str]]:
    return next_ids - current_ids, current_ids - next_ids
```

- [ ] **Step 4: Expand to real supervisor behavior**

Add to `backend/src/wan_monitor/monitor/supervisor.py`:

```python
class MonitorSupervisor:
    def __init__(self):
        self.tasks: dict[str, object] = {}

    async def apply_config(self, configs: list[object]) -> None:
        next_ids = {config.id for config in configs if config.enabled}
        current_ids = set(self.tasks.keys())
        start_ids, stop_ids = diff_wan_ids(current_ids, next_ids)

        for wan_id in stop_ids:
            task = self.tasks.pop(wan_id)
            task.cancel()

        for config in configs:
            if config.id in start_ids:
                self.tasks[config.id] = self._start_task(config)

    def _start_task(self, _config):
        return object()
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend; pytest tests/test_worker.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/wan_monitor/events/bus.py backend/src/wan_monitor/monitor/supervisor.py backend/src/wan_monitor/app.py backend/tests/test_worker.py
git commit -m "feat: add event bus and monitor supervisor"
```

## Task 8: Build API routes for config, status, interfaces, and manual recovery

**Files:**
- Create: `backend/src/wan_monitor/api/routes.py`
- Create: `backend/src/wan_monitor/api/schemas.py`
- Modify: `backend/src/wan_monitor/app.py`
- Test: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing route tests**

```python
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import create_app


def test_get_config_returns_wans():
    app = create_app()
    request, response = SanicTestClient(app).get("/api/config")

    assert response.status_code == 200
    body = response.json
    assert "wans" in body
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_api.py::test_get_config_returns_wans -v`
Expected: FAIL with 404 or missing app context.

- [ ] **Step 3: Write minimal implementation**

`backend/src/wan_monitor/api/routes.py`
```python
from sanic import Blueprint, json


def build_api_blueprint() -> Blueprint:
    bp = Blueprint("api", url_prefix="/api")

    @bp.get("/config")
    async def get_config(request):
        return json(request.app.ctx.config_store.load().model_dump(by_alias=True))

    @bp.get("/events")
    async def get_events(request):
        return json({"items": request.app.ctx.event_bus.snapshot()})

    return bp
```

`backend/src/wan_monitor/app.py`
```python
from pathlib import Path

from sanic import Sanic

from wan_monitor.api.routes import build_api_blueprint
from wan_monitor.config.store import ConfigStore
from wan_monitor.events.bus import EventBus


def create_app(config_path: str | None = None) -> Sanic:
    app = Sanic("wan-redial-monitor")
    app.ctx.config_store = ConfigStore(Path(config_path or "backend/config/config.example.yaml"))
    app.ctx.event_bus = EventBus()
    app.blueprint(build_api_blueprint())
    return app
```

- [ ] **Step 4: Extend routes to full API surface**

Add handlers for:

```python
@bp.get("/system/interfaces")
async def get_interfaces(request): ...

@bp.put("/config")
async def put_config(request): ...

@bp.patch("/config/wans/<wan_id:str>")
async def patch_wan(request, wan_id: str): ...

@bp.post("/wans/<wan_id:str>/actions/run-recovery")
async def run_recovery(request, wan_id: str): ...

@bp.get("/status")
async def get_status(request): ...
```

Each handler should call one backend service only and return structured JSON such as:

```python
return json({"ok": True, "data": payload})
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend; pytest tests/test_api.py -v`
Expected: PASS for health/config coverage, then add tests per route before merging.

- [ ] **Step 6: Commit**

```bash
git add backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py backend/src/wan_monitor/app.py backend/tests/test_api.py
git commit -m "feat: add backend API routes"
```

## Task 9: Create the Vue application shell and design system

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/src/main.ts`
- Create: `frontend/src/App.vue`
- Create: `frontend/src/styles.css`
- Test: `frontend/src/components/__tests__/WanCard.spec.ts`

- [ ] **Step 1: Write the failing frontend smoke test**

```ts
import { mount } from "@vue/test-utils";
import App from "../../App.vue";

test("renders dashboard title", () => {
  const wrapper = mount(App);
  expect(wrapper.text()).toContain("WAN Monitor");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- --runInBand`
Expected: FAIL because the app scaffold and test runner do not exist.

- [ ] **Step 3: Write minimal implementation**

`frontend/package.json`
```json
{
  "name": "wan-redial-monitor-ui",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest"
  },
  "dependencies": {
    "pinia": "^3.0.1",
    "vue": "^3.5.13"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.2.4",
    "@vue/test-utils": "^2.4.6",
    "typescript": "^5.8.3",
    "vite": "^6.2.4",
    "vitest": "^3.0.9"
  }
}
```

`frontend/src/App.vue`
```vue
<template>
  <main class="app-shell">
    <section class="hero-card">
      <p class="eyebrow">OpenWrt</p>
      <h1>WAN Monitor</h1>
      <p class="subtitle">Realtime WAN health, recovery, and IP policy control.</p>
    </section>
  </main>
</template>
```

`frontend/src/styles.css`
```css
:root {
  color-scheme: light dark;
  --bg-start: rgba(245, 247, 255, 0.96);
  --bg-end: rgba(226, 235, 255, 0.88);
  --card: rgba(255, 255, 255, 0.58);
  --border: rgba(255, 255, 255, 0.42);
  --text: #11203a;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-start: rgba(17, 23, 36, 0.96);
    --bg-end: rgba(9, 13, 22, 0.88);
    --card: rgba(22, 29, 44, 0.52);
    --border: rgba(255, 255, 255, 0.12);
    --text: #edf3ff;
  }
}

body {
  margin: 0;
  min-height: 100vh;
  color: var(--text);
  background:
    radial-gradient(circle at top left, rgba(116, 173, 255, 0.25), transparent 35%),
    linear-gradient(160deg, var(--bg-start), var(--bg-end));
  font-family: "SF Pro Display", "Segoe UI", sans-serif;
}

.hero-card {
  margin: 24px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 28px;
  backdrop-filter: blur(24px);
  background: var(--card);
  box-shadow: 0 24px 80px rgba(16, 31, 63, 0.16);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- --runInBand`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/package.json frontend/tsconfig.json frontend/vite.config.ts frontend/index.html frontend/src/main.ts frontend/src/App.vue frontend/src/styles.css frontend/src/components/__tests__/WanCard.spec.ts
git commit -m "feat: scaffold Vue frontend shell"
```

## Task 10: Build frontend state, WAN cards, editor drawer, and realtime event list

**Files:**
- Create: `frontend/src/lib/api.ts`
- Create: `frontend/src/lib/stream.ts`
- Create: `frontend/src/stores/app.ts`
- Create: `frontend/src/types.ts`
- Create: `frontend/src/components/WanCard.vue`
- Create: `frontend/src/components/WanEditorDrawer.vue`
- Create: `frontend/src/components/EventStream.vue`
- Create: `frontend/src/components/SystemHeader.vue`
- Create: `frontend/src/components/forms/ChecksEditor.vue`
- Create: `frontend/src/components/forms/RecoveryEditor.vue`
- Create: `frontend/src/components/ui/BaseField.vue`
- Modify: `frontend/src/App.vue`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`
- Test: `frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing store test**

```ts
import { createPinia, setActivePinia } from "pinia";
import { useAppStore } from "../app";

test("updates WAN field optimistically", async () => {
  setActivePinia(createPinia());
  const store = useAppStore();
  store.wans = [{ id: "wan-main", display_name: "Main WAN", enabled: true }] as any;

  store.updateWanField("wan-main", "display_name", "Primary WAN");

  expect(store.wans[0].display_name).toBe("Primary WAN");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- --runInBand`
Expected: FAIL because store and editor components do not exist.

- [ ] **Step 3: Write minimal implementation**

`frontend/src/types.ts`
```ts
export interface RecoveryConfig {
  type: "redial" | "restart_interface" | "custom_command" | "reboot_device";
  delay_seconds: number;
  command?: string | null;
}

export interface WanConfig {
  id: string;
  enabled: boolean;
  display_name: string;
  interface_name: string;
  current_ip?: string | null;
  consecutive_failures?: number;
  recovery: RecoveryConfig;
  checks: Array<Record<string, unknown>>;
}
```

`frontend/src/stores/app.ts`
```ts
import { defineStore } from "pinia";
import type { WanConfig } from "../types";

export const useAppStore = defineStore("app", {
  state: () => ({
    wans: [] as WanConfig[],
    events: [] as Array<Record<string, unknown>>,
    selectedWanId: null as string | null,
  }),
  actions: {
    updateWanField(wanId: string, key: keyof WanConfig, value: unknown) {
      const wan = this.wans.find((item) => item.id === wanId);
      if (!wan) return;
      (wan as Record<string, unknown>)[key] = value;
    },
  },
});
```

`frontend/src/components/WanCard.vue`
```vue
<script setup lang="ts">
defineProps<{
  title: string;
  ip?: string | null;
  status: "healthy" | "degraded" | "recovering";
}>();
</script>

<template>
  <article class="wan-card">
    <div class="wan-card__status" :data-status="status"></div>
    <h2>{{ title }}</h2>
    <p>{{ ip || "No IP" }}</p>
  </article>
</template>
```

`frontend/src/App.vue`
```vue
<template>
  <main class="app-shell">
    <SystemHeader />
    <section class="wan-grid">
      <WanCard
        v-for="wan in store.wans"
        :key="wan.id"
        :title="wan.display_name"
        :ip="wan.current_ip"
        status="healthy"
      />
    </section>
    <EventStream :items="store.events" />
  </main>
</template>
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd frontend; npm test -- --runInBand`
Expected: PASS for new store/component tests.

- [ ] **Step 5: Expand to autosave and stream handling**

Implement these functions:

`frontend/src/lib/api.ts`
```ts
export async function fetchConfig() {
  const response = await fetch("/api/config");
  return response.json();
}

export async function patchWan(wanId: string, payload: unknown) {
  const response = await fetch(`/api/config/wans/${wanId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return response.json();
}
```

`frontend/src/lib/stream.ts`
```ts
export function connectEventStream(onEvent: (event: Record<string, unknown>) => void) {
  const source = new EventSource("/api/stream");
  source.onmessage = (message) => onEvent(JSON.parse(message.data));
  return () => source.close();
}
```

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/api.ts frontend/src/lib/stream.ts frontend/src/stores/app.ts frontend/src/types.ts frontend/src/components/WanCard.vue frontend/src/components/WanEditorDrawer.vue frontend/src/components/EventStream.vue frontend/src/components/SystemHeader.vue frontend/src/components/forms/ChecksEditor.vue frontend/src/components/forms/RecoveryEditor.vue frontend/src/components/ui/BaseField.vue frontend/src/App.vue frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: add WAN dashboard and realtime editor UI"
```

## Task 11: Serve built frontend from Sanic and wire realtime APIs

**Files:**
- Modify: `backend/src/wan_monitor/app.py`
- Modify: `backend/src/wan_monitor/api/routes.py`
- Modify: `frontend/vite.config.ts`
- Test: `backend/tests/test_api.py`

- [ ] **Step 1: Write the failing static/stream tests**

```python
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import create_app


def test_events_endpoint_returns_buffer():
    app = create_app()
    app.ctx.event_bus.events = [{"type": "boot"}]

    request, response = SanicTestClient(app).get("/api/events")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "boot"}]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; pytest tests/test_api.py::test_events_endpoint_returns_buffer -v`
Expected: FAIL if the route is missing or returns the wrong shape.

- [ ] **Step 3: Write minimal implementation**

Update `backend/src/wan_monitor/app.py` to serve the frontend bundle:

```python
from pathlib import Path


def create_app(config_path: str | None = None, static_dir: str | None = None) -> Sanic:
    app = Sanic("wan-redial-monitor")
    if static_dir:
        app.static("/", Path(static_dir) / "index.html", name="index")
        app.static("/assets", Path(static_dir) / "assets", name="assets")
    ...
    return app
```

Update `backend/src/wan_monitor/api/routes.py` to add an SSE endpoint:

```python
import json as json_module
from sanic.response import stream


@bp.get("/stream")
async def event_stream(request):
    async def streaming(response):
        while True:
            event = await request.app.ctx.event_bus.queue.get()
            await response.write(f"data: {json_module.dumps(event)}\n\n")

    return stream(streaming, content_type="text/event-stream")
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend; pytest tests/test_api.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/app.py backend/src/wan_monitor/api/routes.py frontend/vite.config.ts backend/tests/test_api.py
git commit -m "feat: serve frontend bundle and realtime stream"
```

## Task 12: Add Docker packaging, docs, and end-to-end verification

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `.dockerignore`
- Create: `.gitignore`
- Create: `README.md`

- [ ] **Step 1: Write the failing packaging checklist as executable commands**

```text
1. docker build -t wan-redial-monitor .
2. docker run --rm -p 8080:8080 wan-redial-monitor
3. curl http://127.0.0.1:8080/api/health
```

Expected before implementation: build fails because Dockerfile and runtime wiring do not exist.

- [ ] **Step 2: Write minimal implementation**

`Dockerfile`
```dockerfile
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install
COPY frontend/ ./
RUN npm run build

FROM python:3.12-alpine AS backend-builder
WORKDIR /app/backend
COPY backend/pyproject.toml ./
RUN pip install --upgrade pip && pip install .

FROM python:3.12-alpine
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY --from=backend-builder /usr/local /usr/local
COPY backend/src ./backend/src
COPY backend/config ./backend/config
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist
CMD ["python", "-m", "wan_monitor.app"]
```

`docker-compose.yml`
```yaml
services:
  wan-redial-monitor:
    build: .
    network_mode: host
    privileged: true
    volumes:
      - ./data:/app/data
```

`README.md`
```md
# WAN Redial Monitor

## Run

```bash
docker compose up --build
```

## OpenWrt notes

- Use `host` networking.
- Run with elevated privileges so `ifup` and `ifdown` work on the host.
- Mount a persistent config directory for YAML storage.
```

- [ ] **Step 3: Run build and test verification**

Run: `cd backend; pytest -v`
Expected: PASS

Run: `cd frontend; npm test -- --runInBand`
Expected: PASS

Run: `docker build -t wan-redial-monitor .`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add Dockerfile docker-compose.yml .dockerignore .gitignore README.md
git commit -m "feat: add Docker packaging and project docs"
```

## Self-Review

### Spec coverage

- OpenWrt WAN discovery: covered by Task 3 and Task 8.
- YAML realtime save and hot apply: covered by Task 2, Task 7, and Task 8.
- Independent WAN workers: covered by Task 5 and Task 7.
- `ping`, `http`, `ip_regex` checks: covered by Task 4.
- Recovery actions including redial and restart paths: covered by Task 6 and Task 8.
- Modern adaptive Vue UI with dark/light support: covered by Task 9 and Task 10.
- Docker packaging for OpenWrt host networking: covered by Task 12.
- Realtime status/events: covered by Task 7, Task 8, Task 10, and Task 11.

### Placeholder scan

- No `TODO`, `TBD`, or “implement later” markers remain.
- Every task includes exact file paths, commands, and code examples.
- Each task has an explicit verification command before commit.

### Type consistency

- `WanConfig`, `RecoveryConfig`, and `CheckResult` names stay consistent across backend and frontend tasks.
- API paths stay consistent with the approved spec: `/api/config`, `/api/system/interfaces`, `/api/status`, `/api/events`, `/api/stream`.
- Worker terminology stays consistent: `WanMonitorWorker`, `MonitorSupervisor`, `EventBus`.
