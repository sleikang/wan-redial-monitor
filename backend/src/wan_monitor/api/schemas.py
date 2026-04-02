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
) -> dict[str, Any]:
    configured_by_interface = {wan.interface_name: wan.id for wan in configured_wans}
    items: list[dict[str, Any]] = []
    for interface in interfaces:
        payload = dict(interface)
        interface_name = payload.get("interface_name")
        payload["configured_wan_id"] = configured_by_interface.get(interface_name)
        payload["configured"] = interface_name in configured_by_interface
        items.append(payload)
    return {
        "items": items,
        "source": source,
        "errors": list(errors or []),
    }


def serialize_runtime(app_name: str, version: str, config_path: str) -> dict[str, str]:
    return {
        "app_name": app_name,
        "version": version,
        "config_path": config_path,
    }


def serialize_status(
    config: AppConfig,
    running_wan_ids: set[str],
    present_interfaces: set[str] | None = None,
) -> dict[str, Any]:
    resolved_present_interfaces = set() if present_interfaces is None else present_interfaces
    return {
        "running_wan_ids": sorted(running_wan_ids),
        "wans": [
            serialize_wan_status(wan, wan.id in running_wan_ids, resolved_present_interfaces)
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
    ).isoformat()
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


def serialize_wan_status(wan: WanConfig, running: bool, present_interfaces: set[str]) -> dict[str, Any]:
    payload = wan.to_dict()
    payload["running"] = running
    payload["interface_present"] = wan.interface_name in present_interfaces
    return payload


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
