from __future__ import annotations

from typing import Any


def parse_interface_dump(dump: Any) -> list[dict[str, Any]]:
    if not isinstance(dump, dict):
        return []

    interfaces = dump.get("interface")
    if not isinstance(interfaces, list):
        return []

    results: list[dict[str, Any]] = []
    for interface in interfaces:
        if not isinstance(interface, dict):
            continue

        interface_name = interface.get("interface")
        if not isinstance(interface_name, str) or not interface_name.strip():
            continue

        ipv4 = [
            item["address"]
            for item in interface.get("ipv4-address", [])
            if isinstance(item, dict) and isinstance(item.get("address"), str)
        ]
        results.append(
            {
                "interface_name": interface_name,
                "device_name": interface.get("device") or interface.get("l3_device"),
                "is_up": bool(interface.get("up")),
                "ipv4": ipv4,
            }
        )

    return sorted(results, key=lambda item: item["interface_name"])
