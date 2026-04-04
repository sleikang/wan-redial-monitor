from pathlib import Path

import pytest

from wan_monitor.config.models import (
    AppConfig,
    ConfigValidationError,
    IpRegexMode,
    RecoveryType,
    build_default_wan_config,
    default_ssh_connection_payload,
    default_tooling_payload,
)
from wan_monitor.config.store import ConfigStore


def test_config_store_applies_defaults_for_omitted_optional_fields(tmp_path: Path):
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
        targets:
          - 223.5.5.5
      - type: http
        urls:
          - https://connectivitycheck.gstatic.com/generate_204
      - type: ip_regex
        mode: allow
        patterns:
          - '^192\\.168\\.'
    recovery:
      type: redial
      delay_seconds: 3
""".strip()
    )

    config = ConfigStore.load(config_path)

    wan = config.wans[0]
    assert config.global_settings.event_buffer_size == 200
    assert config.global_settings.command_timeout_seconds == 20
    assert config.global_settings.default_cooldown_seconds == 60
    assert wan.checks[0].enabled is True
    assert wan.checks[0].timeout_seconds == 3
    assert wan.checks[1].enabled is True
    assert wan.checks[1].timeout_seconds == 5
    assert wan.checks[2].enabled is True
    assert wan.checks[2].ipv4_only is True


def test_config_store_loads_multi_wan_yaml_config(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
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
          - 1.1.1.1
        timeout_seconds: 3
      - type: http
        enabled: true
        urls:
          - https://connectivitycheck.gstatic.com/generate_204
          - https://cp.cloudflare.com/generate_204
        timeout_seconds: 5
      - type: ip_regex
        enabled: true
        mode: deny
        patterns:
          - '^10\\.'
    recovery:
      type: redial
      delay_seconds: 3
""".strip()
    )

    config = ConfigStore.load(config_path)

    assert isinstance(config, AppConfig)
    assert config.wans[0].id == "wan-main"
    assert config.wans[0].checks[2].mode is IpRegexMode.DENY


def test_config_store_round_trips_validated_multi_wan_yaml(tmp_path: Path):
    source_path = tmp_path / "config.yaml"
    output_path = tmp_path / "saved.yaml"
    source_path.write_text(
        """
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
        targets: [1.1.1.1]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
""".strip()
    )

    config = ConfigStore.load(source_path)
    ConfigStore.save(config, output_path)

    saved = ConfigStore.load(output_path)
    assert saved == config


def test_build_default_wan_config_creates_disabled_valid_entry():
    wan = build_default_wan_config("fiber_primary")

    assert wan.id == "wan-fiber-primary"
    assert wan.enabled is False
    assert wan.display_name == "fiber_primary"
    assert wan.interface_name == "fiber_primary"
    assert wan.device_name is None
    assert wan.recovery.type is RecoveryType.REDIAL
    assert wan.checks[0].type == "ping"


def test_config_store_round_trips_device_name(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 200
  command_timeout_seconds: 20
  default_cooldown_seconds: 60
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    device_name: eth0
    runtime_interface_name: pppoe-wan
    check_interval_seconds: 10
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        enabled: true
        targets: [1.1.1.1]
        timeout_seconds: 3
    recovery:
      type: redial
      delay_seconds: 3
""".strip()
    )

    loaded = ConfigStore.load(config_path)
    assert loaded.wans[0].device_name == "eth0"
    assert loaded.wans[0].runtime_interface_name == "pppoe-wan"

    output_path = tmp_path / "saved.yaml"
    ConfigStore.save(loaded, output_path)
    saved = ConfigStore.load(output_path)
    assert saved.wans[0].device_name == "eth0"
    assert saved.wans[0].runtime_interface_name == "pppoe-wan"


def test_global_config_accepts_theme_mode_light() -> None:
    config = AppConfig.from_dict(
        {
            "global": {
                "event_buffer_size": 200,
                "command_timeout_seconds": 20,
                "default_cooldown_seconds": 60,
                "locale_mode": "auto",
                "theme_mode": "light",
                "system_connection": {"mode": "host", "ssh": default_ssh_connection_payload()},
                "tooling": default_tooling_payload(),
            },
            "wans": [],
        }
    )

    assert config.global_settings.theme_mode == "light"


def test_global_config_rejects_unknown_theme_mode() -> None:
    with pytest.raises(ConfigValidationError, match="global.theme_mode"):
        AppConfig.from_dict(
            {
                "global": {
                    "event_buffer_size": 200,
                    "command_timeout_seconds": 20,
                    "default_cooldown_seconds": 60,
                    "locale_mode": "auto",
                    "theme_mode": "sepia",
                    "system_connection": {"mode": "host", "ssh": default_ssh_connection_payload()},
                    "tooling": default_tooling_payload(),
                },
                "wans": [],
            }
        )




@pytest.mark.parametrize(
    ("yaml_snippet", "expected_message"),
    [
        ("event_buffer_size: 0", "global.event_buffer_size"),
        ("command_timeout_seconds: -1", "global.command_timeout_seconds"),
        ("check_interval_seconds: 0", "wan.check_interval_seconds"),
        ("failure_threshold: 0", "wan.failure_threshold"),
        ("cooldown_seconds: -1", "wan.cooldown_seconds"),
        ("timeout_seconds: 0", "ping.timeout_seconds"),
        ("timeout_seconds: -1", "http.timeout_seconds"),
        ("delay_seconds: 0", "recovery.delay_seconds"),
    ],
)
def test_config_store_rejects_non_positive_operational_values(
    tmp_path: Path, yaml_snippet: str, expected_message: str
):
    if expected_message.startswith("global."):
        config_text = f"""
global:
  {yaml_snippet}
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
        targets: [1.1.1.1]
    recovery:
      type: redial
      delay_seconds: 3
"""
    elif expected_message.startswith("wan."):
        config_text = f"""
global:
  event_buffer_size: 200
  command_timeout_seconds: 20
  default_cooldown_seconds: 60
wans:
  - id: wan-main
    enabled: true
    display_name: Main WAN
    interface_name: wan
    {yaml_snippet}
    failure_threshold: 3
    cooldown_seconds: 60
    checks:
      - type: ping
        targets: [1.1.1.1]
    recovery:
      type: redial
      delay_seconds: 3
"""
        if expected_message == "wan.failure_threshold":
            config_text = f"""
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
    {yaml_snippet}
    cooldown_seconds: 60
    checks:
      - type: ping
        targets: [1.1.1.1]
    recovery:
      type: redial
      delay_seconds: 3
"""
        if expected_message == "wan.cooldown_seconds":
            config_text = f"""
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
    {yaml_snippet}
    checks:
      - type: ping
        targets: [1.1.1.1]
    recovery:
      type: redial
      delay_seconds: 3
"""
    elif expected_message.startswith("ping."):
        config_text = f"""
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
        targets: [1.1.1.1]
        {yaml_snippet}
    recovery:
      type: redial
      delay_seconds: 3
"""
    elif expected_message.startswith("http."):
        config_text = f"""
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
      - type: http
        enabled: true
        urls: [https://example.com]
        {yaml_snippet}
    recovery:
      type: redial
      delay_seconds: 3
"""
    else:
        config_text = f"""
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
      - type: ip_regex
        enabled: true
        mode: allow
        patterns: ['^192\\.168\\.']
    recovery:
      type: redial
      {yaml_snippet}
"""

    config_path = tmp_path / "config.yaml"
    config_path.write_text(config_text.strip())

    with pytest.raises(ValueError, match=expected_message):
        ConfigStore.load(config_path)


def test_config_store_rejects_invalid_ip_regex_mode(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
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
      - type: ip_regex
        enabled: true
        mode: invalid
        patterns: ['^10\\.']
    recovery:
      type: redial
      delay_seconds: 3
""".strip()
    )

    with pytest.raises(ValueError, match="ip_regex.mode"):
        ConfigStore.load(config_path)
