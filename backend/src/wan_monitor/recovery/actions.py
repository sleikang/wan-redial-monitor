from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from typing import Any

from wan_monitor.config.models import RecoveryType, SystemConnectionMode
from wan_monitor.system.tooling import (
    DEFAULT_HOST_ROOT_MOUNT_PATH,
    build_redial_command_sequence,
    build_reboot_device_command_sequence,
)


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


def build_recovery_plan(
    *,
    recovery_type: str | RecoveryType,
    interface_name: str,
    delay_seconds: int,
    connection_mode: str | SystemConnectionMode = SystemConnectionMode.HOST,
    tool: str = "ubus",
    command: str | None = None,
    host_root_mount_path: str = DEFAULT_HOST_ROOT_MOUNT_PATH,
) -> tuple[list[list[str]], dict[str, Any]]:
    normalized_recovery_type = (
        recovery_type if isinstance(recovery_type, RecoveryType) else RecoveryType(recovery_type)
    )
    normalized_connection_mode = (
        connection_mode
        if isinstance(connection_mode, SystemConnectionMode)
        else SystemConnectionMode(connection_mode)
    )
    details: dict[str, Any] = {
        "connection_mode": normalized_connection_mode.value,
    }

    if normalized_recovery_type in {RecoveryType.REDIAL, RecoveryType.RESTART_INTERFACE}:
        details.update(
            {
                "recovery_scope": "logical_wan",
                "logical_interface_name": interface_name,
                "recovery_tool": tool,
            }
        )
        return (
            build_redial_commands(interface_name, delay_seconds, tool=tool),
            details,
        )

    if normalized_recovery_type is RecoveryType.CUSTOM_COMMAND:
        details.update(
            {
                "recovery_scope": "shell",
                "shell_command": command,
                "execution_context": (
                    "remote_ssh_shell"
                    if normalized_connection_mode is SystemConnectionMode.SSH
                    else "local_container_shell"
                ),
            }
        )
        if isinstance(command, str) and command.strip():
            return [["sh", "-c", command]], details
        return [], details

    if normalized_recovery_type is RecoveryType.REBOOT_DEVICE:
        details.update({"recovery_scope": "device"})
        if normalized_connection_mode is SystemConnectionMode.SSH:
            details["reboot_strategy"] = "ssh_reboot"
            return [["reboot"]], details
        details.update(
            {
                "reboot_strategy": "host_chroot_reboot",
                "host_root_mount_required": True,
                "host_root_mount_path": host_root_mount_path,
                "privileged_required": True,
            }
        )
        return (
            build_reboot_device_command_sequence(
                connection_mode=normalized_connection_mode,
                host_root_mount_path=host_root_mount_path,
            ),
            details,
        )

    return [], details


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
