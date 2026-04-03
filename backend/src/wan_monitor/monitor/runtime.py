from __future__ import annotations

import asyncio
import contextlib
import time
from dataclasses import dataclass, field
from typing import Any, Callable

from wan_monitor.device.openwrt import normalize_interface_discovery_snapshot, parse_interface_dump
from wan_monitor.monitor.checks import evaluate_ip_regex, run_http, run_ping
from wan_monitor.monitor.models import CheckResult
from wan_monitor.monitor.worker import (
    WanMonitorWorker,
    _build_recovery_commands_for_event,
    _build_recovery_details_for_event,
)
from wan_monitor.recovery.actions import build_recovery_plan, run_command_sequence


@dataclass(slots=True)
class AggregatedCheckResult(CheckResult):
    events: list[dict[str, Any]] = field(default_factory=list)


def build_wan_checker(
    interface_dump_provider: Callable[[], object],
    executor: Any | None = None,
    ping_tool: str = "ping",
    http_tool: str = "curl",
) -> Callable[[object], asyncio.Future[CheckResult]]:
    async def checker(wan_config: object) -> CheckResult:
        interface_name = getattr(wan_config, "interface_name")
        runtime_details = _resolve_interface_runtime(interface_dump_provider, interface_name)
        current_ip = runtime_details["current_ip"]
        bind_interface_name = runtime_details["bind_interface_name"]
        device_name = runtime_details["device_name"]
        check_results: list[tuple[str, CheckResult]] = []

        for check in getattr(wan_config, "checks", []):
            if not getattr(check, "enabled", True):
                continue

            if getattr(check, "type", "") == "ping":
                result = await _run_ping_check(
                    check,
                    interface_name=interface_name,
                    bind_interface_name=bind_interface_name,
                    ping_tool=ping_tool,
                    executor=executor,
                )
            elif getattr(check, "type", "") == "http":
                result = await _run_http_check(
                    check,
                    interface_name=interface_name,
                    bind_interface_name=bind_interface_name,
                    http_tool=http_tool,
                    executor=executor,
                )
            elif getattr(check, "type", "") == "ip_regex":
                result = evaluate_ip_regex(
                    current_ip=current_ip,
                    mode=getattr(check, "mode"),
                    patterns=list(getattr(check, "patterns", [])),
                    ipv4_only=bool(getattr(check, "ipv4_only", False)),
                )
            else:
                continue

            check_results.append((getattr(check, "type", "unknown"), result))

        if check_results:
            check_mode = getattr(wan_config, "check_mode", "all")
            success_count = sum(1 for _, result in check_results if result.ok)
            total_count = len(check_results)
            if check_mode == "any":
                aggregate = CheckResult.from_code(
                    success_count > 0,
                    "monitor.check.aggregate.any_succeeded"
                    if success_count > 0
                    else "monitor.check.aggregate.any_failed",
                    success_count=success_count,
                    total_count=total_count,
                )
            else:
                aggregate = CheckResult.from_code(
                    success_count == total_count,
                    "monitor.check.aggregate.all_succeeded"
                    if success_count == total_count
                    else "monitor.check.aggregate.all_failed",
                    success_count=success_count,
                    total_count=total_count,
                )

            return AggregatedCheckResult(
                ok=aggregate.ok,
                reason=aggregate.reason,
                reason_code=aggregate.reason_code,
                reason_params=aggregate.reason_params,
                events=[
                    {
                        "type": "check_result",
                        "check_type": check_type,
                        "ok": result.ok,
                        "reason": result.reason,
                        "reason_code": result.reason_code,
                        "reason_params": {
                            **result.reason_params,
                            **(
                                {"interface_name": getattr(result, "interface_name", None)}
                                if getattr(result, "interface_name", None)
                                else {}
                            ),
                            **(
                                {"device_name": getattr(result, "device_name", None)}
                                if getattr(result, "device_name", None)
                                else {}
                            ),
                            **(
                                {"runtime_interface_name": getattr(result, "runtime_interface_name", None)}
                                if getattr(result, "runtime_interface_name", None)
                                else {}
                            ),
                        },
                        **(
                            {"interface_name": getattr(result, "interface_name", None)}
                            if getattr(result, "interface_name", None)
                            else {}
                        ),
                        **(
                            {"device_name": getattr(result, "device_name", None)}
                            if getattr(result, "device_name", None)
                            else {}
                        ),
                        **(
                            {"runtime_interface_name": getattr(result, "runtime_interface_name", None)}
                            if getattr(result, "runtime_interface_name", None)
                            else {}
                        ),
                        **(
                            {"command": getattr(result, "command", None)}
                            if getattr(result, "command", None)
                            else {}
                        ),
                    }
                    for check_type, result in check_results
                ],
            )

        return CheckResult.from_code(True, "monitor.check.none_enabled")

    return checker


@dataclass(slots=True)
class RunningMonitorTask:
    wan_id: str
    config: object
    config_fingerprint: object
    handle: asyncio.Task[None]
    worker: WanMonitorWorker
    cancelled: bool = False

    def cancel(self) -> None:
        self.cancelled = True
        self.handle.cancel()

    @property
    def consecutive_failures(self) -> int:
        return self.worker.state.consecutive_failures

    @property
    def last_result(self) -> str | None:
        return self.worker.state.last_result

    @property
    def last_check_ok(self) -> bool | None:
        return self.worker.state.last_check_ok


def build_monitor_task_factory(
    *,
    event_bus: Any,
    interface_dump_provider: Callable[[], object],
    fingerprint_value: Callable[[object], object],
    system_executor: Any | None = None,
    connection_mode: str = "host",
    ping_tool: str = "ping",
    http_tool: str = "curl",
    redial_tool: str = "ubus",
    restart_interface_tool: str = "ubus",
) -> Callable[[object], RunningMonitorTask]:
    checker = build_wan_checker(
        interface_dump_provider,
        executor=system_executor,
        ping_tool=ping_tool,
        http_tool=http_tool,
    )

    def resolve_recovery_tool(wan_config: object) -> str:
        recovery = getattr(wan_config, "recovery", None)
        recovery_type = getattr(getattr(recovery, "type", None), "value", getattr(recovery, "type", None))
        if recovery_type == "restart_interface":
            return restart_interface_tool
        return redial_tool

    def task_factory(config: object) -> RunningMonitorTask:
        worker = WanMonitorWorker(
            wan_config=config,
            checker=checker,
            recovery_runner=lambda wan_config, reason: run_wan_recovery(
                wan_config,
                reason,
                executor=system_executor,
                connection_mode=connection_mode,
                recovery_tool=resolve_recovery_tool(wan_config),
            ),
            recovery_command_builder=lambda wan_config: _build_recovery_commands_for_event(
                wan_config,
                tool=resolve_recovery_tool(wan_config),
                connection_mode=connection_mode,
            ),
            recovery_details_builder=lambda wan_config: _build_recovery_details_for_event(
                wan_config,
                tool=resolve_recovery_tool(wan_config),
                connection_mode=connection_mode,
            ),
            event_bus=event_bus,
            clock=lambda: int(time.time()),
        )

        async def runner() -> None:
            try:
                await worker.run()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                with contextlib.suppress(Exception):
                    await event_bus.publish(
                        {
                            "type": "monitoring_error",
                            "wan_id": getattr(config, "id", None),
                            "wan_display_name": getattr(config, "display_name", None),
                            "details": f"{exc.__class__.__name__}: {exc}",
                        }
                    )

        handle = asyncio.create_task(runner(), name=f"wan-monitor:{getattr(config, 'id', 'unknown')}")
        return RunningMonitorTask(
            wan_id=getattr(config, "id"),
            config=config,
            config_fingerprint=fingerprint_value(config),
            handle=handle,
            worker=worker,
        )

    return task_factory


async def run_wan_recovery(
    wan_config: object,
    _reason: str,
    *,
    executor: Any | None = None,
    connection_mode: str = "host",
    recovery_tool: str = "ubus",
) -> tuple[bool, list[dict[str, Any]]]:
    commands, _details = build_recovery_plan(
        recovery_type=getattr(getattr(wan_config, "recovery"), "type", "restart_interface"),
        interface_name=getattr(wan_config, "interface_name"),
        delay_seconds=getattr(getattr(wan_config, "recovery"), "delay_seconds", 0),
        connection_mode=connection_mode,
        tool=recovery_tool,
        command=getattr(getattr(wan_config, "recovery"), "command", None),
    )
    return await run_command_sequence(commands, executor=executor)


def _resolve_interface_runtime(
    interface_dump_provider: Callable[[], object],
    interface_name: str,
) -> dict[str, str | None]:
    snapshot = normalize_interface_discovery_snapshot(interface_dump_provider())
    interfaces = parse_interface_dump(snapshot["dump"])
    for interface in interfaces:
        if interface.get("interface_name") == interface_name:
            ipv4 = interface.get("ipv4")
            return {
                "current_ip": str(ipv4[0]) if isinstance(ipv4, list) and ipv4 else None,
                "device_name": str(interface.get("device_name")) if interface.get("device_name") else None,
                "runtime_interface_name": str(
                    interface.get("runtime_interface_name") or interface.get("device_name") or interface_name
                ),
                "bind_interface_name": str(
                    interface.get("runtime_interface_name") or interface.get("device_name") or interface_name
                ),
            }
    return {
        "current_ip": None,
        "device_name": None,
        "runtime_interface_name": interface_name,
        "bind_interface_name": interface_name,
    }


async def _run_ping_check(
    check: object,
    *,
    interface_name: str,
    bind_interface_name: str | None,
    ping_tool: str,
    executor: Any | None = None,
) -> CheckResult:
    last_result: CheckResult | None = None
    for target in getattr(check, "targets", []):
        result = await run_ping(
            target,
            getattr(check, "timeout_seconds", 3),
            executor=executor,
            tool=ping_tool,
            interface_name=interface_name,
            bind_interface_name=bind_interface_name,
        )
        if result.ok:
            return result
        last_result = result
    return last_result or CheckResult.from_code(False, "monitor.check.ping.failed", target="unknown")


async def _run_http_check(
    check: object,
    *,
    interface_name: str,
    bind_interface_name: str | None,
    http_tool: str,
    executor: Any | None = None,
) -> CheckResult:
    last_result: CheckResult | None = None
    allowed_status_codes = list(getattr(check, "allowed_status_codes", [200, 204]))
    for url in getattr(check, "urls", []):
        result = await run_http(
            url,
            getattr(check, "timeout_seconds", 5),
            allowed_status_codes,
            executor=executor,
            tool=http_tool,
            interface_name=interface_name,
            bind_interface_name=bind_interface_name,
        )
        if result.ok:
            return result
        last_result = result
    return last_result or CheckResult.from_code(
        False,
        "monitor.check.http.failed_exception",
        url="unknown",
        details="no urls configured",
    )
