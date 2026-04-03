from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.system.tooling import (
    build_http_command,
    build_ping_command,
    build_redial_command_sequence,
    build_reboot_device_command_sequence,
)


def test_build_redial_command_sequence_for_ubus():
    commands = build_redial_command_sequence(
        interface_name="wan",
        tool="ubus",
        delay_seconds=3,
    )
    assert commands == [["ubus", "call", "network.interface.wan", "down"], ["sleep", "3"], ["ubus", "call", "network.interface.wan", "up"]]


def test_build_redial_command_sequence_for_ifup():
    commands = build_redial_command_sequence(
        interface_name="wan",
        tool="ifup",
        delay_seconds=3,
    )
    assert commands == [["ifup", "wan"]]


def test_build_redial_command_sequence_for_ifdown_ifup():
    commands = build_redial_command_sequence(
        interface_name="wan",
        tool="ifdown_ifup",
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


def test_build_http_command_uses_curl_interface_binding():
    command = build_http_command(
        tool="curl",
        interface_name="eth0",
        url="https://example.com",
        timeout_seconds=5,
    )
    assert command[:3] == ["curl", "--interface", "eth0"]


def test_build_reboot_device_command_sequence_uses_plain_reboot_for_ssh():
    commands = build_reboot_device_command_sequence(connection_mode="ssh")

    assert commands == [["reboot"]]


def test_build_reboot_device_command_sequence_uses_host_chroot_reboot_for_host_mode():
    commands = build_reboot_device_command_sequence(connection_mode="host")

    assert commands == [[
        "sh",
        "-c",
        "test -x /host/bin/sh || { echo 'host root not mounted at /host; mount /:/host and run privileged' >&2; exit 1; }; exec chroot /host /bin/sh -c reboot",
    ]]
