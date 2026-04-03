from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, Sequence


def decode_output(output: bytes) -> str:
    return output.decode(errors="replace").strip()


@dataclass(frozen=True, slots=True)
class CommandResult:
    ok: bool
    command: list[str]
    stdout: str
    stderr: str
    returncode: int | None


class SystemExecutor(Protocol):
    command_timeout_seconds: int

    async def run(self, command: Sequence[str]) -> CommandResult: ...
