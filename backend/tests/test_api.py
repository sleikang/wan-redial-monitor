from sanic import Sanic
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import create_app
from wan_monitor.device.openwrt import parse_interface_dump


def test_health_endpoint_returns_ok():
    app: Sanic = create_app()
    request, response = SanicTestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json == {"status": "ok"}


def test_create_app_can_be_called_multiple_times():
    first_app: Sanic = create_app()
    second_app: Sanic = create_app()

    assert first_app.name != second_app.name
    assert first_app.name.startswith("wan-redial-monitor-")
    assert second_app.name.startswith("wan-redial-monitor-")


def test_extracts_wan_like_interfaces_from_ubus_dump():
    dump = {
        "interface": [
            {"interface": "wan", "up": True, "l3_device": "eth0.2"},
            {"interface": "wanb", "up": False, "l3_device": "eth1.2"},
            {"interface": "wan6", "up": True, "l3_device": "pppoe-wan"},
            {"interface": "wanbackup", "up": True, "l3_device": "eth9"},
            {"interface": "lan", "up": True, "l3_device": "br-lan"},
            "not-an-interface",
        ]
    }

    results = parse_interface_dump(dump)

    assert [item["interface_name"] for item in results] == ["wan", "wanb", "wan6"]


def test_parse_interface_dump_ignores_malformed_input():
    assert parse_interface_dump(None) == []
    assert parse_interface_dump({"interface": "wan"}) == []
    assert parse_interface_dump({"interface": [None, {}, {"interface": "lan"}]}) == []


def test_parse_interface_dump_accepts_custom_matcher():
    dump = {
        "interface": [
            {"interface": "wan", "up": True, "l3_device": "eth0.2"},
            {"interface": "wan_backup", "up": False, "l3_device": "eth1.2"},
            {"interface": "wan6", "up": True, "l3_device": "pppoe-wan"},
            {"interface": "lan", "up": True, "l3_device": "br-lan"},
        ]
    }

    results = parse_interface_dump(
        dump,
        interface_matcher=lambda interface_name: interface_name in {"wan_backup"},
    )

    assert [item["interface_name"] for item in results] == ["wan_backup"]
