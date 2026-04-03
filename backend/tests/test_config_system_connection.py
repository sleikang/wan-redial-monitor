from wan_monitor.config.models import AppConfig, ConfigValidationError, normalize_app_config_for_runtime


def test_app_config_accepts_ssh_password_connection():
    config = AppConfig.from_dict(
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
                    "ping": "ping",
                    "http": "curl",
                    "restart_interface": "ubus",
                    "redial": "ifup",
                },
            },
            "wans": [],
        }
    )

    assert config.global_settings.system_connection.mode.value == "ssh"
    assert config.global_settings.tooling.interface_discovery.value == "ubus"


def test_app_config_rejects_ssh_key_mode_without_private_key():
    try:
        AppConfig.from_dict(
            {
                "global": {
                    "system_connection": {
                        "mode": "ssh",
                        "ssh": {
                            "host": "192.168.1.1",
                            "port": 22,
                            "username": "root",
                            "auth_type": "key",
                        },
                    }
                },
                "wans": [],
            }
        )
    except ConfigValidationError as exc:
        assert "private_key" in str(exc)
    else:
        raise AssertionError("expected validation error")


def test_app_config_accepts_ssh_only_recovery_tools():
    config = AppConfig.from_dict(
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
                    "ping": "ping",
                    "http": "curl",
                    "restart_interface": "ifdown_ifup",
                    "redial": "ifup",
                },
            },
            "wans": [],
        }
    )

    assert config.global_settings.tooling.restart_interface.value == "ifdown_ifup"
    assert config.global_settings.tooling.redial.value == "ifup"


def test_host_mode_normalizes_reboot_device_to_restart_interface():
    config = AppConfig.from_dict(
        {
            "global": {
                "system_connection": {
                    "mode": "host",
                },
            },
            "wans": [
                {
                    "id": "wan-main",
                    "enabled": True,
                    "display_name": "Main WAN",
                    "interface_name": "wan",
                    "check_interval_seconds": 10,
                    "failure_threshold": 3,
                    "cooldown_seconds": 60,
                    "checks": [
                        {
                            "type": "ping",
                            "enabled": True,
                            "targets": ["223.5.5.5"],
                            "timeout_seconds": 3,
                        }
                    ],
                    "recovery": {
                        "type": "reboot_device",
                        "delay_seconds": 3,
                    },
                }
            ],
        }
    )

    normalized = normalize_app_config_for_runtime(config)

    assert normalized.wans[0].recovery.type.value == "restart_interface"
