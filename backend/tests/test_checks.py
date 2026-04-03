from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.monitor import checks
from wan_monitor.monitor.checks import evaluate_ip_regex
from wan_monitor.system.executor import CommandResult


def test_ip_regex_deny_fails_on_private_prefix():
    result = evaluate_ip_regex(current_ip="10.12.0.8", mode="deny", patterns=[r"^10\."])
    assert result.ok is False
    assert result.reason_code == "monitor.check.ip_regex.deny_matched"
    assert result.reason_params == {
        "current_ip": "10.12.0.8",
        "mode": "deny",
        "patterns": [r"^10\."],
        "matched_pattern": r"^10\.",
        "ipv4_only": False,
    }
    assert result.translated_reason("zh-CN") == "IP 10.12.0.8 命中了拒绝规则。"


def test_ip_regex_allow_passes_on_matching_prefix():
    result = evaluate_ip_regex(current_ip="100.64.1.2", mode="allow", patterns=[r"^100\.64\."])
    assert result.ok is True
    assert result.reason == "Matched an allow rule."
    assert result.reason_code == "monitor.check.ip_regex.allow_matched"
    assert result.reason_params == {
        "current_ip": "100.64.1.2",
        "mode": "allow",
        "patterns": [r"^100\.64\."],
        "matched_pattern": r"^100\.64\.",
        "ipv4_only": False,
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("platform", "expected_command"),
    [
        ("linux", ["ping", "-c", "1", "-W", "3", "1.1.1.1"]),
        ("win32", ["ping", "-n", "1", "-w", "3000", "1.1.1.1"]),
        ("darwin", ["ping", "-c", "1", "1.1.1.1"]),
    ],
)
async def test_run_ping_chooses_platform_specific_flags(monkeypatch, platform, expected_command):
    class FakeProcess:
        returncode = 0

        async def communicate(self):
            return b"", b""

    async def fake_create_subprocess_exec(*args, **kwargs):
        fake_create_subprocess_exec.called_with = args
        return FakeProcess()

    monkeypatch.setattr(checks.sys, "platform", platform)
    monkeypatch.setattr(checks.asyncio, "create_subprocess_exec", fake_create_subprocess_exec)

    result = await checks.run_ping(target="1.1.1.1", timeout_seconds=3)

    assert result.ok is True
    assert result.reason == "ping ok: 1.1.1.1"
    assert result.reason_code == "monitor.check.ping.ok"
    assert result.reason_params == {"target": "1.1.1.1"}
    assert list(fake_create_subprocess_exec.called_with) == expected_command


@pytest.mark.asyncio
async def test_run_ping_reports_failure_with_mocked_subprocess(monkeypatch):
    class FakeProcess:
        returncode = 1

        async def communicate(self):
            return b"", b"request timed out"

    async def fake_create_subprocess_exec(*args, **kwargs):
        return FakeProcess()

    monkeypatch.setattr(checks.sys, "platform", "linux")
    monkeypatch.setattr(checks.asyncio, "create_subprocess_exec", fake_create_subprocess_exec)

    result = await checks.run_ping(target="1.1.1.1", timeout_seconds=3)

    assert result.ok is False
    assert result.reason == "ping failed: 1.1.1.1: request timed out"
    assert result.reason_code == "monitor.check.ping.failed_with_details"
    assert result.reason_params == {"target": "1.1.1.1", "details": "request timed out"}
    assert result.translated_reason("zh-CN") == "ping 失败：1.1.1.1，详情：request timed out"


@pytest.mark.asyncio
async def test_run_ping_returns_failed_result_when_command_is_unavailable(monkeypatch):
    async def fake_create_subprocess_exec(*args, **kwargs):
        raise FileNotFoundError("ping not found")

    monkeypatch.setattr(checks.sys, "platform", "linux")
    monkeypatch.setattr(checks.asyncio, "create_subprocess_exec", fake_create_subprocess_exec)

    result = await checks.run_ping(target="1.1.1.1", timeout_seconds=3)

    assert result.ok is False
    assert result.reason_code == "monitor.check.ping.command_missing"
    assert "ping not found" in result.reason


@pytest.mark.asyncio
async def test_run_ping_retries_with_busybox_style_flags_after_usage_error(monkeypatch):
    calls: list[list[str]] = []

    class FakeProcess:
        def __init__(self, returncode: int, stdout: bytes = b"", stderr: bytes = b""):
            self.returncode = returncode
            self._stdout = stdout
            self._stderr = stderr

        async def communicate(self):
            return self._stdout, self._stderr

    async def fake_create_subprocess_exec(*args, **kwargs):
        command = list(args)
        calls.append(command)
        if command[:4] == ["ping", "-c", "1", "-W"]:
            return FakeProcess(1, stderr=b"invalid option -- W\nUsage: ping")
        return FakeProcess(0)

    monkeypatch.setattr(checks.sys, "platform", "linux")
    monkeypatch.setattr(checks.asyncio, "create_subprocess_exec", fake_create_subprocess_exec)

    result = await checks.run_ping(target="1.1.1.1", timeout_seconds=3)

    assert result.ok is True
    assert calls == [
        ["ping", "-c", "1", "-W", "3", "1.1.1.1"],
        ["ping", "-c", "1", "-w", "3", "1.1.1.1"],
    ]


@pytest.mark.asyncio
async def test_run_http_reports_success_with_mocked_client(monkeypatch):
    class FakeResponse:
        status_code = 204

    class FakeClient:
        def __init__(self, timeout, follow_redirects):
            self.timeout = timeout
            self.follow_redirects = follow_redirects
            self.requested_urls = []

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def get(self, url):
            self.requested_urls.append(url)
            return FakeResponse()

    monkeypatch.setattr(checks.httpx, "AsyncClient", FakeClient)

    result = await checks.run_http(
        url="https://example.com/generate_204",
        timeout_seconds=5,
        allowed_status_codes=[200, 204],
    )

    assert result.ok is True
    assert result.reason == "http ok: https://example.com/generate_204 -> 204"
    assert result.reason_code == "monitor.check.http.ok"
    assert result.reason_params == {"url": "https://example.com/generate_204", "status_code": 204}


@pytest.mark.asyncio
async def test_run_http_returns_failed_result_on_timeout(monkeypatch):
    class FakeClient:
        def __init__(self, timeout, follow_redirects):
            self.timeout = timeout
            self.follow_redirects = follow_redirects

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def get(self, url):
            raise checks.httpx.ReadTimeout("timed out", request=None)

    monkeypatch.setattr(checks.httpx, "AsyncClient", FakeClient)

    result = await checks.run_http(
        url="https://example.com/generate_204",
        timeout_seconds=5,
        allowed_status_codes=[200, 204],
    )

    assert result.ok is False
    assert result.reason == "http failed: https://example.com/generate_204: timed out"
    assert result.reason_code == "monitor.check.http.failed_exception"
    assert result.reason_params == {
        "url": "https://example.com/generate_204",
        "details": "timed out",
    }


@pytest.mark.asyncio
async def test_run_ping_uses_executor_with_wan_interface_binding():
    captured: dict[str, list[str]] = {}

    class FakeExecutor:
        async def run(self, command):
            captured["command"] = list(command)
            return CommandResult(
                ok=True,
                command=list(command),
                stdout="",
                stderr="",
                returncode=0,
            )

    result = await checks.run_ping(
        target="223.5.5.5",
        timeout_seconds=3,
        executor=FakeExecutor(),
        tool="ping",
        interface_name="wan",
    )

    assert result.ok is True
    assert captured["command"][0] == "ping"
    assert "wan" in captured["command"]


@pytest.mark.asyncio
async def test_run_http_uses_executor_with_bound_interface():
    captured: dict[str, list[str]] = {}

    class FakeExecutor:
        async def run(self, command):
            captured["command"] = list(command)
            return CommandResult(
                ok=True,
                command=list(command),
                stdout="",
                stderr="",
                returncode=0,
            )

    result = await checks.run_http(
        url="https://example.com",
        timeout_seconds=5,
        allowed_status_codes=[204],
        tool="curl",
        interface_name="wan1",
        bind_interface_name="eth0",
        executor=FakeExecutor(),
    )

    assert result.ok is True
    assert captured["command"][:3] == ["curl", "--interface", "eth0"]
    assert result.interface_name == "wan1"
    assert result.device_name == "eth0"
