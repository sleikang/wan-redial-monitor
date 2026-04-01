from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any


_WAN_INTERFACE_NAME_PATTERN = re.compile(r"wan(?:[a-z0-9]{0,2})?")


def _is_wan_like_interface_name(interface_name: str) -> bool:
    return bool(_WAN_INTERFACE_NAME_PATTERN.fullmatch(interface_name))


def parse_interface_dump(
    dump: Any,
    interface_matcher: Callable[[str], bool] | None = None,
) -> list[dict[str, Any]]:
    if not isinstance(dump, dict):
        return []

    interfaces = dump.get("interface")
    if not isinstance(interfaces, list):
        return []

    matcher = _is_wan_like_interface_name if interface_matcher is None else interface_matcher
    results: list[dict[str, Any]] = []
    for interface in interfaces:
        if not isinstance(interface, dict):
            continue

        interface_name = interface.get("interface")
        if not isinstance(interface_name, str) or not matcher(interface_name):
            continue

        results.append({**interface, "interface_name": interface_name})

    return results
