from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.recovery.actions import build_redial_commands, run_command_sequence


def test_redial_builds_ifdown_then_ifup_sequence():
    commands = build_redial_commands("wan", delay_seconds=3)
    assert commands == [
        ["ubus", "call", "network.interface.wan", "down"],
        ["sleep", "3"],
        ["ubus", "call", "network.interface.wan", "up"],
    ]


@pytest.mark.asyncio
async def test_run_command_sequence_executes_sleep_and_stops_on_failure():
    calls: list[tuple[str, ...]] = []
    sleeps: list[float] = []

    class FakeProcess:
        def __init__(self, returncode: int, stdout: bytes = b"", stderr: bytes = b"") -> None:
            self.returncode = returncode
            self._stdout = stdout
            self._stderr = stderr

        async def communicate(self) -> tuple[bytes, bytes]:
            return self._stdout, self._stderr

    async def fake_create_subprocess_exec(*command, stdout=None, stderr=None):
        calls.append(tuple(command))
        if command[0] == "ifup":
            return FakeProcess(returncode=1, stderr=b"boom")
        return FakeProcess(returncode=0)

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    ok, results = await run_command_sequence(
        [
            ["ifdown", "wan"],
            ["sleep", "3"],
            ["ifup", "wan"],
        ],
        sleep=fake_sleep,
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is False
    assert calls == [("ifdown", "wan"), ("ifup", "wan")]
    assert sleeps == [3.0]
    assert results == [
        {"command": ["ifdown", "wan"], "returncode": 0, "stdout": "", "stderr": ""},
        {"command": ["sleep", "3"], "returncode": 0, "stdout": "", "stderr": ""},
        {"command": ["ifup", "wan"], "returncode": 1, "stdout": "", "stderr": "boom"},
    ]


@pytest.mark.asyncio
async def test_run_command_sequence_returns_failure_record_when_subprocess_cannot_start():
    started_commands: list[tuple[str, ...]] = []

    async def fake_create_subprocess_exec(*command, stdout=None, stderr=None):
        started_commands.append(tuple(command))
        if command[0] == "ifdown":
            raise FileNotFoundError("ifdown not available")
        raise AssertionError("unexpected command start")

    ok, results = await run_command_sequence(
        [["ifdown", "wan"], ["ifup", "wan"]],
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is False
    assert started_commands == [("ifdown", "wan")]
    assert results == [
        {
            "command": ["ifdown", "wan"],
            "returncode": None,
            "stdout": "",
            "stderr": "FileNotFoundError: ifdown not available",
        }
    ]


@pytest.mark.asyncio
async def test_run_command_sequence_decodes_non_utf8_output_without_crashing():
    class FakeProcess:
        returncode = 0

        async def communicate(self) -> tuple[bytes, bytes]:
            return b"\xff\xfeok", b"\xff\xfebad"

    async def fake_create_subprocess_exec(*command, stdout=None, stderr=None):
        return FakeProcess()

    ok, results = await run_command_sequence(
        [["ifdown", "wan"]],
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is True
    assert results == [
        {
            "command": ["ifdown", "wan"],
            "returncode": 0,
            "stdout": "\ufffd\ufffdok",
            "stderr": "\ufffd\ufffdbad",
        }
    ]
