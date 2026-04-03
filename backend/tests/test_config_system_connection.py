from wan_monitor.config.models import AppConfig, ConfigValidationError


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
                    "http": "uclient-fetch",
                    "restart_interface": "ubus",
                    "redial": "ifupdown",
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
