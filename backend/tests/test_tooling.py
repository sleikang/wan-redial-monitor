from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.system.tooling import build_ping_command, build_redial_command_sequence


def test_build_redial_command_sequence_for_ifupdown():
    commands = build_redial_command_sequence(
        interface_name="wan",
        tool="ifupdown",
        delay_seconds=3,
    )
    assert commands == [["ifdown", "wan"], ["sleep", "3"], ["ifup", "wan"]]


def test_build_ping_command_binds_interface():
    command = build_ping_command(
        tool="ping",
        interface_name="wan",
        target="223.5.5.5",
        timeout_seconds=3,
    )
    assert "-I" in command
    assert "wan" in command
