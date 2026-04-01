from __future__ import annotations

import asyncio
import re
import sys

import httpx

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


def _build_ping_command(target: str, timeout_seconds: int) -> list[str]:
    if sys.platform.startswith("win"):
        return ["ping", "-n", "1", "-w", str(timeout_seconds * 1000), target]

    if sys.platform.startswith("linux"):
        return ["ping", "-c", "1", "-W", str(timeout_seconds), target]

    return ["ping", "-c", "1", target]


async def run_ping(target: str, timeout_seconds: int) -> CheckResult:
    process = await asyncio.create_subprocess_exec(
        *_build_ping_command(target, timeout_seconds),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await process.communicate()
    if process.returncode == 0:
        return CheckResult(ok=True, reason=f"ping ok: {target}")
    details = stderr.decode().strip() or stdout.decode().strip()
    if details:
        return CheckResult(ok=False, reason=f"ping failed: {target}: {details}")
    return CheckResult(ok=False, reason=f"ping failed: {target}")


async def run_http(url: str, timeout_seconds: int, allowed_status_codes: list[int]) -> CheckResult:
    try:
        async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True) as client:
            response = await client.get(url)
    except httpx.HTTPError as exc:
        return CheckResult(ok=False, reason=f"http failed: {url}: {exc}")

    if response.status_code in allowed_status_codes:
        return CheckResult(ok=True, reason=f"http ok: {url} -> {response.status_code}")
    return CheckResult(ok=False, reason=f"http failed: {url} -> {response.status_code}")
