from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

from wan_monitor.config.models import AppConfig, WanConfig, build_default_wan_config
from wan_monitor.device.openwrt import is_logical_wan_interface_name


def reconcile_config_with_interfaces(
    config: AppConfig,
    interfaces: Iterable[Mapping[str, Any]],
) -> tuple[AppConfig, bool]:
    configured_interfaces = {wan.interface_name for wan in config.wans}
    additions: list[WanConfig] = []

    for interface in interfaces:
        interface_name = interface.get("interface_name")
        if not isinstance(interface_name, str):
            continue
        if not is_logical_wan_interface_name(interface_name):
            continue
        if interface_name in configured_interfaces:
            continue
        additions.append(build_default_wan_config(interface_name))
        configured_interfaces.add(interface_name)

    if not additions:
        return config, False

    return AppConfig(
        global_settings=config.global_settings,
        wans=[*config.wans, *additions],
    ), True
