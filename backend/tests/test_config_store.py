from pathlib import Path

import yaml

from wan_monitor.config.store import ConfigStore


def test_load_repairs_missing_global_sections_and_writes_back(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 300
wans: []
""".strip(),
        encoding="utf-8",
    )

    config = ConfigStore.load(config_path)
    repaired = yaml.safe_load(config_path.read_text(encoding="utf-8"))

    assert config.global_settings.event_buffer_size == 300
    assert repaired["global"]["system_connection"]["mode"] == "host"
    assert repaired["global"]["tooling"]["interface_discovery"] == "ubus"
    assert repaired["global"]["command_timeout_seconds"] == 20
    assert repaired["global"]["default_cooldown_seconds"] == 60


def test_load_replaces_malformed_nested_global_sections_with_defaults(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 250
  system_connection: null
  tooling: []
wans: []
""".strip(),
        encoding="utf-8",
    )

    config = ConfigStore.load(config_path)
    repaired = yaml.safe_load(config_path.read_text(encoding="utf-8"))

    assert config.global_settings.system_connection.mode.value == "host"
    assert repaired["global"]["system_connection"]["ssh"]["port"] == 22
    assert repaired["global"]["tooling"]["http"] == "curl"


def test_load_repairs_missing_locale_mode_with_auto(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 250
wans: []
""".strip(),
        encoding="utf-8",
    )

    config = ConfigStore.load(config_path)
    repaired = yaml.safe_load(config_path.read_text(encoding="utf-8"))

    assert config.global_settings.locale_mode == "auto"
    assert repaired["global"]["locale_mode"] == "auto"


def test_load_repairs_missing_theme_mode_with_auto(tmp_path: Path):
    config_path = tmp_path / "config.yaml"
    config_path.write_text(
        """
global:
  event_buffer_size: 250
  locale_mode: auto
wans: []
""".strip(),
        encoding="utf-8",
    )

    config = ConfigStore.load(config_path)
    repaired = yaml.safe_load(config_path.read_text(encoding="utf-8"))

    assert config.global_settings.theme_mode == "auto"
    assert repaired["global"]["theme_mode"] == "auto"
