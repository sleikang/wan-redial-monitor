from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.recovery.actions import build_recovery_plan, build_redial_commands, run_command_sequence


def test_redial_builds_ifdown_then_ifup_sequence():
    commands = build_redial_commands("wan", delay_seconds=3)
    assert commands == [
        ["ubus", "call", "network.interface.wan", "down"],
        ["sleep", "3"],
        ["ubus", "call", "network.interface.wan", "up"],
    ]


def test_build_recovery_plan_includes_reboot_details_for_host_mode():
    commands, details = build_recovery_plan(
        recovery_type="reboot_device",
        interface_name="wan",
        delay_seconds=3,
        connection_mode="host",
    )

    assert commands == [[
        "sh",
        "-c",
        "test -x /host/bin/sh || { echo 'host root not mounted at /host; mount /:/host and run privileged' >&2; exit 1; }; exec chroot /host /bin/sh -c reboot",
    ]]
    assert details == {
        "connection_mode": "host",
        "recovery_scope": "device",
        "reboot_strategy": "host_chroot_reboot",
        "host_root_mount_required": True,
        "host_root_mount_path": "/host",
        "privileged_required": True,
    }


def test_build_recovery_plan_includes_reboot_details_for_ssh_mode():
    commands, details = build_recovery_plan(
        recovery_type="reboot_device",
        interface_name="wan",
        delay_seconds=3,
        connection_mode="ssh",
    )

    assert commands == [["reboot"]]
    assert details == {
        "connection_mode": "ssh",
        "recovery_scope": "device",
        "reboot_strategy": "ssh_reboot",
    }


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
        if command[:3] == ("ubus", "call", "network.interface.wan"):
            if command[3] == "up":
                return FakeProcess(returncode=1, stderr=b"boom")
            return FakeProcess(returncode=0)
        if command[0] == "sleep":
            raise AssertionError("sleep should be handled without spawning a subprocess")
        raise AssertionError(f"unexpected command start: {command}")

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    ok, results = await run_command_sequence(
        [
            ["ubus", "call", "network.interface.wan", "down"],
            ["sleep", "3"],
            ["ubus", "call", "network.interface.wan", "up"],
        ],
        sleep=fake_sleep,
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is False
    assert calls == [
        ("ubus", "call", "network.interface.wan", "down"),
        ("ubus", "call", "network.interface.wan", "up"),
    ]
    assert sleeps == [3.0]
    assert results == [
        {"command": ["ubus", "call", "network.interface.wan", "down"], "returncode": 0, "stdout": "", "stderr": ""},
        {"command": ["sleep", "3"], "returncode": 0, "stdout": "", "stderr": ""},
        {"command": ["ubus", "call", "network.interface.wan", "up"], "returncode": 1, "stdout": "", "stderr": "boom"},
    ]


@pytest.mark.asyncio
async def test_run_command_sequence_returns_failure_record_when_subprocess_cannot_start():
    started_commands: list[tuple[str, ...]] = []

    async def fake_create_subprocess_exec(*command, stdout=None, stderr=None):
        started_commands.append(tuple(command))
        if command[:3] == ("ubus", "call", "network.interface.wan"):
            raise FileNotFoundError("ubus not available")
        raise AssertionError("unexpected command start")

    ok, results = await run_command_sequence(
        [["ubus", "call", "network.interface.wan", "down"], ["ubus", "call", "network.interface.wan", "up"]],
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is False
    assert started_commands == [("ubus", "call", "network.interface.wan", "down")]
    assert results == [
        {
            "command": ["ubus", "call", "network.interface.wan", "down"],
            "returncode": None,
            "stdout": "",
            "stderr": "FileNotFoundError: ubus not available",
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
        [["ubus", "call", "network.interface.wan", "down"]],
        create_subprocess_exec=fake_create_subprocess_exec,
    )

    assert ok is True
    assert results == [
        {
            "command": ["ubus", "call", "network.interface.wan", "down"],
            "returncode": 0,
            "stdout": "\ufffd\ufffdok",
            "stderr": "\ufffd\ufffdbad",
        }
    ]
