from importlib.resources import files

import yaml

from wan_monitor.config.models import AppConfig


def test_example_config_matches_current_schema():
    raw_text = files("wan_monitor.config").joinpath("config.example.yaml").read_text(encoding="utf-8")

    payload = yaml.safe_load(raw_text)
    config = AppConfig.from_dict(payload)

    assert config.global_settings.system_connection.mode.value == "host"
    assert config.global_settings.tooling.interface_discovery.value == "ip"
    assert config.global_settings.command_timeout_seconds == 20
