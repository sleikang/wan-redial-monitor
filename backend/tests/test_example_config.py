from importlib.resources import files

import yaml

from wan_monitor.config.models import AppConfig


def test_example_config_matches_current_schema():
    raw_text = files("wan_monitor.config").joinpath("config.example.yaml").read_text(encoding="utf-8")

    payload = yaml.safe_load(raw_text)
    config = AppConfig.from_dict(payload)

    assert config.global_settings.system_connection.mode.value == "host"
    assert config.global_settings.tooling.interface_discovery.value == "ubus"
    assert config.global_settings.tooling.http.value == "curl"
    assert config.global_settings.tooling.restart_interface.value == "ubus"
    assert config.global_settings.command_timeout_seconds == 20
    assert config.global_settings.theme_mode == "auto"
    assert config.wans[0].device_name == "eth0"
    assert config.wans[0].runtime_interface_name == "eth0"
