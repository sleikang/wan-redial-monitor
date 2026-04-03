from __future__ import annotations

import asyncio
from collections.abc import Sequence

from wan_monitor.system.executor import CommandResult, SystemExecutor, decode_output


class HostExecutor(SystemExecutor):
    def __init__(self, *, command_timeout_seconds: int) -> None:
        self.command_timeout_seconds = command_timeout_seconds

    async def run(self, command: Sequence[str]) -> CommandResult:
        normalized = [str(part) for part in command]
        try:
            process = await asyncio.create_subprocess_exec(
                *normalized,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await asyncio.wait_for(
                process.communicate(),
                timeout=self.command_timeout_seconds,
            )
            return CommandResult(
                ok=process.returncode == 0,
                command=normalized,
                stdout=decode_output(stdout),
                stderr=decode_output(stderr),
                returncode=process.returncode,
            )
        except TimeoutError:
            return CommandResult(
                ok=False,
                command=normalized,
                stdout="",
                stderr=f"Timeout after {self.command_timeout_seconds} seconds",
                returncode=None,
            )
        except (OSError, NotImplementedError) as exc:
            return CommandResult(
                ok=False,
                command=normalized,
                stdout="",
                stderr=f"{exc.__class__.__name__}: {exc}",
                returncode=None,
            )
