import asyncio
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.system.host_executor import HostExecutor
from wan_monitor.system.ssh_executor import SshExecutor


def test_host_executor_returns_command_result(monkeypatch):
    executor = HostExecutor(command_timeout_seconds=5)

    async def fake_exec(*command, **_kwargs):
        class Proc:
            returncode = 0

            async def communicate(self):
                return b"ok", b""

        return Proc()

    monkeypatch.setattr("asyncio.create_subprocess_exec", fake_exec)
    result = asyncio.run(executor.run(["echo", "ok"]))

    assert result.ok is True
    assert result.stdout == "ok"


def test_ssh_executor_builds_key_based_ssh_command():
    executor = SshExecutor(
        host="192.168.1.1",
        port=22,
        username="root",
        auth_type="key",
        private_key="/tmp/id_ed25519",
        passphrase=None,
        command_timeout_seconds=5,
    )

    command = executor.build_ssh_command(["ubus", "call", "network.interface", "dump"])
    assert command[:3] == ["ssh", "-p", "22"]
    assert "root@192.168.1.1" in command


def test_ssh_executor_builds_password_based_ssh_command():
    executor = SshExecutor(
        host="192.168.1.1",
        port=22,
        username="root",
        auth_type="password",
        password="secret",
        command_timeout_seconds=5,
    )

    command = executor.build_ssh_command(["ubus", "call", "network.interface", "dump"])

    assert command[:4] == ["sshpass", "-p", "secret", "ssh"]
    assert "StrictHostKeyChecking=no" in command
    assert "UserKnownHostsFile=/dev/null" in command
    assert "root@192.168.1.1" in command


def test_ssh_executor_materializes_inline_private_key(monkeypatch):
    executor = SshExecutor(
        host="192.168.1.1",
        port=22,
        username="root",
        auth_type="key",
        private_key="-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----",
        passphrase=None,
        command_timeout_seconds=5,
    )

    created = {}

    class FakeTempFile:
        def __init__(self):
            self.name = "C:/temp/id_test"
            self.buffer = []

        def write(self, value):
            self.buffer.append(value)

        def flush(self):
            return None

        def close(self):
            return None

    def fake_named_tempfile(*_args, **_kwargs):
        file = FakeTempFile()
        created["file"] = file
        return file

    monkeypatch.setattr(tempfile, "NamedTemporaryFile", fake_named_tempfile)
    monkeypatch.setattr("os.chmod", lambda *_args, **_kwargs: None)

    command = executor.build_ssh_command(["ip", "-json", "address", "show"])

    assert command[:3] == ["ssh", "-p", "22"]
    assert "-i" in command
    assert command[command.index("-i") + 1] == "C:/temp/id_test"
    assert "BEGIN OPENSSH PRIVATE KEY" in "".join(created["file"].buffer)
