from hashlib import sha256
from pathlib import Path
import asyncio
import json as json_module

from sanic import Sanic
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import (
    APP_NAME,
    create_app,
    default_bootstrap_config_text,
    default_listen_port,
    example_config_text,
)
from wan_monitor.device.openwrt import (
    detect_command_capabilities,
    merge_interface_discovery_snapshots,
    parse_interface_dump,
    read_interface_discovery_snapshot,
    read_interface_dump,
    read_managed_wan_dump,
    read_managed_wan_snapshot,
)
from wan_monitor.config.models import AppConfig
from wan_monitor.i18n.messages.en_US import MESSAGES as EN_US_MESSAGES
from wan_monitor.i18n.messages.zh_CN import MESSAGES as ZH_CN_MESSAGES
from wan_monitor.recovery.actions import build_redial_commands


SAMPLE_CONFIG_YAML = """\
global:
  event_buffer_size: 200
  command_timeout_seconds: 20
  default_cooldown_seconds: 60
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets:
          - 223.5.5.5
        timeout_seconds: 3
      - type: http
        enabled: true
        urls:
          - https://connectivitycheck.gstatic.com/generate_204
        timeout_seconds: 5
      - type: ip_regex
        enabled: true
        mode: deny
        patterns:
          - '^10\\.'
    recovery:
      type: redial
      delay_seconds: 3
"""


def _create_sample_config_app(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(SAMPLE_CONFIG_YAML, encoding="utf-8")
    return create_app(config_path=config_path, enable_monitoring=False)


def _create_empty_config_app(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(default_bootstrap_config_text(), encoding="utf-8")
    return create_app(config_path=config_path, enable_monitoring=False)


def test_health_endpoint_returns_ok():
    app: Sanic = create_app()
    request, response = SanicTestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json["status"] == "ok"
    assert response.json["version"]


def test_create_app_can_be_called_multiple_times():
    first_app: Sanic = create_app()
    second_app: Sanic = create_app()

    assert first_app.name == APP_NAME
    assert second_app.name == APP_NAME


def test_get_config_returns_wans(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    request, response = SanicTestClient(app).get("/api/config")

    assert response.status_code == 200
    body = response.json
    assert "wans" in body


def test_get_events_returns_items(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    request, response = SanicTestClient(app).get("/api/events")

    assert response.status_code == 200
    assert response.json == {
        "items": [],
        "next_cursor": None,
        "previous_cursor": None,
        "has_more": False,
        "has_next": False,
        "has_previous": False,
        "total": 0,
        "filtered_total": 0,
    }


def test_events_endpoint_returns_buffer(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [{"type": "boot"}]

    request, response = SanicTestClient(app).get("/api/events")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "boot"}]


def test_events_endpoint_returns_paginated_slice(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "event-1"},
        {"type": "event-2"},
        {"type": "event-3"},
    ]

    request, response = SanicTestClient(app).get("/api/events?limit=2")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "event-3"}, {"type": "event-2"}]
    assert response.json["has_more"] is True
    assert response.json["has_next"] is True
    assert response.json["has_previous"] is False
    assert response.json["next_cursor"] == "2"
    assert response.json["previous_cursor"] is None
    assert response.json["total"] == 3


def test_events_endpoint_returns_next_page_with_cursor(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "event-1"},
        {"type": "event-2"},
        {"type": "event-3"},
    ]

    request, response = SanicTestClient(app).get("/api/events?limit=2&cursor=2")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "event-1"}]
    assert response.json["has_more"] is False
    assert response.json["has_next"] is False
    assert response.json["has_previous"] is True
    assert response.json["next_cursor"] is None
    assert response.json["previous_cursor"] == "0"
    assert response.json["total"] == 3


def test_events_endpoint_returns_previous_page_cursor_for_bidirectional_paging(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    client = SanicTestClient(app)
    app.ctx.event_bus.events = [
        {"type": "event-1"},
        {"type": "event-2"},
        {"type": "event-3"},
        {"type": "event-4"},
        {"type": "event-5"},
    ]

    _, first_response = client.get("/api/events?limit=2")
    _, second_response = client.get("/api/events?limit=2&cursor=2&direction=next")
    _, backward_response = client.get("/api/events?limit=2&cursor=0&direction=previous")

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    assert backward_response.status_code == 200
    assert first_response.json["items"] == [{"type": "event-5"}, {"type": "event-4"}]
    assert second_response.json["items"] == [{"type": "event-3"}, {"type": "event-2"}]
    assert second_response.json["previous_cursor"] == "0"
    assert second_response.json["has_previous"] is True
    assert backward_response.json["items"] == first_response.json["items"]
    assert backward_response.json["has_next"] is True


def test_events_endpoint_filters_before_pagination_and_reports_filtered_total(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {
            "type": "check_result",
            "wan_id": "wan-main",
            "ok": True,
            "reason": "ping ok: 223.5.5.5",
            "timestamp": "2026-04-03T09:00:00Z",
        },
        {
            "type": "recovery_started",
            "wan_id": "wan-main",
            "ok": False,
            "reason": "redial started",
            "timestamp": "2026-04-03T09:01:00Z",
        },
        {
            "type": "check_result",
            "wan_id": "wan-backup",
            "ok": False,
            "reason": "ping failed: 223.5.5.5",
            "timestamp": "2026-04-03T09:02:00Z",
        },
        {
            "type": "check_result",
            "wan_id": "wan-main",
            "ok": False,
            "reason": "ping failed: 1.1.1.1",
            "timestamp": "2026-04-03T09:03:00Z",
        },
    ]

    request, response = SanicTestClient(app).get(
        "/api/events?limit=1&type=check_result&outcome=error&search=223.5.5.5"
    )

    assert response.status_code == 200
    assert response.json["items"] == [
        {
            "type": "check_result",
            "wan_id": "wan-backup",
            "ok": False,
            "reason": "ping failed: 223.5.5.5",
            "timestamp": "2026-04-03T09:02:00Z",
        }
    ]
    assert response.json["has_more"] is False
    assert response.json["next_cursor"] is None
    assert response.json["total"] == 4
    assert response.json["filtered_total"] == 1


def test_events_endpoint_supports_oldest_first_sort_for_filtered_results(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "check_result", "ok": True, "timestamp": "2026-04-03T09:00:00Z"},
        {"type": "check_result", "ok": False, "timestamp": "2026-04-03T09:01:00Z"},
        {"type": "check_result", "ok": False, "timestamp": "2026-04-03T09:02:00Z"},
    ]

    request, response = SanicTestClient(app).get("/api/events?outcome=error&sort=asc")

    assert response.status_code == 200
    assert [item["timestamp"] for item in response.json["items"]] == [
        "2026-04-03T09:01:00Z",
        "2026-04-03T09:02:00Z",
    ]
    assert response.json["total"] == 3
    assert response.json["filtered_total"] == 2


def test_events_endpoint_rejects_invalid_pagination_query(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)

    request, response = SanicTestClient(app).get("/api/events?limit=0&cursor=nope")

    assert response.status_code == 400


def test_events_endpoint_rejects_invalid_pagination_direction(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)

    request, response = SanicTestClient(app).get("/api/events?direction=sideways")

    assert response.status_code == 400


def test_create_app_serves_frontend_index_from_static_dir(tmp_path: Path):
    static_dir = tmp_path / "dist"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html><body>WAN UI</body></html>", encoding="utf-8")

    app = create_app(static_dir=static_dir)

    request, response = SanicTestClient(app).get("/")

    assert response.status_code == 200
    assert "WAN UI" in response.text


def test_create_app_serves_frontend_asset_from_static_dir(tmp_path: Path):
    static_dir = tmp_path / "dist"
    assets_dir = static_dir / "assets"
    assets_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>WAN UI</body></html>", encoding="utf-8")
    (assets_dir / "app.css").write_text("body { color: red; }", encoding="utf-8")

    app = create_app(static_dir=static_dir)

    request, response = SanicTestClient(app).get("/assets/app.css")

    assert response.status_code == 200
    assert response.text == "body { color: red; }"


def test_create_app_serves_root_level_static_file_from_static_dir(tmp_path: Path):
    static_dir = tmp_path / "dist"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html><body>WAN UI</body></html>", encoding="utf-8")
    (static_dir / "favicon.ico").write_text("ico", encoding="utf-8")

    app = create_app(static_dir=static_dir)

    request, response = SanicTestClient(app).get("/favicon.ico")

    assert response.status_code == 200
    assert response.text == "ico"


def test_create_app_falls_back_to_index_for_frontend_routes(tmp_path: Path):
    static_dir = tmp_path / "dist"
    static_dir.mkdir()
    (static_dir / "index.html").write_text("<html><body>WAN UI</body></html>", encoding="utf-8")

    app = create_app(static_dir=static_dir)

    request, response = SanicTestClient(app).get("/dashboard/wan-main")

    assert response.status_code == 200
    assert "WAN UI" in response.text


def test_events_stream_endpoint_streams_live_events(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.stream_idle_timeout_seconds = 0.01
    app.ctx.stream_keepalive_limit = 1
    asyncio.run(app.ctx.event_bus.publish({"type": "boot"}))

    request, response = SanicTestClient(app).get("/api/stream")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert "data: {\"type\": \"boot\"}" not in response.text
    assert ": keepalive" in response.text


def test_get_status_returns_wans(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    body = response.json
    assert "wans" in body
    assert body["running_wan_ids"] == [app.ctx.config.wans[0].id]
    assert body["wans"][0]["running"] is True
    assert body["wans"][0]["recovery_attempts_in_window"] == 0


def test_status_includes_worker_runtime_state(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)

    class FakeTask:
        wan_id = "wan-main"
        config_fingerprint = "unchanged"
        consecutive_failures = 2
        last_result = "error"
        last_check_ok = False

        def cancel(self):
            return None

    async def fake_apply_config(_configs):
        return None

    app.ctx.monitor_supervisor.apply_config = fake_apply_config
    app.ctx.monitor_supervisor.tasks = {"wan-main": FakeTask()}

    request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    assert response.json["wans"][0]["consecutive_failures"] == 2
    assert response.json["wans"][0]["last_result"] == "error"
    assert response.json["wans"][0]["last_check_ok"] is False


def test_status_includes_recovery_attempts_in_window(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "recovery_started", "wan_id": "wan-main", "ok": True},
        {"type": "recovery_started", "wan_id": "wan-main", "ok": False},
        {"type": "recovery_started", "wan_id": "wan-other", "ok": True},
        {"type": "recovery_finished", "wan_id": "wan-main", "ok": True},
    ]

    request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    assert response.json["wans"][0]["recovery_attempts_in_window"] == 2


def test_status_marks_configured_wan_interface_presence(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {
        "interface": [{"interface": "fiber_primary", "up": True}]
    }

    request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    assert response.json["wans"][0]["interface_present"] is False


def test_get_system_interfaces_returns_items():
    app = create_app()
    request, response = SanicTestClient(app).get("/api/system/interfaces")

    assert response.status_code == 200
    assert response.json["items"] == []
    assert "source" in response.json
    assert "errors" in response.json
    assert "capabilities" in response.json


def test_system_interfaces_endpoint_marks_configured_interfaces(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {
        "interface": [
            {
                "interface": "wan",
                "up": True,
                "device": "eth0.2",
                "ipv4-address": [{"address": "198.51.100.10"}],
            },
            {
                "interface": "fiber_primary",
                "up": True,
                "device": "eth1.20",
                "ipv4-address": [],
            },
        ]
    }

    request, response = SanicTestClient(app).get("/api/system/interfaces")

    assert response.status_code == 200
    assert response.json["items"] == [
        {
            "interface_name": "fiber_primary",
            "device_name": "eth1.20",
            "runtime_interface_name": "eth1.20",
            "is_up": True,
            "ipv4": [],
            "configured_wan_id": None,
            "configured": False,
        },
        {
            "interface_name": "wan",
            "device_name": "eth0.2",
            "runtime_interface_name": "eth0.2",
            "is_up": True,
            "ipv4": ["198.51.100.10"],
            "configured_wan_id": "wan-main",
            "configured": True,
        },
    ]
    assert response.json["source"] == "custom"
    assert response.json["errors"] == []
    

def test_system_interfaces_reports_connection_mode_and_selected_tool(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.config = AppConfig.from_dict(
        {
            "global": {
                "system_connection": {
                    "mode": "ssh",
                    "ssh": {
                        "host": "192.168.1.1",
                        "port": 22,
                        "username": "root",
                        "auth_type": "password",
                        "password": "secret",
                    },
                },
                "tooling": {
                    "interface_discovery": "ubus",
                },
            },
            "wans": [],
        }
    )

    request, response = SanicTestClient(app).get("/api/system/interfaces")

    assert response.status_code == 200
    assert response.json["connection_mode"] == "ssh"
    assert response.json["tooling"]["interface_discovery"] == "ubus"


def test_runtime_metadata_includes_expected_config_path(tmp_path: Path, monkeypatch):
    config_path = tmp_path / "data" / "config.yaml"
    monkeypatch.setenv("WAN_MONITOR_CONFIG", str(config_path))

    app = create_app()
    request, response = SanicTestClient(app).get("/api/system/runtime")

    assert response.status_code == 200
    assert response.json["config_path"] == str(config_path)
    assert response.json["app_name"] == APP_NAME
    assert response.json["version"]


def test_create_app_bootstraps_runtime_config_from_example(tmp_path: Path, monkeypatch):
    config_path = tmp_path / "data" / "config.yaml"
    monkeypatch.setenv("WAN_MONITOR_CONFIG", str(config_path))

    app = create_app()

    assert app.ctx.config_path == config_path
    assert config_path.exists()
    assert config_path.read_text(encoding="utf-8") == default_bootstrap_config_text()
    assert app.ctx.config.wans == []


def test_create_app_replaces_legacy_demo_config_with_empty_runtime_config(tmp_path: Path, monkeypatch):
    config_path = tmp_path / "data" / "config.yaml"
    config_path.parent.mkdir(parents=True, exist_ok=True)
    config_path.write_text(example_config_text(), encoding="utf-8")
    monkeypatch.setenv("WAN_MONITOR_CONFIG", str(config_path))

    app = create_app()

    assert config_path.read_text(encoding="utf-8") == default_bootstrap_config_text()
    assert app.ctx.config.wans == []

def test_create_app_keeps_configured_missing_interfaces_in_place(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.interface_dump_provider = lambda: {"interface": []}

    request, response = SanicTestClient(app).get("/api/config")

    assert response.status_code == 200
    assert response.json["wans"][0]["interface_name"] == "wan"


def test_default_listen_port_uses_env_override(monkeypatch):
    monkeypatch.setenv("WAN_MONITOR_PORT", "18080")

    assert default_listen_port() == 18080


def test_default_listen_port_falls_back_for_invalid_value(monkeypatch):
    monkeypatch.setenv("WAN_MONITOR_PORT", "invalid")

    assert default_listen_port() == 8080


def test_manual_recovery_returns_404_for_unknown_wan():
    chinese_app = create_app()
    request, response = SanicTestClient(chinese_app).post(
        "/api/wans/unknown/actions/run-recovery",
        headers={"X-Locale": "zh-CN"},
    )

    assert response.status_code == 404
    assert response.json["code"] == "wan.not_found"
    assert response.json["message"] == ZH_CN_MESSAGES["wan.not_found"]

    english_app = create_app()
    request, english_response = SanicTestClient(english_app).post(
        "/api/wans/unknown/actions/run-recovery",
        headers={"X-Locale": "en-US"},
    )

    assert english_response.status_code == 404
    assert english_response.json["code"] == "wan.not_found"
    assert english_response.json["message"] == EN_US_MESSAGES["wan.not_found"]


def test_patch_wan_config_rejects_id_change(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    wan_id = app.ctx.config.wans[0].id

    request, response = SanicTestClient(app).patch(
        f"/api/config/wans/{wan_id}",
        json={"id": "mutated-id"},
    )

    assert response.status_code == 400
    assert response.json["code"] == "wan.id_immutable"
    assert response.json["message"] == EN_US_MESSAGES["wan.id_immutable"]


def test_patch_wan_config_rejects_duplicate_interface_name(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global: {}
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
  - id: wan-backup
    enabled: false
    display_name: Backup WAN
    interface_name: fiber_primary
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )
    app = create_app(config_path=config_path)

    request, response = SanicTestClient(app).patch(
        "/api/config/wans/wan-main",
        json={"interface_name": "fiber_primary"},
    )

    assert response.status_code == 400
    assert response.json["code"] == "wan.interface_conflict"


def test_put_config_saves_to_disk(tmp_path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        SAMPLE_CONFIG_YAML,
        encoding="utf-8",
    )

    app = create_app(config_path=config_path)
    updated_config = app.ctx.config.to_dict()
    updated_config["wans"][0]["display_name"] = "Primary WAN"

    request, response = SanicTestClient(app).put("/api/config", json=updated_config)

    assert response.status_code == 200
    assert response.json["wans"][0]["display_name"] == "Primary WAN"
    reloaded = create_app(config_path=config_path)
    assert reloaded.ctx.config.wans[0].display_name == "Primary WAN"


def test_put_config_accepts_global_only_payload_and_preserves_wans(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        SAMPLE_CONFIG_YAML,
        encoding="utf-8",
    )

    app = create_app(config_path=config_path)
    request, response = SanicTestClient(app).put(
        "/api/config",
        json={
            "event_buffer_size": 300,
            "command_timeout_seconds": 25,
            "default_cooldown_seconds": 90,
        },
    )

    assert response.status_code == 200
    assert response.json["global"]["event_buffer_size"] == 300
    assert response.json["wans"][0]["id"] == "wan-main"


def test_config_api_echoes_ssh_secrets_on_get_and_put(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    payload = {
        "global": {
            "system_connection": {
                "mode": "ssh",
                "ssh": {
                    "host": "192.168.1.1",
                    "port": 22,
                    "username": "root",
                    "auth_type": "key",
                    "private_key": "PRIVATE KEY DATA",
                    "passphrase": "secret-passphrase",
                },
            }
        },
        "wans": [],
    }

    request, put_response = SanicTestClient(app).put("/api/config", json=payload)

    assert put_response.status_code == 200
    assert put_response.json["global"]["system_connection"]["ssh"]["private_key"] == "PRIVATE KEY DATA"
    assert put_response.json["global"]["system_connection"]["ssh"]["passphrase"] == "secret-passphrase"

    reloaded_app = create_app(
        config_path=app.ctx.config_path,
        interface_dump_provider=lambda: {"interface": []},
        enable_monitoring=False,
    )
    request, get_response = SanicTestClient(reloaded_app).get("/api/config")

    assert get_response.status_code == 200
    assert get_response.json["global"]["system_connection"]["ssh"]["private_key"] == "PRIVATE KEY DATA"
    assert get_response.json["global"]["system_connection"]["ssh"]["passphrase"] == "secret-passphrase"


def test_events_persist_across_app_restarts(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(SAMPLE_CONFIG_YAML, encoding="utf-8")

    first_app = create_app(config_path=config_path, enable_monitoring=False)
    asyncio.run(first_app.ctx.event_bus.publish({"type": "boot"}))
    asyncio.run(first_app.ctx.event_bus.publish({"type": "check_result", "ok": True}))

    second_app = create_app(config_path=config_path, enable_monitoring=False)
    request, response = SanicTestClient(second_app).get("/api/events")

    assert response.status_code == 200
    assert [item["type"] for item in response.json["items"]] == ["check_result", "boot"]


def test_events_are_trimmed_to_buffer_size_in_persistent_store(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        SAMPLE_CONFIG_YAML.replace("event_buffer_size: 200", "event_buffer_size: 2"),
        encoding="utf-8",
    )

    app = create_app(config_path=config_path, enable_monitoring=False)
    asyncio.run(app.ctx.event_bus.publish({"type": "first"}))
    asyncio.run(app.ctx.event_bus.publish({"type": "second"}))
    asyncio.run(app.ctx.event_bus.publish({"type": "third"}))

    reloaded = create_app(config_path=config_path, enable_monitoring=False)
    request, response = SanicTestClient(reloaded).get("/api/events")

    assert response.status_code == 200
    assert [item["type"] for item in response.json["items"]] == ["third", "second"]


def test_manual_recovery_happy_path_invokes_runner_and_records_events(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    wan_id = app.ctx.config.wans[0].id
    calls: list[list[list[str]]] = []

    async def fake_runner(commands):
        calls.append([list(command) for command in commands])
        return True, [{"command": list(commands[0]), "returncode": 0}]

    app.ctx.recovery_runner = fake_runner

    request, response = SanicTestClient(app).post(f"/api/wans/{wan_id}/actions/run-recovery")

    assert response.status_code == 200
    expected_commands = build_redial_commands(app.ctx.config.wans[0].interface_name, 3)
    assert calls == [expected_commands]
    assert response.json["commands"] == expected_commands
    events = app.ctx.event_bus.snapshot()
    assert [event["type"] for event in events] == ["recovery_started", "recovery_finished"]
    assert events[0]["commands"] == expected_commands
    assert events[0]["recovery_details"] == {
        "connection_mode": "host",
        "recovery_scope": "logical_wan",
        "logical_interface_name": "wan",
        "recovery_tool": "ubus",
    }
    assert events[0]["wan_display_name"] == "Main WAN"
    assert events[1]["ok"] is True
    assert events[1]["commands"] == expected_commands
    assert events[1]["recovery_details"] == events[0]["recovery_details"]
    assert events[1]["wan_display_name"] == "Main WAN"


def test_manual_recovery_host_reboot_device_is_normalized_to_restart_interface(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  system_connection:
    mode: host
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [223.5.5.5]
        timeout_seconds: 3
    recovery:
      type: reboot_device
      delay_seconds: 3
""".strip(),
        encoding="utf-8",
    )
    app = create_app(config_path=config_path, enable_monitoring=False)

    async def fake_runner(commands):
        return True, [{"command": list(commands[0]), "returncode": 0, "stdout": "", "stderr": ""}]

    app.ctx.recovery_runner = fake_runner
    request, response = SanicTestClient(app).post("/api/wans/wan-main/actions/run-recovery")

    assert response.status_code == 200
    assert response.json["commands"] == [
        ["ubus", "call", "network.interface.wan", "down"],
        ["sleep", "3"],
        ["ubus", "call", "network.interface.wan", "up"],
    ]
    assert response.json["recovery_details"] == {
        "connection_mode": "host",
        "recovery_scope": "logical_wan",
        "logical_interface_name": "wan",
        "recovery_tool": "ubus",
    }


def test_parse_interface_dump_returns_all_interfaces_without_wan_name_filter():
    dump = {
        "interface": [
            {
                "interface": "wan",
                "up": True,
                "device": "eth0.2",
                "ipv4-address": [{"address": "198.51.100.10"}],
            },
            {
                "interface": "fiber_primary",
                "up": True,
                "device": "eth1.20",
                "ipv4-address": [{"address": "203.0.113.8"}],
            },
            {"interface": "lte_backup", "up": False, "device": "wwan0", "ipv4-address": []},
            "not-an-interface",
        ]
    }

    results = parse_interface_dump(dump)

    assert [item["interface_name"] for item in results] == ["fiber_primary", "lte_backup", "wan"]
    assert results[0]["is_up"] is True
    assert results[0]["device_name"] == "eth1.20"
    assert results[0]["ipv4"] == ["203.0.113.8"]


def test_parse_interface_dump_includes_runtime_interface_name_when_present():
    dump = {
        "interface": [
            {
                "interface": "wan",
                "up": True,
                "device": "eth0",
                "l3_device": "pppoe-wan",
                "ipv4-address": [{"address": "198.51.100.10"}],
            }
        ]
    }

    results = parse_interface_dump(dump)

    assert results == [
        {
            "interface_name": "wan",
            "device_name": "eth0",
            "runtime_interface_name": "pppoe-wan",
            "is_up": True,
            "ipv4": ["198.51.100.10"],
        }
    ]


def test_parse_interface_dump_ignores_malformed_input():
    assert parse_interface_dump(None) == []
    assert parse_interface_dump({"interface": "wan"}) == []
    assert parse_interface_dump({"interface": [None, {}, {"interface": "lan"}]}) == [
        {
            "interface_name": "lan",
            "device_name": None,
            "runtime_interface_name": None,
            "is_up": False,
            "ipv4": [],
        }
    ]


def test_read_interface_dump_prefers_ubus_and_falls_back_to_ip_json():
    calls: list[list[str]] = []

    def fake_runner(command: list[str]) -> str:
        calls.append(command)
        if command == ["ubus", "call", "network.interface", "dump"]:
            raise RuntimeError("ubus unavailable")
        if command == ["ip", "-json", "link", "show"]:
            return json_module.dumps(
                [
                    {"ifname": "eth0", "operstate": "UP"},
                    {"ifname": "eth0.2", "operstate": "UP"},
                ]
            )
        if command == ["ip", "-json", "addr", "show"]:
            return json_module.dumps(
                [
                    {
                        "ifname": "eth0.2",
                        "addr_info": [{"family": "inet", "local": "198.51.100.10"}],
                    }
                ]
            )
        raise AssertionError(f"unexpected command: {command}")

    dump = read_interface_dump(command_runner=fake_runner)

    assert calls == [
        ["ubus", "call", "network.interface", "dump"],
        ["ip", "-json", "link", "show"],
        ["ip", "-json", "addr", "show"],
    ]
    assert dump == {
        "interface": [
            {"interface": "eth0", "device": "eth0", "up": True, "ipv4-address": []},
            {
                "interface": "eth0.2",
                "device": "eth0.2",
                "up": True,
                "ipv4-address": [{"address": "198.51.100.10"}],
            },
        ]
    }


def test_read_interface_dump_returns_empty_dump_when_all_sources_fail():
    def failing_runner(_command: list[str]) -> str:
        raise RuntimeError("no command available")

    assert read_interface_dump(command_runner=failing_runner) == {"interface": []}


def test_read_interface_discovery_snapshot_prefers_selected_ip_tool():
    calls: list[list[str]] = []

    def fake_runner(command: list[str]) -> str:
        calls.append(command)
        if command == ["ip", "-json", "link", "show"]:
            return json_module.dumps([{"ifname": "eth0", "operstate": "UP"}])
        if command == ["ip", "-json", "addr", "show"]:
            return json_module.dumps([{"ifname": "eth0", "addr_info": []}])
        raise AssertionError(f"unexpected command: {command}")

    snapshot = read_interface_discovery_snapshot(
        command_runner=fake_runner,
        preferred_tool="ip",
    )

    assert calls == [
        ["ip", "-json", "link", "show"],
        ["ip", "-json", "addr", "show"],
    ]
    assert snapshot["source"] == "ip-json"


def test_read_managed_wan_dump_prefers_explicit_wan_status_commands():
    calls: list[list[str]] = []

    def fake_runner(command: list[str]) -> str:
        calls.append(command)
        if command == ["ubus", "call", "network.interface.wan", "status"]:
            return json_module.dumps(
                {
                    "up": True,
                    "device": "eth0.2",
                    "ipv4-address": [{"address": "198.51.100.10"}],
                }
            )
        raise AssertionError(f"unexpected command: {command}")

    dump = read_managed_wan_dump(command_runner=fake_runner)

    assert calls == [
        ["ubus", "list", "network.interface.*"],
        ["ubus", "call", "network.interface.wan", "status"],
    ]
    assert dump == {
        "interface": [
            {
                "interface": "wan",
                "device": "eth0.2",
                "l3_device": "eth0.2",
                "up": True,
                "ipv4-address": [{"address": "198.51.100.10"}],
            }
        ]
    }


def test_read_managed_wan_snapshot_falls_back_to_ip_default_route():
    calls: list[list[str]] = []

    def fake_runner(command: list[str]) -> str:
        calls.append(command)
        if command == ["ubus", "call", "network.interface.wan", "status"]:
            raise RuntimeError("ubus not found")
        if command == ["ip", "-json", "route", "show", "default"]:
            return json_module.dumps([{"dst": "default", "dev": "eth0"}])
        if command == ["ip", "-json", "addr", "show"]:
            return json_module.dumps(
                [
                    {
                        "ifname": "eth0",
                        "operstate": "UP",
                        "addr_info": [{"family": "inet", "local": "198.51.100.10"}],
                    }
                ]
            )
        raise AssertionError(f"unexpected command: {command}")

    snapshot = read_managed_wan_snapshot(command_runner=fake_runner)

    assert calls == [
        ["ubus", "list", "network.interface.*"],
        ["ubus", "call", "network.interface.wan", "status"],
        ["ip", "-json", "route", "show", "default"],
        ["ip", "-json", "addr", "show"],
    ]
    assert snapshot["source"] == "ip-default-route"
    assert snapshot["dump"] == {
        "interface": [
            {
                "interface": "wan",
                "device": "eth0",
                "up": True,
                "ipv4-address": [{"address": "198.51.100.10"}],
            }
        ]
    }

def test_read_managed_wan_snapshot_prefers_ubus_for_logical_wans_even_when_ip_is_selected():
    calls: list[list[str]] = []

    def fake_runner(command: list[str]) -> str:
        calls.append(command)
        if command == ["ubus", "list", "network.interface.*"]:
            return "\n".join(
                [
                    "network.interface.lan",
                    "network.interface.wan1",
                    "network.interface.wan1_6",
                    "network.interface.wan2",
                ]
            )
        if command == ["ubus", "call", "network.interface.wan1", "status"]:
            return json_module.dumps(
                {
                    "up": True,
                    "device": "eth0",
                    "ipv4-address": [{"address": "10.10.11.10"}],
                }
            )
        if command == ["ubus", "call", "network.interface.wan2", "status"]:
            return json_module.dumps(
                {
                    "up": True,
                    "device": "eth1",
                    "ipv4-address": [{"address": "10.10.12.10"}],
                }
            )
        raise AssertionError(f"unexpected command: {command}")

    snapshot = read_managed_wan_snapshot(command_runner=fake_runner, preferred_tool="ip")

    assert calls == [
        ["ubus", "list", "network.interface.*"],
        ["ubus", "call", "network.interface.wan1", "status"],
        ["ubus", "call", "network.interface.wan2", "status"],
    ]
    assert snapshot["source"] == "ubus-wan"
    assert [item["interface"] for item in snapshot["dump"]["interface"]] == ["wan1", "wan2"]


def test_read_managed_wan_snapshot_prefers_runtime_pppoe_interface_when_available():
    def fake_runner(command: list[str]) -> str:
        if command == ["ubus", "list", "network.interface.*"]:
            return "network.interface.wan"
        if command == ["ubus", "call", "network.interface.wan", "status"]:
            return json_module.dumps(
                {
                    "up": True,
                    "device": "eth0",
                    "l3_device": "pppoe-wan",
                    "ipv4-address": [{"address": "198.51.100.10"}],
                }
            )
        raise AssertionError(f"unexpected command: {command}")

    snapshot = read_managed_wan_snapshot(command_runner=fake_runner)

    assert snapshot["dump"] == {
        "interface": [
            {
                "interface": "wan",
                "device": "eth0",
                "l3_device": "pppoe-wan",
                "up": True,
                "ipv4-address": [{"address": "198.51.100.10"}],
            }
        ]
    }


def test_merge_interface_discovery_snapshots_preserves_runtime_interface_name():
    merged = merge_interface_discovery_snapshots(
        {
            "dump": {
                "interface": [
                    {"interface": "eth2", "device": "eth2", "up": True, "ipv4-address": []},
                ]
            },
            "source": "ubus",
            "errors": [],
        },
        {
            "dump": {
                "interface": [
                    {
                        "interface": "wan1",
                        "device": "eth2",
                        "l3_device": "pppoe-wan1",
                        "up": True,
                        "ipv4-address": [{"address": "116.5.212.32"}],
                    }
                ]
            },
            "source": "ubus-wan",
            "errors": [],
        },
    )

    assert parse_interface_dump(merged["dump"]) == [
        {
            "interface_name": "wan1",
            "device_name": "eth2",
            "runtime_interface_name": "pppoe-wan1",
            "is_up": True,
            "ipv4": ["116.5.212.32"],
        }
    ]


def test_put_config_returns_echoed_ssh_credentials_and_host_normalized_recovery():
    app = create_app(enable_monitoring=False)
    client = SanicTestClient(app)

    payload = {
        "global": {
            "system_connection": {
                "mode": "host",
                "ssh": {
                    "host": "192.168.1.1",
                    "port": 22,
                    "username": "root",
                    "auth_type": "password",
                    "password": "secret",
                    "private_key": "PRIVATE KEY",
                    "passphrase": "phrase",
                },
            },
            "tooling": {
                "interface_discovery": "ubus",
                "ping": "ping",
                "http": "curl",
                "restart_interface": "ifdown_ifup",
                "redial": "ifup",
            },
        },
        "wans": [
            {
                "id": "wan-main",
                "enabled": True,
                "display_name": "Main WAN",
                "interface_name": "wan",
                "check_mode": "all",
                "check_interval_seconds": 10,
                "failure_threshold": 3,
                "cooldown_seconds": 60,
                "checks": [{"type": "ping", "enabled": True, "targets": ["223.5.5.5"], "timeout_seconds": 3}],
                "recovery": {"type": "redial", "delay_seconds": 3},
            }
        ],
    }

    request, response = client.put("/api/config", json=payload)

    assert request.method == "PUT"
    assert response.status == 200
    body = response.json
    assert body["global"]["system_connection"]["ssh"]["password"] == "secret"
    assert body["global"]["system_connection"]["ssh"]["private_key"] == "PRIVATE KEY"
    assert body["global"]["system_connection"]["ssh"]["passphrase"] == "phrase"
    assert body["global"]["tooling"]["restart_interface"] == "ubus"
    assert body["wans"][0]["recovery"]["type"] == "restart_interface"


def test_detect_command_capabilities_reports_known_commands(monkeypatch):
    command_paths = {
        "ubus": "/usr/bin/ubus",
        "ip": "/usr/sbin/ip",
        "ping": "/bin/ping",
        "curl": "/usr/bin/curl",
    }

    monkeypatch.setattr("shutil.which", lambda command: command_paths.get(command))

    assert detect_command_capabilities() == {
        "ubus": True,
        "ip": True,
        "ping": True,
        "curl": True,
    }


def test_read_interface_discovery_snapshot_falls_back_to_sysfs(tmp_path: Path):
    sysfs_root = tmp_path / "sysfs"
    wan_dir = sysfs_root / "wan"
    wan_dir.mkdir(parents=True)
    (wan_dir / "operstate").write_text("up\n", encoding="utf-8")
    lan_dir = sysfs_root / "lan1"
    lan_dir.mkdir(parents=True)
    (lan_dir / "operstate").write_text("down\n", encoding="utf-8")

    def failing_runner(_command: list[str]) -> str:
        raise RuntimeError("missing command")

    snapshot = read_interface_discovery_snapshot(command_runner=failing_runner, sysfs_root=sysfs_root)

    assert snapshot["source"] == "sysfs"
    assert snapshot["errors"] == [
        "ubus unavailable: missing command",
        "ip-json unavailable: missing command",
    ]
    assert snapshot["dump"] == {
        "interface": [
            {"interface": "lan1", "device": "lan1", "up": False, "ipv4-address": []},
            {"interface": "wan", "device": "wan", "up": True, "ipv4-address": []},
        ]
    }


def test_get_system_config_file_returns_metadata(tmp_path: Path):
    config_path = tmp_path / "data" / "config.yaml"
    config_path.parent.mkdir(parents=True, exist_ok=True)
    config_path.write_text("global: {}\nwans: []\n", encoding="utf-8")

    app = create_app(config_path=config_path)
    request, response = SanicTestClient(app).get("/api/system/config-file")

    assert response.status_code == 200
    assert response.json["path"] == str(config_path)
    assert response.json["exists"] is True
    assert response.json["size_bytes"] == config_path.stat().st_size
    assert response.json["sha256"] == sha256(config_path.read_bytes()).hexdigest()
    assert response.json["modified_at"]


def test_get_system_maintenance_returns_supported_actions(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)

    request, response = SanicTestClient(app).get("/api/system/maintenance")

    assert response.status_code == 200
    assert response.json == {
        "actions": [
            {"id": "reload-runtime", "supported": True, "running": False},
            {"id": "restart-monitoring", "supported": True, "running": False},
            {"id": "create-backup", "supported": True, "running": False},
        ]
    }


def test_post_system_maintenance_reload_runtime_reloads_config_from_disk(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text("global: {}\nwans: []\n", encoding="utf-8")
    app = create_app(config_path=config_path)

    config_path.write_text(SAMPLE_CONFIG_YAML, encoding="utf-8")

    request, response = SanicTestClient(app).post("/api/system/maintenance/reload-runtime")

    assert response.status_code == 200
    assert response.json["action"] == "reload-runtime"
    assert response.json["ok"] is True
    assert response.json["wan_count"] == 1
    assert app.ctx.config.wans[0].id == "wan-main"


def test_post_system_maintenance_create_backup_writes_backup_file(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(SAMPLE_CONFIG_YAML, encoding="utf-8")
    app = create_app(config_path=config_path)

    request, response = SanicTestClient(app).post("/api/system/maintenance/create-backup")

    assert response.status_code == 200
    assert response.json["action"] == "create-backup"
    assert response.json["ok"] is True
    backup_path = Path(response.json["backup_path"])
    assert backup_path.exists()
    assert backup_path.read_text(encoding="utf-8") == config_path.read_text(encoding="utf-8")
