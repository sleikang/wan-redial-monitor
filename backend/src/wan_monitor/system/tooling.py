from __future__ import annotations

from collections.abc import Sequence
from typing import cast

from wan_monitor.config.models import HttpTool, PingTool, RecoveryTool, SystemConnectionMode

DEFAULT_HOST_ROOT_MOUNT_PATH = "/host"


def build_redial_command_sequence(
    *,
    interface_name: str,
    tool: str | RecoveryTool,
    delay_seconds: int,
) -> list[list[str]]:
    selected_tool = tool if isinstance(tool, RecoveryTool) else RecoveryTool(tool)
    if selected_tool is RecoveryTool.IFUP:
        return [["ifup", interface_name]]
    if selected_tool is RecoveryTool.IFDOWN_IFUP:
        return [
            ["ifdown", interface_name],
            ["sleep", str(delay_seconds)],
            ["ifup", interface_name],
        ]
    return [
        ["ubus", "call", f"network.interface.{interface_name}", "down"],
        ["sleep", str(delay_seconds)],
        ["ubus", "call", f"network.interface.{interface_name}", "up"],
    ]


def build_ping_command(
    *,
    tool: str | PingTool,
    interface_name: str,
    target: str,
    timeout_seconds: int,
) -> list[str]:
    selected_tool = tool if isinstance(tool, PingTool) else PingTool(tool)
    if selected_tool is not PingTool.PING:
        raise ValueError(f"unsupported ping tool: {selected_tool}")
    return ["ping", "-I", interface_name, "-c", "1", "-W", str(timeout_seconds), target]


def build_http_command(
    *,
    tool: str | HttpTool,
    interface_name: str,
    url: str,
    timeout_seconds: int,
) -> list[str]:
    selected_tool = tool if isinstance(tool, HttpTool) else HttpTool(tool)
    return [
        "curl",
        "--interface",
        interface_name,
        "--max-time",
        str(timeout_seconds),
        "--silent",
        "--show-error",
        url,
    ]


def build_reboot_device_command_sequence(
    *,
    connection_mode: str | SystemConnectionMode,
    host_root_mount_path: str = DEFAULT_HOST_ROOT_MOUNT_PATH,
) -> list[list[str]]:
    normalized_connection_mode = (
        connection_mode
        if isinstance(connection_mode, SystemConnectionMode)
        else SystemConnectionMode(connection_mode)
    )
    if normalized_connection_mode is SystemConnectionMode.SSH:
        return [["reboot"]]

    guard = (
        f"test -x {host_root_mount_path}/bin/sh || "
        f"{{ echo 'host root not mounted at {host_root_mount_path}; mount /:{host_root_mount_path} and run privileged' >&2; exit 1; }}; "
        f"exec chroot {host_root_mount_path} /bin/sh -c reboot"
    )
    return [["sh", "-c", guard]]
