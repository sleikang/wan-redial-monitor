from __future__ import annotations

import os
import tempfile
from collections.abc import Sequence

from wan_monitor.config.models import SshAuthType
from wan_monitor.system.host_executor import HostExecutor


class SshExecutor(HostExecutor):
    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        auth_type: str | SshAuthType,
        command_timeout_seconds: int,
        password: str | None = None,
        private_key: str | None = None,
        passphrase: str | None = None,
    ) -> None:
        super().__init__(command_timeout_seconds=command_timeout_seconds)
        self.host = host
        self.port = port
        self.username = username
        self.auth_type = (
            auth_type if isinstance(auth_type, SshAuthType) else SshAuthType(auth_type)
        )
        self.password = password
        self.private_key = private_key
        self.passphrase = passphrase

    def _resolve_private_key_path(self) -> str | None:
        if self.private_key is None:
            return None
        if "\n" not in self.private_key and "-----BEGIN" not in self.private_key:
            return self.private_key

        temp_file = tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            prefix="wan-monitor-key-",
            suffix=".pem",
            delete=False,
        )
        temp_file.write(self.private_key)
        temp_file.flush()
        temp_file.close()
        os.chmod(temp_file.name, 0o600)
        return temp_file.name

    def build_ssh_command(self, remote_command: Sequence[str]) -> list[str]:
        ssh_command = [
            "ssh",
            "-p",
            str(self.port),
            "-o",
            "BatchMode=yes",
            "-o",
            "StrictHostKeyChecking=no",
            "-o",
            "UserKnownHostsFile=/dev/null",
        ]
        if self.auth_type is SshAuthType.KEY:
            private_key_path = self._resolve_private_key_path()
            if private_key_path is not None:
                ssh_command.extend(["-i", private_key_path])
        else:
            ssh_command[4] = "BatchMode=no"
            ssh_command.extend(
                [
                    "-o",
                    "PreferredAuthentications=password",
                    "-o",
                    "PubkeyAuthentication=no",
                ]
            )
        ssh_command.append(f"{self.username}@{self.host}")
        ssh_command.extend(str(part) for part in remote_command)

        if self.auth_type is SshAuthType.PASSWORD and self.password is not None:
            return ["sshpass", "-p", self.password, *ssh_command]
        return ssh_command

    async def run(self, command: Sequence[str]):
        ssh_command = self.build_ssh_command(command)
        temporary_key_path = None
        if self.auth_type is SshAuthType.KEY and "-i" in ssh_command:
            candidate = ssh_command[ssh_command.index("-i") + 1]
            if candidate.startswith(tempfile.gettempdir()):
                temporary_key_path = candidate

        try:
            return await super().run(ssh_command)
        finally:
            if temporary_key_path is not None:
                try:
                    os.remove(temporary_key_path)
                except OSError:
                    pass
