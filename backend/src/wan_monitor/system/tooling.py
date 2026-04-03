from __future__ import annotations

from collections.abc import Sequence
from typing import cast

from wan_monitor.config.models import HttpTool, PingTool, RecoveryTool


def build_redial_command_sequence(
    *,
    interface_name: str,
    tool: str | RecoveryTool,
    delay_seconds: int,
) -> list[list[str]]:
    selected_tool = tool if isinstance(tool, RecoveryTool) else RecoveryTool(tool)
    if selected_tool is RecoveryTool.IFUPDOWN:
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
    if selected_tool is HttpTool.UCLIENT_FETCH:
        return [
            "uclient-fetch",
            "--interface",
            interface_name,
            "--timeout",
            str(timeout_seconds),
            "-O",
            "-",
            url,
        ]
    if selected_tool is HttpTool.WGET:
        return [
            "wget",
            "--bind-address",
            interface_name,
            "--timeout",
            str(timeout_seconds),
            "-qO-",
            url,
        ]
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
