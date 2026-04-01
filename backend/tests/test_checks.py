from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from wan_monitor.monitor import checks
from wan_monitor.monitor.checks import evaluate_ip_regex


def test_ip_regex_deny_fails_on_private_prefix():
    result = evaluate_ip_regex(current_ip="10.12.0.8", mode="deny", patterns=[r"^10\."])
    assert result.ok is False
    assert "10.12.0.8" in result.reason


def test_ip_regex_allow_passes_on_matching_prefix():
    result = evaluate_ip_regex(current_ip="100.64.1.2", mode="allow", patterns=[r"^100\.64\."])
    assert result.ok is True
    assert result.reason == "matched allow rule"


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
