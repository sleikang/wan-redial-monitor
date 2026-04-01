from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.monitor.worker import WorkerState, WanMonitorWorker, apply_iteration_result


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


@pytest.mark.asyncio
async def test_run_iteration_publishes_event_and_triggers_recovery():
    class WanConfig:
        id = "wan-main"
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
    assert worker.event_bus.events == [{"type": "check_result", "wan_id": "wan-main", "ok": False}]
    assert recovery_calls == [("wan-main", "ping failed")]


@pytest.mark.asyncio
async def test_run_loops_once_with_interval_and_can_stop_deterministically():
    class WanConfig:
        id = "wan-main"
        failure_threshold = 3
        cooldown_seconds = 60
        check_interval_seconds = 15

    run_iterations = []

    async def fake_checker(_wan_config):
        return type("Result", (), {"ok": True, "reason": "ok"})()

    class FakeEventBus:
        async def publish(self, event):
            events.append(event)

    async def fake_recovery_runner(_wan_config, _reason):
        raise AssertionError("recovery should not run")

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    async def fake_run_iteration():
        run_iterations.append("iteration")

    sleeps = []

    worker = WanMonitorWorker(
        wan_config=WanConfig(),
        checker=fake_checker,
        recovery_runner=fake_recovery_runner,
        event_bus=FakeEventBus(),
        clock=lambda: 100,
    )
    worker.run_iteration = fake_run_iteration  # type: ignore[method-assign]

    await worker.run(stop_after_iterations=2, sleep=fake_sleep)

    assert run_iterations == ["iteration", "iteration"]
    assert sleeps == [15]
