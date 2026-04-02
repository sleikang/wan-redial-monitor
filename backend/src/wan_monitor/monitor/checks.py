from __future__ import annotations

import asyncio
import re
import sys

import httpx

from wan_monitor.monitor.models import CheckResult


def _result(ok: bool, code: str, **params: object) -> CheckResult:
    return CheckResult.from_code(ok=ok, code=code, **params)


def evaluate_ip_regex(current_ip: str | None, mode: str, patterns: list[str]) -> CheckResult:
    if not current_ip:
        return _result(False, "monitor.check.ip_regex.no_ip")

    matched = any(re.search(pattern, current_ip) for pattern in patterns)

    if mode == "deny":
        if matched:
            return _result(
                False,
                "monitor.check.ip_regex.deny_matched",
                current_ip=current_ip,
            )
        return _result(True, "monitor.check.ip_regex.deny_not_matched")

    if matched:
        return _result(True, "monitor.check.ip_regex.allow_matched")
    return _result(
        False,
        "monitor.check.ip_regex.allow_not_matched",
        current_ip=current_ip,
    )


def _build_ping_command(target: str, timeout_seconds: int) -> list[str]:
    if sys.platform.startswith("win"):
        return ["ping", "-n", "1", "-w", str(timeout_seconds * 1000), target]

    if sys.platform.startswith("linux"):
        return ["ping", "-c", "1", "-W", str(timeout_seconds), target]

    return ["ping", "-c", "1", target]


async def run_ping(target: str, timeout_seconds: int) -> CheckResult:
    try:
        process = await asyncio.create_subprocess_exec(
            *_build_ping_command(target, timeout_seconds),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
    except (OSError, NotImplementedError) as exc:
        return _result(
            False,
            "monitor.check.ping.failed_with_details",
            target=target,
            details=str(exc),
        )
    stdout, stderr = await process.communicate()
    if process.returncode == 0:
        return _result(True, "monitor.check.ping.ok", target=target)
    details = stderr.decode().strip() or stdout.decode().strip()
    if details:
        return _result(
            False,
            "monitor.check.ping.failed_with_details",
            target=target,
            details=details,
        )
    return _result(False, "monitor.check.ping.failed", target=target)


async def run_http(url: str, timeout_seconds: int, allowed_status_codes: list[int]) -> CheckResult:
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
