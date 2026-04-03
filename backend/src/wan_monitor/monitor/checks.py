from __future__ import annotations

import asyncio
import re
import sys
from typing import Any

import httpx

from wan_monitor.monitor.models import CheckResult
from wan_monitor.system.tooling import build_http_command, build_ping_command


def _result(
    ok: bool,
    code: str,
    *,
    interface_name: str | None = None,
    device_name: str | None = None,
    runtime_interface_name: str | None = None,
    command: list[str] | None = None,
    **params: object,
) -> CheckResult:
    result = CheckResult.from_code(ok=ok, code=code, **params)
    result.interface_name = interface_name
    result.device_name = device_name
    result.runtime_interface_name = runtime_interface_name
    result.command = command
    return result


def evaluate_ip_regex(
    current_ip: str | None,
    mode: str,
    patterns: list[str],
    *,
    ipv4_only: bool = False,
) -> CheckResult:
    if not current_ip:
        return _result(False, "monitor.check.ip_regex.no_ip")

    matched_pattern = next((pattern for pattern in patterns if re.search(pattern, current_ip)), None)
    matched = matched_pattern is not None
    shared_params = {
        "current_ip": current_ip,
        "mode": mode,
        "patterns": patterns,
        "matched_pattern": matched_pattern,
        "ipv4_only": ipv4_only,
    }

    if mode == "deny":
        if matched:
            return _result(
                False,
                "monitor.check.ip_regex.deny_matched",
                **shared_params,
            )
        return _result(True, "monitor.check.ip_regex.deny_not_matched", **shared_params)

    if matched:
        return _result(True, "monitor.check.ip_regex.allow_matched", **shared_params)
    return _result(
        False,
        "monitor.check.ip_regex.allow_not_matched",
        **shared_params,
    )


def _build_ping_command(target: str, timeout_seconds: int) -> list[str]:
    if sys.platform.startswith("win"):
        return ["ping", "-n", "1", "-w", str(timeout_seconds * 1000), target]

    if sys.platform.startswith("linux"):
        return ["ping", "-c", "1", "-W", str(timeout_seconds), target]

    return ["ping", "-c", "1", target]


def _build_ping_commands(target: str, timeout_seconds: int) -> list[list[str]]:
    primary = _build_ping_command(target, timeout_seconds)
    if sys.platform.startswith("win"):
        return [primary]

    commands = [primary]
    fallback_commands = [
        ["ping", "-c", "1", "-w", str(timeout_seconds), target],
        ["busybox", "ping", "-c", "1", "-W", str(timeout_seconds), target],
        ["busybox", "ping", "-c", "1", "-w", str(timeout_seconds), target],
    ]
    for command in fallback_commands:
        if command not in commands:
            commands.append(command)
    return commands


def _looks_like_ping_invocation_error(details: str) -> bool:
    normalized = details.lower()
    return any(
        token in normalized
        for token in ("usage:", "invalid option", "illegal option", "unrecognized option")
    )


async def run_ping(
    target: str,
    timeout_seconds: int,
    *,
    executor: Any | None = None,
    tool: str = "ping",
    interface_name: str | None = None,
    bind_interface_name: str | None = None,
) -> CheckResult:
    if executor is not None and (bind_interface_name or interface_name):
        bound_name = bind_interface_name or interface_name
        command = build_ping_command(
            tool=tool,
            interface_name=bound_name,
            target=target,
            timeout_seconds=timeout_seconds,
        )
        result = await executor.run(command)
        if result.ok:
            return _result(
                True,
                "monitor.check.ping.ok",
                target=target,
                interface_name=interface_name,
                device_name=bind_interface_name,
                runtime_interface_name=bind_interface_name,
                command=command,
            )
        details = result.stderr or result.stdout
        if details:
            return _result(
                False,
                "monitor.check.ping.failed_with_details",
                target=target,
                details=details,
                interface_name=interface_name,
                device_name=bind_interface_name,
                runtime_interface_name=bind_interface_name,
                command=command,
            )
        return _result(
            False,
            "monitor.check.ping.failed",
            target=target,
            interface_name=interface_name,
            device_name=bind_interface_name,
            runtime_interface_name=bind_interface_name,
            command=command,
        )

    command_missing_details: list[str] = []
    last_error: CheckResult | None = None

    for command in _build_ping_commands(target, timeout_seconds):
        try:
            process = await asyncio.create_subprocess_exec(
                *command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except (OSError, NotImplementedError) as exc:
            command_missing_details.append(str(exc))
            continue

        stdout, stderr = await process.communicate()
        if process.returncode == 0:
            return _result(True, "monitor.check.ping.ok", target=target)

        details = stderr.decode().strip() or stdout.decode().strip()
        last_error = (
            _result(
                False,
                "monitor.check.ping.failed_with_details",
                target=target,
                details=details,
            )
            if details
            else _result(False, "monitor.check.ping.failed", target=target)
        )
        if details and _looks_like_ping_invocation_error(details):
            continue
        return last_error

    if last_error is not None:
        return last_error

    missing_details = " | ".join(command_missing_details) if command_missing_details else "ping unavailable"
    return _result(
        False,
        "monitor.check.ping.command_missing",
        target=target,
        details=missing_details,
    )


async def run_http(
    url: str,
    timeout_seconds: int,
    allowed_status_codes: list[int],
    *,
    executor: Any | None = None,
    tool: str = "curl",
    interface_name: str | None = None,
    bind_interface_name: str | None = None,
) -> CheckResult:
    if executor is not None and (bind_interface_name or interface_name):
        bound_name = bind_interface_name or interface_name
        command = build_http_command(
            tool=tool,
            interface_name=bound_name,
            url=url,
            timeout_seconds=timeout_seconds,
        )
        result = await executor.run(command)
        if result.ok:
            status_code = allowed_status_codes[0] if allowed_status_codes else 200
            return _result(
                True,
                "monitor.check.http.ok",
                url=url,
                status_code=status_code,
                interface_name=interface_name,
                device_name=bind_interface_name,
                runtime_interface_name=bind_interface_name,
                command=command,
            )
        return _result(
            False,
            "monitor.check.http.failed_exception",
            url=url,
            details=result.stderr or result.stdout or "command failed",
            interface_name=interface_name,
            device_name=bind_interface_name,
            runtime_interface_name=bind_interface_name,
            command=command,
        )

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True) as client:
            response = await client.get(url)
    except httpx.HTTPError as exc:
        return _result(
            False,
            "monitor.check.http.failed_exception",
            url=url,
            details=str(exc),
        )

    if response.status_code in allowed_status_codes:
        return _result(
            True,
            "monitor.check.http.ok",
            url=url,
            status_code=response.status_code,
        )
    return _result(
        False,
        "monitor.check.http.failed_status",
        url=url,
        status_code=response.status_code,
    )
