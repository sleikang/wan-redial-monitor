from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Awaitable, Callable, Protocol

from wan_monitor.recovery.actions import build_recovery_plan


@dataclass(slots=True)
class WorkerState:
    consecutive_failures: int
    failure_threshold: int
    cooldown_until: int
    last_result: str | None = None
    last_check_ok: bool | None = None


def apply_iteration_result(state: WorkerState, iteration_ok: bool, now: int) -> bool:
    if iteration_ok:
        state.consecutive_failures = 0
        if now >= state.cooldown_until:
            state.cooldown_until = 0
        return False

    if now < state.cooldown_until:
        return False

    state.consecutive_failures += 1
    return state.consecutive_failures >= state.failure_threshold


class Checker(Protocol):
    def __call__(self, wan_config: object) -> Awaitable[object]: ...


class RecoveryRunner(Protocol):
    def __call__(self, wan_config: object, reason: str) -> Awaitable[object]: ...


class EventBus(Protocol):
    async def publish(self, event: dict) -> None: ...


class Clock(Protocol):
    def __call__(self) -> int: ...


class WanMonitorWorker:
    def __init__(
        self,
        wan_config: object,
        checker: Checker,
        recovery_runner: RecoveryRunner,
        event_bus: EventBus,
        clock: Clock,
        recovery_command_builder: Callable[[object], list[list[str]]] | None = None,
        recovery_details_builder: Callable[[object], dict[str, object]] | None = None,
    ) -> None:
        self.wan_config = wan_config
        self.checker = checker
        self.recovery_runner = recovery_runner
        self.recovery_command_builder = recovery_command_builder or _build_recovery_commands_for_event
        self.recovery_details_builder = recovery_details_builder or _build_recovery_details_for_event
        self.event_bus = event_bus
        self.clock = clock
        self.state = WorkerState(
            consecutive_failures=0,
            failure_threshold=getattr(wan_config, "failure_threshold"),
            cooldown_until=0,
        )

    async def run_iteration(self) -> None:
        result = await self.checker(self.wan_config)
        now = self.clock()
        self.state.last_check_ok = bool(getattr(result, "ok"))
        self.state.last_result = "ok" if self.state.last_check_ok else "error"
        triggered = apply_iteration_result(
            state=self.state,
            iteration_ok=bool(getattr(result, "ok")),
            now=now,
        )

        events = getattr(result, "events", None)
        if isinstance(events, list) and events:
            for event in events:
                await self.event_bus.publish(
                    {
                        "wan_id": getattr(self.wan_config, "id"),
                        "wan_display_name": getattr(self.wan_config, "display_name", None),
                        **event,
                    }
                )
        else:
            await self.event_bus.publish(
                {
                    "type": "check_result",
                    "wan_id": getattr(self.wan_config, "id"),
                    "wan_display_name": getattr(self.wan_config, "display_name", None),
                    "ok": bool(getattr(result, "ok")),
                    "reason": getattr(result, "reason", ""),
                    "reason_code": getattr(result, "reason_code", None),
                    "reason_params": getattr(result, "reason_params", {}),
                }
            )

        if triggered:
            recovery_type = getattr(getattr(self.wan_config, "recovery", None), "type", None)
            recovery_type_value = getattr(recovery_type, "value", recovery_type)
            pending_commands = self.recovery_command_builder(self.wan_config)
            recovery_details = self.recovery_details_builder(self.wan_config)
            await self.event_bus.publish(
                {
                    "type": "recovery_started",
                    "wan_id": getattr(self.wan_config, "id"),
                    "wan_display_name": getattr(self.wan_config, "display_name", None),
                    "recovery_type": recovery_type_value,
                    "commands": pending_commands,
                    "recovery_details": recovery_details,
                }
            )
            ok, results = await self.recovery_runner(self.wan_config, getattr(result, "reason", ""))
            await self.event_bus.publish(
                {
                    "type": "recovery_finished",
                    "wan_id": getattr(self.wan_config, "id"),
                    "wan_display_name": getattr(self.wan_config, "display_name", None),
                    "ok": ok,
                    "recovery_type": recovery_type_value,
                    "commands": pending_commands,
                    "recovery_details": recovery_details,
                    "results": results,
                }
            )
            self.state.cooldown_until = now + getattr(self.wan_config, "cooldown_seconds")
            self.state.consecutive_failures = 0

    async def run(
        self,
        stop_after_iterations: int | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        interval_seconds = getattr(self.wan_config, "check_interval_seconds")
        iterations = 0

        while stop_after_iterations is None or iterations < stop_after_iterations:
            await self.run_iteration()
            iterations += 1

            if stop_after_iterations is None or iterations < stop_after_iterations:
                await sleep(interval_seconds)


def _build_recovery_commands_for_event(
    wan_config: object,
    *,
    tool: str = "ubus",
    connection_mode: str = "host",
) -> list[list[str]]:
    return _build_recovery_plan_for_event(
        wan_config,
        tool=tool,
        connection_mode=connection_mode,
    )[0]


def _build_recovery_details_for_event(
    wan_config: object,
    *,
    tool: str = "ubus",
    connection_mode: str = "host",
) -> dict[str, object]:
    return _build_recovery_plan_for_event(
        wan_config,
        tool=tool,
        connection_mode=connection_mode,
    )[1]


def _build_recovery_plan_for_event(
    wan_config: object,
    *,
    tool: str = "ubus",
    connection_mode: str = "host",
) -> tuple[list[list[str]], dict[str, object]]:
    recovery = getattr(wan_config, "recovery", None)
    recovery_type = getattr(recovery, "type", None)
    recovery_type_value = getattr(recovery_type, "value", recovery_type)
    if recovery_type_value is None:
        return [], {"connection_mode": connection_mode}
    return build_recovery_plan(
        recovery_type=recovery_type_value,
        interface_name=getattr(wan_config, "interface_name"),
        delay_seconds=getattr(recovery, "delay_seconds", 0),
        connection_mode=connection_mode,
        tool=tool,
        command=getattr(recovery, "command", None),
    )
