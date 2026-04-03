from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
import subprocess
from collections.abc import Callable
from typing import Any

LOGICAL_WAN_PATTERN = re.compile(r"^wan\d*$")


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
                "device_name": interface.get("device"),
                "runtime_interface_name": interface.get("l3_device") or interface.get("device"),
                "is_up": bool(interface.get("up")),
                "ipv4": ipv4,
            }
        )

    return sorted(results, key=lambda item: item["interface_name"])


def is_logical_wan_interface_name(interface_name: Any) -> bool:
    return isinstance(interface_name, str) and bool(LOGICAL_WAN_PATTERN.fullmatch(interface_name))


def empty_interface_discovery_snapshot() -> dict[str, Any]:
    return {
        "dump": {"interface": []},
        "source": "none",
        "errors": [],
    }


def normalize_interface_discovery_snapshot(value: Any) -> dict[str, Any]:
    if isinstance(value, dict) and "dump" in value:
        dump = value.get("dump")
        source = value.get("source")
        errors = value.get("errors")
        return {
            "dump": dump if isinstance(dump, dict) else {"interface": []},
            "source": source if isinstance(source, str) and source.strip() else "none",
            "errors": [str(item) for item in errors] if isinstance(errors, list) else [],
        }

    if isinstance(value, dict):
        return {
            "dump": value,
            "source": "custom",
            "errors": [],
        }

    return empty_interface_discovery_snapshot()


def read_interface_dump(
    command_runner: Callable[[list[str]], str] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    return read_interface_discovery_snapshot(command_runner=command_runner)["dump"]


def read_managed_wan_dump(
    command_runner: Callable[[list[str]], str] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    return read_managed_wan_snapshot(command_runner=command_runner)["dump"]


def read_managed_wan_snapshot(
    command_runner: Callable[[list[str]], str] | None = None,
    preferred_tool: str | None = None,
) -> dict[str, Any]:
    runner = command_runner or _run_command
    errors: list[str] = []

    # Logical WAN discovery should always prefer OpenWrt's logical interface APIs.
    # The generic `ip` fallback is only for environments where `ubus` is unavailable.
    discovery_order = _ordered_discovery_tools("ubus")
    for tool_name in discovery_order:
        if tool_name == "ubus":
            logical_names: list[str] = []
            try:
                logical_names = _discover_logical_wan_names_from_ubus(
                    runner(["ubus", "list", "network.interface.*"])
                )
            except Exception as exc:
                errors.append(f"ubus wan list unavailable: {exc}")

            try:
                interfaces: list[dict[str, Any]] = []
                for interface_name in logical_names:
                    payload = json.loads(runner(["ubus", "call", f"network.interface.{interface_name}", "status"]))
                    normalized = _normalize_single_interface_status(payload, interface_name=interface_name)
                    if normalized is not None:
                        interfaces.append(normalized)
                if interfaces:
                    return {"dump": {"interface": interfaces}, "source": "ubus-wan", "errors": errors}
                payload = json.loads(runner(["ubus", "call", "network.interface.wan", "status"]))
                normalized = _normalize_single_interface_status(payload, interface_name="wan")
                if normalized is not None:
                    return {"dump": {"interface": [normalized]}, "source": "ubus-wan", "errors": errors}
            except (RuntimeError, json.JSONDecodeError, AssertionError) as exc:
                errors.append(f"ubus wan unavailable: {exc}")
        elif tool_name == "ip":
            try:
                routes = json.loads(runner(["ip", "-json", "route", "show", "default"]))
                addresses = json.loads(runner(["ip", "-json", "addr", "show"]))
                normalized = _normalize_default_route_wan(routes, addresses)
                if normalized is not None:
                    return {
                        "dump": {"interface": [normalized]},
                        "source": "ip-default-route",
                        "errors": errors,
                    }
            except (RuntimeError, json.JSONDecodeError) as exc:
                errors.append(f"ip default route unavailable: {exc}")

    return {"dump": {"interface": []}, "source": "none", "errors": errors}


def read_interface_discovery_snapshot(
    command_runner: Callable[[list[str]], str] | None = None,
    sysfs_root: Path | None = None,
    preferred_tool: str | None = None,
) -> dict[str, Any]:
    runner = command_runner or _run_command
    root = sysfs_root or Path("/sys/class/net")
    errors: list[str] = []

    discovery_order = _ordered_discovery_tools(preferred_tool)
    for tool_name in discovery_order:
        if tool_name == "ubus":
            try:
                ubus_dump = json.loads(runner(["ubus", "call", "network.interface", "dump"]))
                if isinstance(ubus_dump, dict):
                    return {
                        "dump": ubus_dump,
                        "source": "ubus",
                        "errors": errors,
                    }
                errors.append("ubus returned a non-object payload")
            except (RuntimeError, json.JSONDecodeError) as exc:
                errors.append(f"ubus unavailable: {exc}")
        elif tool_name == "ip":
            try:
                links = json.loads(runner(["ip", "-json", "link", "show"]))
                addresses = json.loads(runner(["ip", "-json", "addr", "show"]))
                if isinstance(links, list) and isinstance(addresses, list):
                    return {
                        "dump": _build_dump_from_ip_json(links, addresses),
                        "source": "ip-json",
                        "errors": errors,
                    }
                errors.append("ip-json returned a non-list payload")
            except (RuntimeError, json.JSONDecodeError) as exc:
                errors.append(f"ip-json unavailable: {exc}")

    sysfs_dump = _build_dump_from_sysfs(root)
    if sysfs_dump["interface"]:
        return {
            "dump": sysfs_dump,
            "source": "sysfs",
            "errors": errors,
        }

    errors.append("sysfs unavailable: no interfaces found")
    return {
        "dump": {"interface": []},
        "source": "none",
        "errors": errors,
    }


def _ordered_discovery_tools(preferred_tool: str | None) -> list[str]:
    tools = ["ubus", "ip"]
    if preferred_tool in tools:
        tools.remove(preferred_tool)
        tools.insert(0, preferred_tool)
    return tools


def _discover_logical_wan_names_from_ubus(output: str) -> list[str]:
    names: list[str] = []
    for raw_line in output.splitlines():
        line = raw_line.strip()
        if not line.startswith("network.interface."):
            continue
        interface_name = line.removeprefix("network.interface.")
        if not is_logical_wan_interface_name(interface_name):
            continue
        names.append(interface_name)
    return sorted(set(names))


def _run_command(command: list[str]) -> str:
    try:
        completed = subprocess.run(
            command,
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
    except FileNotFoundError as exc:
        raise RuntimeError(f"{command[0]} not found") from exc
    except subprocess.CalledProcessError as exc:
        details = (exc.stderr or exc.stdout or "").strip()
        if details:
            raise RuntimeError(details) from exc
        raise RuntimeError(f"{command[0]} exited with status {exc.returncode}") from exc
    return completed.stdout


def detect_command_capabilities() -> dict[str, bool]:
    return {
        "ubus": shutil.which("ubus") is not None,
        "ip": shutil.which("ip") is not None,
        "ping": shutil.which("ping") is not None or shutil.which("busybox") is not None,
        "curl": shutil.which("curl") is not None,
    }


def merge_interface_discovery_snapshots(
    primary_snapshot: dict[str, Any],
    managed_wan_snapshot: dict[str, Any] | None = None,
) -> dict[str, Any]:
    primary_items = parse_interface_dump(primary_snapshot.get("dump"))
    managed_items = parse_interface_dump((managed_wan_snapshot or {}).get("dump"))
    if not managed_items:
        return primary_snapshot

    hidden_device_names = {
        str(item.get("device_name"))
        for item in managed_items
        if item.get("device_name")
    }

    merged_items: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    for item in sorted(managed_items, key=lambda value: value["interface_name"]):
        seen_names.add(item["interface_name"])
        merged_items.append(
            {
                "interface": item["interface_name"],
                "device": item.get("device_name") or item["interface_name"],
                "l3_device": item.get("runtime_interface_name") or item.get("device_name") or item["interface_name"],
                "up": item.get("is_up", False),
                "ipv4-address": [{"address": address} for address in item.get("ipv4", [])],
            }
        )

    for item in primary_items:
        interface_name = item["interface_name"]
        if interface_name in seen_names:
            continue
        if interface_name in hidden_device_names:
            continue
        merged_items.append(
            {
                "interface": interface_name,
                "device": item.get("device_name") or interface_name,
                "l3_device": item.get("runtime_interface_name") or item.get("device_name") or interface_name,
                "up": item.get("is_up", False),
                "ipv4-address": [{"address": address} for address in item.get("ipv4", [])],
            }
        )

    return {
        "dump": {"interface": merged_items},
        "source": primary_snapshot.get("source", "none"),
        "errors": [
            *(primary_snapshot.get("errors", []) if isinstance(primary_snapshot.get("errors"), list) else []),
            *((managed_wan_snapshot or {}).get("errors", []) if isinstance((managed_wan_snapshot or {}).get("errors"), list) else []),
        ],
    }


def _build_dump_from_ip_json(
    links: list[dict[str, Any]],
    addresses: list[dict[str, Any]],
) -> dict[str, list[dict[str, Any]]]:
    ipv4_by_name: dict[str, list[str]] = {}
    for entry in addresses:
        if not isinstance(entry, dict):
            continue

        interface_name = entry.get("ifname")
        if not isinstance(interface_name, str) or not interface_name.strip():
            continue

        ipv4 = [
            address_info["local"]
            for address_info in entry.get("addr_info", [])
            if isinstance(address_info, dict)
            and address_info.get("family") == "inet"
            and isinstance(address_info.get("local"), str)
        ]
        ipv4_by_name[interface_name] = ipv4

    interface_items: list[dict[str, Any]] = []
    for entry in links:
        if not isinstance(entry, dict):
            continue

        interface_name = entry.get("ifname")
        if not isinstance(interface_name, str) or not interface_name.strip():
            continue

        interface_items.append(
            {
                "interface": interface_name,
                "device": interface_name,
                "up": entry.get("operstate") == "UP",
                "ipv4-address": [
                    {"address": address}
                    for address in ipv4_by_name.get(interface_name, [])
                ],
            }
        )

    return {"interface": sorted(interface_items, key=lambda item: item["interface"])}


def _build_dump_from_sysfs(sysfs_root: Path) -> dict[str, list[dict[str, Any]]]:
    if not sysfs_root.exists() or not sysfs_root.is_dir():
        return {"interface": []}

    interface_items: list[dict[str, Any]] = []
    for entry in sorted(sysfs_root.iterdir(), key=lambda item: item.name):
        if not entry.is_dir():
            continue

        interface_name = entry.name.strip()
        if not interface_name or interface_name == "lo":
            continue

        operstate_path = entry / "operstate"
        is_up = operstate_path.exists() and operstate_path.read_text(encoding="utf-8").strip() == "up"
        interface_items.append(
            {
                "interface": interface_name,
                "device": interface_name,
                "up": is_up,
                "ipv4-address": [],
            }
        )

    return {"interface": interface_items}


def _normalize_single_interface_status(
    payload: Any,
    interface_name: str,
) -> dict[str, Any] | None:
    if not isinstance(payload, dict):
        return None

    ipv4 = [
        {"address": item["address"]}
        for item in payload.get("ipv4-address", [])
        if isinstance(item, dict) and isinstance(item.get("address"), str)
    ]

    return {
        "interface": interface_name,
        "device": payload.get("device") or interface_name,
        "l3_device": payload.get("l3_device") or payload.get("device") or interface_name,
        "up": bool(payload.get("up")),
        "ipv4-address": ipv4,
    }


def _normalize_default_route_wan(
    routes: Any,
    addresses: Any,
) -> dict[str, Any] | None:
    if not isinstance(routes, list) or not isinstance(addresses, list):
        return None

    device_name: str | None = None
    for route in routes:
        if not isinstance(route, dict):
            continue
        candidate = route.get("dev")
        if isinstance(candidate, str) and candidate.strip():
            device_name = candidate
            break

    if not device_name:
        return None

    ipv4: list[dict[str, str]] = []
    is_up = False
    for address_info in addresses:
        if not isinstance(address_info, dict) or address_info.get("ifname") != device_name:
            continue

        is_up = bool(address_info.get("operstate") == "UP")
        ipv4 = [
            {"address": item["local"]}
            for item in address_info.get("addr_info", [])
            if isinstance(item, dict)
            and item.get("family") == "inet"
            and isinstance(item.get("local"), str)
        ]
        break

    return {
        "interface": "wan",
        "device": device_name,
        "up": is_up,
        "ipv4-address": ipv4,
    }
