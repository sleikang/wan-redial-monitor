from __future__ import annotations

from collections.abc import Iterable, Mapping
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from typing import Any

from wan_monitor.config.models import AppConfig, WanConfig


def serialize_config(config: AppConfig) -> dict[str, Any]:
    return config.to_dict()


def serialize_events(events: Iterable[Mapping[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    return {"items": [dict(event) for event in events]}


def serialize_interfaces(
    interfaces: Iterable[Mapping[str, Any]],
    configured_wans: Iterable[WanConfig],
    source: str = "none",
    errors: Iterable[str] | None = None,
    capabilities: Mapping[str, Any] | None = None,
    managed_wan_snapshot: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    configured_by_interface = {wan.interface_name: wan.id for wan in configured_wans}
    configured_name_by_id = {wan.id: wan.display_name for wan in configured_wans}
    items: list[dict[str, Any]] = []
    for interface in interfaces:
        payload = dict(interface)
        interface_name = payload.get("interface_name")
        payload["configured_wan_id"] = configured_by_interface.get(interface_name)
        payload["configured"] = interface_name in configured_by_interface
        items.append(payload)

    managed_snapshot = dict(managed_wan_snapshot or {})
    managed_items = parse_interface_dump_from_mapping(managed_snapshot.get("dump"))
    managed_item = managed_items[0] if managed_items else None
    managed_wan_id = configured_by_interface.get("wan")
    return {
        "items": items,
        "source": source,
        "errors": list(errors or []),
        "capabilities": dict(capabilities or {}),
        "managed_wan": {
            "detected": managed_item is not None,
            "source": managed_snapshot.get("source", "none"),
            "errors": list(managed_snapshot.get("errors", [])) if isinstance(managed_snapshot.get("errors"), list) else [],
            "interface_name": managed_item.get("interface_name") if managed_item else None,
            "device_name": managed_item.get("device_name") if managed_item else None,
            "current_ip": (managed_item.get("ipv4") or [None])[0] if managed_item else None,
            "configured_wan_id": managed_wan_id,
            "configured_display_name": configured_name_by_id.get(managed_wan_id) if managed_wan_id else None,
        },
    }


def serialize_runtime(app_name: str, version: str, config_path: str) -> dict[str, str]:
    return {
        "app_name": app_name,
        "version": version,
        "config_path": config_path,
    }


def serialize_status(
    config: AppConfig,
    running_tasks: Mapping[str, Any],
    present_interfaces: set[str] | None = None,
    interface_items: Iterable[Mapping[str, Any]] | None = None,
    managed_wan_snapshot: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    resolved_present_interfaces = set() if present_interfaces is None else present_interfaces
    running_wan_ids = set(running_tasks.keys())
    interface_by_name = {
        str(item.get("interface_name")): dict(item)
        for item in (interface_items or [])
        if isinstance(item.get("interface_name"), str)
    }
    managed_snapshot = dict(managed_wan_snapshot or {})
    managed_items = parse_interface_dump_from_mapping(managed_snapshot.get("dump"))
    managed_item = managed_items[0] if managed_items else None
    return {
        "running_wan_ids": sorted(running_wan_ids),
        "wans": [
            serialize_wan_status(
                wan,
                wan.id in running_wan_ids,
                resolved_present_interfaces,
                running_tasks.get(wan.id),
                interface_by_name.get(wan.interface_name),
                managed_item if wan.interface_name == "wan" else None,
            )
            for wan in config.wans
        ],
    }


def serialize_config_file_metadata(config_path: Path) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "path": str(config_path),
        "exists": config_path.exists(),
        "size_bytes": None,
        "modified_at": None,
        "sha256": None,
    }
    if not config_path.exists():
        return payload

    stat_result = config_path.stat()
    payload["size_bytes"] = stat_result.st_size
    payload["modified_at"] = datetime.fromtimestamp(
        stat_result.st_mtime,
        tz=timezone.utc,
    ).isoformat(timespec="milliseconds")
    payload["sha256"] = sha256(config_path.read_bytes()).hexdigest()
    return payload


def serialize_maintenance_actions(
    running_actions: set[str],
) -> dict[str, list[dict[str, Any]]]:
    action_ids = ["reload-runtime", "restart-monitoring", "create-backup"]
    return {
        "actions": [
            {
                "id": action_id,
                "supported": True,
                "running": action_id in running_actions,
            }
            for action_id in action_ids
        ]
    }


def serialize_wan_status(
    wan: WanConfig,
    running: bool,
    present_interfaces: set[str],
    running_task: Any = None,
    interface_item: Mapping[str, Any] | None = None,
    managed_wan_item: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    payload = wan.to_dict()
    payload["running"] = running
    runtime_item = dict(interface_item or {})
    if managed_wan_item is not None:
        runtime_item = dict(managed_wan_item)

    payload["interface_present"] = wan.interface_name in present_interfaces or bool(runtime_item)
    payload["consecutive_failures"] = getattr(running_task, "consecutive_failures", 0)
    payload["last_result"] = getattr(running_task, "last_result", None)
    payload["last_check_ok"] = getattr(running_task, "last_check_ok", None)
    if runtime_item.get("ipv4"):
        payload["current_ip"] = runtime_item["ipv4"][0]
    return payload


def parse_interface_dump_from_mapping(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, Mapping):
        return []

    interfaces = value.get("interface")
    if not isinstance(interfaces, list):
        return []

    items: list[dict[str, Any]] = []
    for interface in interfaces:
        if not isinstance(interface, Mapping):
            continue
        interface_name = interface.get("interface")
        if not isinstance(interface_name, str):
            continue
        ipv4 = [
            item["address"]
            for item in interface.get("ipv4-address", [])
            if isinstance(item, Mapping) and isinstance(item.get("address"), str)
        ]
        items.append(
            {
                "interface_name": interface_name,
                "device_name": interface.get("device") or interface.get("l3_device"),
                "ipv4": ipv4,
            }
        )
    return items


def find_wan(config: AppConfig, wan_id: str) -> WanConfig | None:
    for wan in config.wans:
        if wan.id == wan_id:
            return wan
    return None


def deep_merge_mapping(base: Mapping[str, Any], patch: Mapping[str, Any]) -> dict[str, Any]:
    merged: dict[str, Any] = dict(base)
    for key, value in patch.items():
        base_value = merged.get(key)
        if isinstance(base_value, dict) and isinstance(value, Mapping):
            merged[key] = deep_merge_mapping(base_value, value)
        else:
            merged[key] = value
    return merged
