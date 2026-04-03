import asyncio
from pathlib import Path
import sys

import pytest
from sanic import Sanic

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.app import create_app
from wan_monitor.events.bus import EventBus
from wan_monitor.events.store import EventStore
from wan_monitor.monitor.runtime import build_wan_checker
from wan_monitor.monitor.supervisor import MonitorSupervisor, diff_wan_ids
from wan_monitor.monitor.worker import WorkerState, WanMonitorWorker, apply_iteration_result
from wan_monitor.recovery.actions import build_redial_commands


class WanConfigStub:
    def __init__(self, wan_id: str, enabled: bool = True, revision: int = 0):
        self.id = wan_id
        self.enabled = enabled
        self.revision = revision

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, WanConfigStub):
            return NotImplemented
        return (
            self.id == other.id
            and self.enabled == other.enabled
            and self.revision == other.revision
        )


class SlottedWanConfigStub:
    __slots__ = ("id", "enabled", "revision")

    def __init__(self, wan_id: str, enabled: bool = True, revision: int = 0):
        self.id = wan_id
        self.enabled = enabled
        self.revision = revision


def test_failure_counter_reaches_threshold():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=0)

    triggered = apply_iteration_result(state=state, iteration_ok=False, now=100)

    assert state.consecutive_failures == 3
    assert triggered is True


def test_success_resets_failure_counter():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=45)

    triggered = apply_iteration_result(state=state, iteration_ok=True, now=100)

    assert state.consecutive_failures == 0
    assert state.cooldown_until == 0
    assert triggered is False


def test_failure_while_in_cooldown_does_not_increment_or_trigger():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=150)

    triggered = apply_iteration_result(state=state, iteration_ok=False, now=100)

    assert state.consecutive_failures == 2
    assert state.cooldown_until == 150
    assert triggered is False


def test_success_during_cooldown_keeps_cooldown_window():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=150)

    triggered = apply_iteration_result(state=state, iteration_ok=True, now=100)

    assert state.consecutive_failures == 0
    assert state.cooldown_until == 150
    assert triggered is False


def test_failure_at_cooldown_boundary_counts_again():
    state = WorkerState(consecutive_failures=2, failure_threshold=3, cooldown_until=100)

    triggered = apply_iteration_result(state=state, iteration_ok=False, now=100)

    assert state.consecutive_failures == 3
    assert state.cooldown_until == 100
    assert triggered is True


def test_diff_wan_ids_returns_start_stop_sets():
    current_ids = {"wan-main", "wan-backup"}
    next_ids = {"wan-main", "wan-mobile"}

    start_ids, stop_ids = diff_wan_ids(current_ids, next_ids)

    assert start_ids == {"wan-mobile"}
    assert stop_ids == {"wan-backup"}


@pytest.mark.asyncio
async def test_apply_config_starts_new_wan():
    supervisor = MonitorSupervisor()

    await supervisor.apply_config([WanConfigStub("wan-main", enabled=True, revision=1)])

    assert set(supervisor.tasks) == {"wan-main"}
    assert supervisor.tasks["wan-main"].config.revision == 1
    assert supervisor.tasks["wan-main"].cancelled is False


@pytest.mark.asyncio
async def test_apply_config_cancels_disabled_or_removed_wan():
    supervisor = MonitorSupervisor()

    await supervisor.apply_config(
        [
            WanConfigStub("wan-main", enabled=True, revision=1),
            WanConfigStub("wan-backup", enabled=True, revision=1),
        ]
    )

    main_task = supervisor.tasks["wan-main"]
    backup_task = supervisor.tasks["wan-backup"]

    await supervisor.apply_config([WanConfigStub("wan-main", enabled=True, revision=1)])
    assert "wan-backup" not in supervisor.tasks
    assert backup_task.cancelled is True

    await supervisor.apply_config([WanConfigStub("wan-main", enabled=False, revision=1)])
    assert "wan-main" not in supervisor.tasks
    assert main_task.cancelled is True


@pytest.mark.asyncio
async def test_apply_config_restarts_mutated_slotted_config_for_same_wan_id():
    supervisor = MonitorSupervisor()

    config = SlottedWanConfigStub("wan-main", enabled=True, revision=1)
    await supervisor.apply_config([config])
    original_task = supervisor.tasks["wan-main"]

    config.revision = 2
    await supervisor.apply_config([config])

    replacement_task = supervisor.tasks["wan-main"]

    assert original_task.cancelled is True
    assert replacement_task is not original_task
    assert replacement_task.config.revision == 2
    assert replacement_task.cancelled is False


@pytest.mark.asyncio
async def test_apply_config_uses_injected_task_factory_for_enabled_wans():
    created_ids: list[str] = []

    class FakeTask:
        def __init__(self, config):
            self.wan_id = config.id
            self.config = config
            self.config_fingerprint = config.revision
            self.cancelled = False

        def cancel(self) -> None:
            self.cancelled = True

    def task_factory(config):
        created_ids.append(config.id)
        return FakeTask(config)

    supervisor = MonitorSupervisor(task_factory=task_factory)

    await supervisor.apply_config(
        [
            WanConfigStub("wan-main", enabled=True, revision=1),
            WanConfigStub("wan-backup", enabled=False, revision=1),
        ]
    )

    assert created_ids == ["wan-main"]
    assert set(supervisor.tasks) == {"wan-main"}


@pytest.mark.asyncio
async def test_shutdown_cancels_all_running_tasks():
    class FakeTask:
        def __init__(self, config):
            self.wan_id = config.id
            self.config = config
            self.config_fingerprint = config.revision
            self.cancelled = False

        def cancel(self) -> None:
            self.cancelled = True

    supervisor = MonitorSupervisor(task_factory=lambda config: FakeTask(config))
    await supervisor.apply_config(
        [
            WanConfigStub("wan-main", enabled=True, revision=1),
            WanConfigStub("wan-backup", enabled=True, revision=1),
        ]
    )

    running_tasks = list(supervisor.tasks.values())
    await supervisor.shutdown()

    assert supervisor.tasks == {}
    assert all(task.cancelled for task in running_tasks)


@pytest.mark.asyncio
async def test_event_bus_bounds_history_and_queue():
    bus = EventBus(buffer_size=2)

    await bus.publish({"id": 1})
    await bus.publish({"id": 2})
    await bus.publish({"id": 3})

    assert bus.snapshot() == [{"id": 2}, {"id": 3}]
    assert bus.queue.maxsize == 2
    assert bus.queue.qsize() == 2
    assert [await bus.queue.get(), await bus.queue.get()] == [{"id": 2}, {"id": 3}]
    bus.queue.task_done()
    bus.queue.task_done()
    await asyncio.wait_for(bus.queue.join(), timeout=0.1)


@pytest.mark.asyncio
async def test_event_bus_resize_keeps_most_recent_history_and_queue_entries():
    bus = EventBus(buffer_size=4)

    await bus.publish({"id": 1})
    await bus.publish({"id": 2})
    await bus.publish({"id": 3})
    await bus.publish({"id": 4})

    bus.resize_buffer(2)

    assert bus.snapshot() == [{"id": 3}, {"id": 4}]
    assert bus.queue.maxsize == 2
    assert bus.queue.qsize() == 2
    assert [await bus.queue.get(), await bus.queue.get()] == [{"id": 3}, {"id": 4}]
    bus.queue.task_done()
    bus.queue.task_done()
    await asyncio.wait_for(bus.queue.join(), timeout=0.1)


def test_event_store_persists_and_returns_recent_events(tmp_path: Path):
    store = EventStore(tmp_path / "events.db")

    first = store.append({"type": "first"})
    second = store.append({"type": "second"})

    assert first["event_id"] == 1
    assert second["event_id"] == 2
    assert [event["type"] for event in store.recent(10)] == ["first", "second"]


def test_event_store_trims_oldest_events_when_limit_exceeded(tmp_path: Path):
    store = EventStore(tmp_path / "events.db")

    store.append({"type": "first"})
    store.append({"type": "second"})
    store.append({"type": "third"})
    store.trim_to_limit(2)

    assert [event["type"] for event in store.recent(10)] == ["second", "third"]


@pytest.mark.asyncio
async def test_event_bus_broadcasts_to_all_subscribers():
    bus = EventBus(buffer_size=2)
    first = bus.subscribe()
    second = bus.subscribe()

    await bus.publish({"id": 1})

    assert await first.get() == {"id": 1}
    assert await second.get() == {"id": 1}
    bus.unsubscribe(first)
    bus.unsubscribe(second)


def test_create_app_attaches_event_bus_and_supervisor():
    app: Sanic = create_app()

    assert hasattr(app.ctx, "event_bus")
    assert hasattr(app.ctx, "monitor_supervisor")


@pytest.mark.asyncio
async def test_run_iteration_publishes_event_and_triggers_recovery():
    class WanConfig:
        id = "wan-main"
        display_name = "Main WAN"
        failure_threshold = 2
        cooldown_seconds = 60

    async def fake_checker(_wan_config):
        return type("Result", (), {"ok": False, "reason": "ping failed"})()

    class FakeEventBus:
        def __init__(self):
            self.events = []

        async def publish(self, event):
            self.events.append(event)

    recovery_calls = []

    async def fake_recovery_runner(wan_config, reason):
        recovery_calls.append((wan_config.id, reason))
        return True, []

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )
    worker.state.consecutive_failures = 1

    await worker.run_iteration()

    assert worker.state.consecutive_failures == 0
    assert worker.state.cooldown_until == 160
    assert worker.event_bus.events == [
        {
            "type": "check_result",
            "wan_id": "wan-main",
            "wan_display_name": "Main WAN",
            "ok": False,
            "reason": "ping failed",
            "reason_code": None,
            "reason_params": {},
        },
        {
            "type": "recovery_started",
            "wan_id": "wan-main",
            "wan_display_name": "Main WAN",
            "recovery_type": None,
            "commands": [],
            "recovery_details": {
                "connection_mode": "host",
            },
        },
        {
            "type": "recovery_finished",
            "wan_id": "wan-main",
            "wan_display_name": "Main WAN",
            "ok": True,
            "recovery_type": None,
            "commands": [],
            "recovery_details": {
                "connection_mode": "host",
            },
            "results": [],
        },
    ]
    assert recovery_calls == [("wan-main", "ping failed")]


@pytest.mark.asyncio
async def test_run_loops_once_with_interval_and_can_stop_deterministically():
    class WanConfig:
        id = "wan-main"
        display_name = "Main WAN"
        failure_threshold = 3
        cooldown_seconds = 60
        check_interval_seconds = 15

    run_iterations = []

    async def fake_checker(_wan_config):
        run_iterations.append("iteration")
        return type("Result", (), {"ok": True, "reason": "ok"})()

    class FakeEventBus:
        def __init__(self):
            self.events = []

        async def publish(self, event):
            self.events.append(event)

    async def fake_recovery_runner(_wan_config, _reason):
        raise AssertionError("recovery should not run")

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    sleeps = []

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )

    await worker.run(stop_after_iterations=2, sleep=fake_sleep)

    assert run_iterations == ["iteration", "iteration"]
    assert worker.event_bus.events == [
        {
            "type": "check_result",
            "wan_id": "wan-main",
            "wan_display_name": "Main WAN",
            "ok": True,
            "reason": "ok",
            "reason_code": None,
            "reason_params": {},
        },
        {
            "type": "check_result",
            "wan_id": "wan-main",
            "wan_display_name": "Main WAN",
            "ok": True,
            "reason": "ok",
            "reason_code": None,
            "reason_params": {},
        },
    ]
    assert sleeps == [15]


@pytest.mark.asyncio
async def test_build_wan_checker_emits_all_check_results_and_supports_any_mode(monkeypatch):
    class PingCheck:
        type = "ping"
        enabled = True
        targets = ["223.5.5.5"]
        timeout_seconds = 3

    class HttpCheck:
        type = "http"
        enabled = True
        urls = ["https://example.com/generate_204"]
        timeout_seconds = 5
        allowed_status_codes = [204]

    class WanConfig:
        interface_name = "wan"
        checks = [PingCheck(), HttpCheck()]
        check_mode = "any"

    async def fake_run_ping(_target: str, _timeout_seconds: int, **kwargs):
        return type(
            "PingResult",
            (),
            {
                "ok": False,
                "reason": "ping failed",
                "reason_code": "monitor.check.ping.failed",
                "reason_params": {"target": "223.5.5.5"},
            },
        )()

    async def fake_run_http(_url: str, _timeout_seconds: int, _allowed_status_codes: list[int], **kwargs):
        return type(
            "HttpResult",
            (),
            {
                "ok": True,
                "reason": "http ok",
                "reason_code": "monitor.check.http.ok",
                "reason_params": {"url": "https://example.com/generate_204", "status_code": 204},
            },
        )()

    monkeypatch.setattr("wan_monitor.monitor.runtime.run_ping", fake_run_ping)
    monkeypatch.setattr("wan_monitor.monitor.runtime.run_http", fake_run_http)

    checker = build_wan_checker(lambda: {"interface": [{"interface": "wan"}]})
    result = await checker(WanConfig())

    assert result.ok is True
    assert result.reason_code == "monitor.check.aggregate.any_succeeded"
    assert [event["check_type"] for event in result.events] == ["ping", "http"]
    assert [event["ok"] for event in result.events] == [False, True]


@pytest.mark.asyncio
async def test_build_wan_checker_passes_interface_binding_to_ping_and_http(monkeypatch):
    captured: dict[str, object] = {}

    class PingCheck:
        type = "ping"
        enabled = True
        targets = ["223.5.5.5"]
        timeout_seconds = 3

    class HttpCheck:
        type = "http"
        enabled = True
        urls = ["https://example.com/generate_204"]
        timeout_seconds = 5
        allowed_status_codes = [204]

    class WanConfig:
        interface_name = "wan"
        checks = [PingCheck(), HttpCheck()]
        check_mode = "all"

    async def fake_run_ping(_target: str, _timeout_seconds: int, **kwargs):
        captured["ping"] = kwargs
        return type(
            "PingResult",
            (),
            {
                "ok": True,
                "reason": "ping ok",
                "reason_code": "monitor.check.ping.ok",
                "reason_params": {"target": "223.5.5.5"},
            },
        )()

    async def fake_run_http(_url: str, _timeout_seconds: int, _allowed_status_codes: list[int], **kwargs):
        captured["http"] = kwargs
        return type(
            "HttpResult",
            (),
            {
                "ok": True,
                "reason": "http ok",
                "reason_code": "monitor.check.http.ok",
                "reason_params": {"url": "https://example.com/generate_204", "status_code": 204},
            },
        )()

    monkeypatch.setattr("wan_monitor.monitor.runtime.run_ping", fake_run_ping)
    monkeypatch.setattr("wan_monitor.monitor.runtime.run_http", fake_run_http)

    executor = object()
    checker = build_wan_checker(lambda: {"interface": [{"interface": "wan"}]}, executor=executor)
    result = await checker(WanConfig())

    assert result.ok is True
    assert captured["ping"]["interface_name"] == "wan"
    assert captured["ping"]["bind_interface_name"] == "wan"
    assert captured["ping"]["tool"] == "ping"
    assert captured["ping"]["executor"] is executor
    assert captured["http"]["interface_name"] == "wan"
    assert captured["http"]["bind_interface_name"] == "wan"
    assert captured["http"]["tool"] == "curl"
    assert captured["http"]["executor"] is executor


@pytest.mark.asyncio
async def test_build_wan_checker_includes_interface_binding_and_command_in_check_events(monkeypatch):
    class PingCheck:
        type = "ping"
        enabled = True
        targets = ["223.5.5.5"]
        timeout_seconds = 3

    class WanConfig:
        interface_name = "wan1"
        checks = [PingCheck()]
        check_mode = "all"

    async def fake_run_ping(_target: str, _timeout_seconds: int, **kwargs):
        return type(
            "PingResult",
            (),
            {
                "ok": True,
                "reason": "ping ok",
                "reason_code": "monitor.check.ping.ok",
                "reason_params": {"target": "223.5.5.5"},
                "command": ["ping", "-I", "eth0", "-c", "1", "-W", "3", "223.5.5.5"],
                "interface_name": kwargs.get("interface_name"),
                "device_name": kwargs.get("bind_interface_name"),
                "runtime_interface_name": kwargs.get("bind_interface_name"),
            },
        )()

    monkeypatch.setattr("wan_monitor.monitor.runtime.run_ping", fake_run_ping)

    checker = build_wan_checker(lambda: {"interface": [{"interface": "wan1", "device": "eth0"}]})
    result = await checker(WanConfig())

    assert result.ok is True
    assert result.events[0]["interface_name"] == "wan1"
    assert result.events[0]["device_name"] == "eth0"
    assert result.events[0]["runtime_interface_name"] == "eth0"
    assert result.events[0]["command"] == ["ping", "-I", "eth0", "-c", "1", "-W", "3", "223.5.5.5"]
    assert result.events[0]["reason_params"]["interface_name"] == "wan1"


@pytest.mark.asyncio
async def test_build_wan_checker_uses_runtime_interface_name_for_pppoe_bindings(monkeypatch):
    captured: dict[str, object] = {}

    class PingCheck:
        type = "ping"
        enabled = True
        targets = ["223.5.5.5"]
        timeout_seconds = 3

    class WanConfig:
        interface_name = "wan"
        checks = [PingCheck()]
        check_mode = "all"

    async def fake_run_ping(_target: str, _timeout_seconds: int, **kwargs):
        captured.update(kwargs)
        return type(
            "PingResult",
            (),
            {
                "ok": True,
                "reason": "ping ok",
                "reason_code": "monitor.check.ping.ok",
                "reason_params": {"target": "223.5.5.5"},
                "command": ["ping", "-I", "pppoe-wan", "-c", "1", "-W", "3", "223.5.5.5"],
                "interface_name": kwargs.get("interface_name"),
                "device_name": "eth0",
                "runtime_interface_name": kwargs.get("bind_interface_name"),
            },
        )()

    monkeypatch.setattr("wan_monitor.monitor.runtime.run_ping", fake_run_ping)

    checker = build_wan_checker(
        lambda: {
            "interface": [
                {
                    "interface": "wan",
                    "device": "eth0",
                    "l3_device": "pppoe-wan",
                    "ipv4-address": [{"address": "198.51.100.10"}],
                }
            ]
        }
    )
    result = await checker(WanConfig())

    assert result.ok is True
    assert captured["bind_interface_name"] == "pppoe-wan"
    assert result.events[0]["runtime_interface_name"] == "pppoe-wan"
    assert result.events[0]["device_name"] == "eth0"


@pytest.mark.asyncio
async def test_build_wan_checker_includes_ip_regex_reason_details():
    class IpRegexCheck:
        type = "ip_regex"
        enabled = True
        mode = "allow"
        patterns = ["^10\\.10\\.11\\."]
        ipv4_only = True

    class WanConfig:
        interface_name = "wan1"
        checks = [IpRegexCheck()]
        check_mode = "all"

    checker = build_wan_checker(
        lambda: {
            "interface": [
                {
                    "interface": "wan1",
                    "device": "eth0",
                    "ipv4-address": [{"address": "10.10.11.10"}],
                }
            ]
        }
    )
    result = await checker(WanConfig())

    assert result.ok is True
    assert result.events[0]["check_type"] == "ip_regex"
    assert result.events[0]["reason_params"] == {
        "current_ip": "10.10.11.10",
        "mode": "allow",
        "patterns": ["^10\\.10\\.11\\."],
        "matched_pattern": "^10\\.10\\.11\\.",
        "ipv4_only": True,
    }


@pytest.mark.asyncio
async def test_worker_publishes_every_enabled_check_result_before_recovery():
    class WanConfig:
        id = "wan-main"
        display_name = "Main WAN"
        failure_threshold = 1
        cooldown_seconds = 60

    checker_result = type(
        "CheckerResult",
        (),
        {
            "ok": False,
            "reason": "aggregate failed",
            "reason_code": "monitor.check.aggregate.all_failed",
            "reason_params": {},
            "events": [
                {
                    "type": "check_result",
                    "check_type": "ping",
                    "ok": True,
                    "reason": "ping ok",
                    "reason_code": "monitor.check.ping.ok",
                    "reason_params": {"target": "223.5.5.5"},
                },
                {
                    "type": "check_result",
                    "check_type": "http",
                    "ok": False,
                    "reason": "http failed",
                    "reason_code": "monitor.check.http.failed_status",
                    "reason_params": {"url": "https://example.com", "status_code": 500},
                },
            ],
        },
    )()

    async def fake_checker(_wan_config):
        return checker_result

    class FakeEventBus:
        def __init__(self):
            self.events = []

        async def publish(self, event):
            self.events.append(event)

    recovery_calls = []

    async def fake_recovery_runner(wan_config, reason):
        recovery_calls.append((wan_config.id, reason))
        return True, []

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )

    await worker.run_iteration()

    assert [event["type"] for event in worker.event_bus.events] == [
        "check_result",
        "check_result",
        "recovery_started",
        "recovery_finished",
    ]
    assert [event["check_type"] for event in worker.event_bus.events[:2]] == ["ping", "http"]
    assert worker.event_bus.events[0]["wan_id"] == "wan-main"
    assert worker.event_bus.events[1]["wan_display_name"] == "Main WAN"
    assert recovery_calls == [("wan-main", "aggregate failed")]


@pytest.mark.asyncio
async def test_worker_publishes_automatic_recovery_lifecycle_events():
    class RecoveryConfig:
        type = type("RecoveryType", (), {"value": "redial"})()
        delay_seconds = 0

    class WanConfig:
        id = "wan-main"
        display_name = "Main WAN"
        interface_name = "wan1"
        failure_threshold = 1
        cooldown_seconds = 60
        recovery = RecoveryConfig()

    checker_result = type(
        "CheckerResult",
        (),
        {
            "ok": False,
            "reason": "aggregate failed",
            "reason_code": "monitor.check.aggregate.all_failed",
            "reason_params": {},
            "events": [
                {
                    "type": "check_result",
                    "check_type": "ping",
                    "ok": False,
                    "reason": "ping failed",
                    "reason_code": "monitor.check.ping.failed",
                    "reason_params": {"target": "233.5.5.5"},
                }
            ],
        },
    )()

    async def fake_checker(_wan_config):
        return checker_result

    class FakeEventBus:
        def __init__(self):
            self.events = []

        async def publish(self, event):
            self.events.append(event)

    async def fake_recovery_runner(_wan_config, _reason):
        return True, [{"command": ["ifdown", "wan"], "returncode": 0, "stdout": "", "stderr": ""}]

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )

    await worker.run_iteration()

    assert [event["type"] for event in worker.event_bus.events] == [
        "check_result",
        "recovery_started",
        "recovery_finished",
    ]
    assert worker.event_bus.events[1]["wan_id"] == "wan-main"
    assert worker.event_bus.events[1]["commands"] == build_redial_commands("wan1", 0, tool="ubus")
    assert worker.event_bus.events[1]["recovery_details"] == {
        "connection_mode": "host",
        "recovery_scope": "logical_wan",
        "logical_interface_name": "wan1",
        "recovery_tool": "ubus",
    }
    assert worker.event_bus.events[2]["ok"] is True
    assert worker.event_bus.events[2]["commands"] == build_redial_commands("wan1", 0, tool="ubus")
    assert worker.event_bus.events[2]["recovery_details"] == worker.event_bus.events[1]["recovery_details"]


@pytest.mark.asyncio
async def test_worker_publishes_mode_aware_reboot_recovery_details():
    class RecoveryConfig:
        type = type("RecoveryType", (), {"value": "reboot_device"})()
        delay_seconds = 0

    class WanConfig:
        id = "wan-main"
        display_name = "Main WAN"
        interface_name = "wan1"
        failure_threshold = 1
        cooldown_seconds = 60
        recovery = RecoveryConfig()

    checker_result = type(
        "CheckerResult",
        (),
        {
            "ok": False,
            "reason": "aggregate failed",
            "reason_code": "monitor.check.aggregate.all_failed",
            "reason_params": {},
        },
    )()

    async def fake_checker(_wan_config):
        return checker_result

    class FakeEventBus:
        def __init__(self):
            self.events = []

        async def publish(self, event):
            self.events.append(event)

    async def fake_recovery_runner(_wan_config, _reason):
        return True, [{"command": ["reboot"], "returncode": 0, "stdout": "", "stderr": ""}]

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        recovery_command_builder=lambda _wan: [["reboot"]],
        recovery_details_builder=lambda _wan: {
            "connection_mode": "ssh",
            "recovery_scope": "device",
            "reboot_strategy": "ssh_reboot",
        },
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )

    await worker.run_iteration()

    assert worker.event_bus.events[1]["commands"] == [["reboot"]]
    assert worker.event_bus.events[1]["recovery_details"] == {
        "connection_mode": "ssh",
        "recovery_scope": "device",
        "reboot_strategy": "ssh_reboot",
    }
