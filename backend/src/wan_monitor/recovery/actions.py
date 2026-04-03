from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from typing import Any

from wan_monitor.system.tooling import build_redial_command_sequence


def _decode_output(output: bytes) -> str:
    return output.decode(errors="replace").strip()


def build_redial_commands(
    interface_name: str,
    delay_seconds: int,
    *,
    tool: str = "ubus",
) -> list[list[str]]:
    return build_redial_command_sequence(
        interface_name=interface_name,
        tool=tool,
        delay_seconds=delay_seconds,
    )


async def run_command_sequence(
    commands: Sequence[Sequence[str]],
    *,
    executor: Any | None = None,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    create_subprocess_exec: Callable[..., Awaitable[Any]] = asyncio.create_subprocess_exec,
) -> tuple[bool, list[dict[str, Any]]]:
    results: list[dict[str, Any]] = []

    for command in commands:
        if not command:
            continue

        if command[0] == "sleep":
            await sleep(float(command[1]))
            results.append({"command": list(command), "returncode": 0, "stdout": "", "stderr": ""})
            continue

        if executor is not None:
            result = await executor.run(command)
            record = {
                "command": list(command),
                "returncode": result.returncode,
                "stdout": result.stdout,
                "stderr": result.stderr,
            }
            results.append(record)
            if not result.ok:
                return False, results
            continue

        try:
            process = await create_subprocess_exec(
                *command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await process.communicate()
        except (OSError, NotImplementedError) as exc:
            record = {
                "command": list(command),
                "returncode": None,
                "stdout": "",
                "stderr": f"{exc.__class__.__name__}: {exc}",
            }
            results.append(record)
            return False, results
        record = {
            "command": list(command),
            "returncode": process.returncode,
            "stdout": _decode_output(stdout),
            "stderr": _decode_output(stderr),
        }
        results.append(record)

        if process.returncode != 0:
            return False, results

    return True, results
