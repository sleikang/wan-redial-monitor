from __future__ import annotations

import asyncio
import json as json_module
import shutil
from collections.abc import Mapping
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sanic import Blueprint, Request, json
from sanic.response import ResponseStream

from wan_monitor.config.models import AppConfig, RecoveryType, WanConfig
from wan_monitor.config.reconcile import reconcile_config_with_interfaces
from wan_monitor.device.openwrt import (
    normalize_interface_discovery_snapshot,
    parse_interface_dump,
    read_managed_wan_snapshot,
)
from wan_monitor.recovery.actions import build_redial_commands, run_command_sequence

from .responses import error_response
from .schemas import (
    deep_merge_mapping,
    find_wan,
    serialize_config_file_metadata,
    serialize_config,
    serialize_events,
    serialize_paginated_events,
    serialize_interfaces,
    serialize_maintenance_actions,
    serialize_runtime,
    serialize_status,
)


def build_api_blueprint() -> Blueprint:
    blueprint = Blueprint("api", url_prefix="/api")

    @blueprint.get("/config")
    async def get_config(request: Request):
        config = _get_config(request)
        return json(serialize_config(config))

    @blueprint.put("/config")
    async def put_config(request: Request):
        try:
            config = _coerce_app_config(request.json, current_config=_get_config(request))
        except ValueError:
            return error_response(request, status=400, code="request.invalid_body")
        await _save_config(request, config)
        return json(serialize_config(config))

    @blueprint.get("/events")
    async def get_events(request: Request):
        event_bus = request.app.ctx.event_bus
        raw_limit = request.args.get("limit")
        raw_cursor = request.args.get("cursor")
        search = request.args.get("search", "")
        outcome = request.args.get("outcome", "all")
        event_type = request.args.get("type", "all")
        sort = request.args.get("sort", "desc")
        try:
            limit = int(raw_limit) if raw_limit is not None else 50
            cursor = int(raw_cursor) if raw_cursor is not None else 0
        except (TypeError, ValueError):
            return error_response(request, status=400, code="request.invalid_query")
        if limit <= 0 or cursor < 0:
            return error_response(request, status=400, code="request.invalid_query")
        if outcome not in {"all", "ok", "error"} or sort not in {"asc", "desc"}:
            return error_response(request, status=400, code="request.invalid_query")
        return json(
            serialize_paginated_events(
                event_bus.snapshot(),
                cursor=cursor,
                limit=limit,
                search=search,
                outcome=outcome,
                event_type=event_type,
                sort=sort,
            )
        )

    @blueprint.get("/stream")
    async def stream_events(request: Request):
        event_bus = request.app.ctx.event_bus
        subscriber = event_bus.subscribe()
        idle_timeout = getattr(request.app.ctx, "stream_idle_timeout_seconds", None)
        keepalive_limit = getattr(request.app.ctx, "stream_keepalive_limit", None)

        async def streaming(response):
            keepalive_count = 0
            try:
                while True:
                    if idle_timeout is None:
                        event = await subscriber.get()
                    else:
                        try:
                            event = await asyncio.wait_for(subscriber.get(), timeout=idle_timeout)
                        except asyncio.TimeoutError:
                            await response.write(": keepalive\n\n")
                            keepalive_count += 1
                            if isinstance(keepalive_limit, int) and keepalive_count >= keepalive_limit:
                                break
                            continue
                    await response.write(f"data: {json_module.dumps(event)}\n\n")
            finally:
                event_bus.unsubscribe(subscriber)

        return ResponseStream(streaming, content_type="text/event-stream")

    @blueprint.get("/status")
    async def get_status(request: Request):
        config = _get_config(request)
        supervisor = request.app.ctx.monitor_supervisor
        running_wan_ids = set(getattr(supervisor, "tasks", {}).keys())
        snapshot = _get_interface_snapshot(request)
        interfaces = parse_interface_dump(snapshot["dump"])
        present_interfaces = {
            item["interface_name"]
            for item in interfaces
            if isinstance(item.get("interface_name"), str)
        }
        managed_wan_snapshot = getattr(request.app.ctx, "managed_wan_snapshot", None)
        managed_items = parse_interface_dump(managed_wan_snapshot["dump"]) if isinstance(managed_wan_snapshot, Mapping) else []
        if managed_items:
            present_interfaces.add("wan")
        return json(
            serialize_status(
                config,
                getattr(supervisor, "tasks", {}),
                present_interfaces,
                interfaces,
                managed_wan_snapshot,
                request.app.ctx.event_bus.snapshot(),
            )
        )

    @blueprint.get("/system/interfaces")
    async def get_system_interfaces(request: Request):
        config = _get_config(request)
        snapshot = _get_interface_snapshot(request)
        return json(
            serialize_interfaces(
                parse_interface_dump(snapshot["dump"]),
                config.wans,
                source=snapshot["source"],
                errors=snapshot["errors"],
                capabilities=getattr(request.app.ctx, "command_capabilities", {}),
                managed_wan_snapshot=getattr(request.app.ctx, "managed_wan_snapshot", None),
                connection_mode=config.global_settings.system_connection.mode.value,
                tooling=config.global_settings.tooling.to_dict(),
            )
        )

    @blueprint.get("/system/runtime")
    async def get_system_runtime(request: Request):
        return json(
            serialize_runtime(
                request.app.ctx.app_name,
                request.app.ctx.version,
                str(request.app.ctx.config_path),
            )
        )

    @blueprint.get("/system/config-file")
    async def get_system_config_file(request: Request):
        return json(serialize_config_file_metadata(Path(request.app.ctx.config_path)))

    @blueprint.get("/system/maintenance")
    async def get_system_maintenance(request: Request):
        running_actions = getattr(request.app.ctx, "system_maintenance_running", set())
        return json(serialize_maintenance_actions(set(running_actions)))

    @blueprint.post("/system/maintenance/<action_id:str>")
    async def run_system_maintenance(request: Request, action_id: str):
        running_actions = getattr(request.app.ctx, "system_maintenance_running", set())
        supported_actions = {"reload-runtime", "restart-monitoring", "create-backup"}
        if action_id not in supported_actions:
            return error_response(request, status=404, code="request.not_found")

        running_actions.add(action_id)
        try:
            if action_id == "reload-runtime":
                payload = await _reload_runtime(request)
            elif action_id == "restart-monitoring":
                payload = await _restart_monitoring(request)
            else:
                payload = await _create_backup(request)
        finally:
            running_actions.discard(action_id)

        return json(payload)

    @blueprint.patch("/config/wans/<wan_id:str>")
    async def patch_wan_config(request: Request, wan_id: str):
        config = _get_config(request)
        wan = find_wan(config, wan_id)
        if wan is None:
            return error_response(request, status=404, code="wan.not_found")

        try:
            patch = _coerce_mapping(request.json)
        except ValueError:
            return error_response(request, status=400, code="request.invalid_body")
        if "id" in patch and patch["id"] != wan_id:
            return error_response(request, status=400, code="wan.id_immutable")
        if "interface_name" in patch:
            target_interface = patch["interface_name"]
            conflict = next(
                (
                    item for item in config.wans
                    if item.id != wan_id and item.interface_name == target_interface
                ),
                None,
            )
            if conflict is not None:
                return error_response(request, status=400, code="wan.interface_conflict")
        merged_wan = deep_merge_mapping(wan.to_dict(), patch)
        try:
            updated_wan = _coerce_wan_config(merged_wan)
        except ValueError:
            return error_response(request, status=400, code="wan.invalid_config")

        updated_wans = [updated_wan if item.id == wan_id else item for item in config.wans]
        updated_config = AppConfig.from_dict(
            {**config.to_dict(), "wans": [updated_item.to_dict() for updated_item in updated_wans]}
        )
        await _save_config(request, updated_config)
        return json(serialize_config(updated_config))

    @blueprint.post("/wans/<wan_id:str>/actions/run-recovery")
    async def run_manual_recovery(request: Request, wan_id: str):
        config = _get_config(request)
        wan = find_wan(config, wan_id)
        if wan is None:
            return error_response(request, status=404, code="wan.not_found")

        try:
            commands = _build_recovery_commands(wan)
        except ValueError:
            return error_response(request, status=400, code="wan.recovery_invalid")
        event_bus = request.app.ctx.event_bus
        await event_bus.publish(
            {
                "type": "recovery_started",
                "wan_id": wan.id,
                "wan_display_name": wan.display_name,
                "recovery_type": wan.recovery.type.value,
                "commands": commands,
            }
        )
        runner = getattr(request.app.ctx, "recovery_runner", run_command_sequence)
        ok, results = await runner(commands)
        await event_bus.publish(
            {
                "type": "recovery_finished",
                "wan_id": wan.id,
                "wan_display_name": wan.display_name,
                "ok": ok,
                "recovery_type": wan.recovery.type.value,
                "commands": commands,
                "results": results,
            }
        )
        return json(
            {
                "commands": commands,
                "ok": ok,
                "results": results,
                "wan_id": wan.id,
            }
        )

    return blueprint


def _get_config(request: Request) -> AppConfig:
    config = getattr(request.app.ctx, "config", None)
    if isinstance(config, AppConfig):
        return config

    config_store = request.app.ctx.config_store
    config_path = request.app.ctx.config_path
    config = config_store.load(config_path)
    request.app.ctx.config = config
    return config


def _coerce_mapping(raw: Any) -> Mapping[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("request body must be a JSON object")
    return raw


def _coerce_app_config(raw: Any, current_config: AppConfig | None = None) -> AppConfig:
    try:
        mapping = _coerce_mapping(raw)
        if "global" not in mapping and "wans" not in mapping and current_config is not None:
            return AppConfig.from_dict(
                {
                    "global": deep_merge_mapping(current_config.global_settings.to_dict(), mapping),
                    "wans": [wan.to_dict() for wan in current_config.wans],
                }
            )
        return AppConfig.from_dict(mapping)
    except ValueError as exc:
        raise ValueError(str(exc)) from exc


def _coerce_wan_config(raw: Mapping[str, Any]) -> WanConfig:
    try:
        return WanConfig.from_dict(raw)
    except ValueError as exc:
        raise ValueError(str(exc)) from exc


async def _save_config(request: Request, config: AppConfig) -> None:
    config_store = request.app.ctx.config_store
    config_path = request.app.ctx.config_path
    config_store.save(config, config_path)
    request.app.ctx.config = config

    event_bus = request.app.ctx.event_bus
    event_bus.resize_buffer(config.global_settings.event_buffer_size)

    supervisor = request.app.ctx.monitor_supervisor
    await supervisor.apply_config(config.wans)
    await event_bus.publish({"type": "config_saved", "wan_count": len(config.wans)})


async def _reload_runtime(request: Request) -> dict[str, Any]:
    config_store = request.app.ctx.config_store
    config_path = request.app.ctx.config_path
    loaded_config = config_store.load(config_path)
    dump = _get_interface_snapshot(request)["dump"]
    managed_wan_interfaces = [
        item for item in parse_interface_dump(dump)
        if item.get("interface_name") == "wan"
    ]
    if not managed_wan_interfaces:
        managed_wan_snapshot = read_managed_wan_snapshot()
        request.app.ctx.managed_wan_snapshot = managed_wan_snapshot
        managed_wan_interfaces = parse_interface_dump(managed_wan_snapshot["dump"])
    reconciled_config, config_changed = reconcile_config_with_interfaces(
        loaded_config,
        managed_wan_interfaces,
    )
    if config_changed:
        config_store.save(reconciled_config, config_path)
    await _save_config(request, reconciled_config)
    return {
        "action": "reload-runtime",
        "ok": True,
        "wan_count": len(reconciled_config.wans),
    }


def _get_interface_snapshot(request: Request) -> dict[str, Any]:
    provider = getattr(request.app.ctx, "interface_dump_provider", None)
    if callable(provider):
        snapshot = normalize_interface_discovery_snapshot(provider())
    else:
        snapshot = normalize_interface_discovery_snapshot(getattr(request.app.ctx, "interface_dump", None))
    request.app.ctx.interface_discovery_snapshot = snapshot
    return snapshot


async def _restart_monitoring(request: Request) -> dict[str, Any]:
    config = _get_config(request)
    supervisor = request.app.ctx.monitor_supervisor
    await supervisor.apply_config(config.wans)
    event_bus = request.app.ctx.event_bus
    await event_bus.publish({"type": "monitoring_restarted", "wan_count": len(config.wans)})
    return {
        "action": "restart-monitoring",
        "ok": True,
        "wan_count": len(config.wans),
    }


async def _create_backup(request: Request) -> dict[str, Any]:
    config_path = Path(request.app.ctx.config_path)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    backup_path = config_path.with_name(f"{config_path.stem}.{timestamp}.bak{config_path.suffix}")
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(config_path, backup_path)
    event_bus = request.app.ctx.event_bus
    await event_bus.publish(
        {
            "type": "config_backup_created",
            "backup_path": str(backup_path),
        }
    )
    return {
        "action": "create-backup",
        "ok": True,
        "backup_path": str(backup_path),
    }


def _build_recovery_commands(wan: WanConfig) -> list[list[str]]:
    if wan.recovery.type in {RecoveryType.REDIAL, RecoveryType.RESTART_INTERFACE}:
        return build_redial_commands(wan.interface_name, wan.recovery.delay_seconds)
    if wan.recovery.type is RecoveryType.CUSTOM_COMMAND:
        if not wan.recovery.command:
            raise ValueError("recovery.command must be set for custom_command recovery")
        return [["sh", "-c", wan.recovery.command]]
    if wan.recovery.type is RecoveryType.REBOOT_DEVICE:
        return [["reboot"]]
    raise ValueError(f"unsupported recovery type: {wan.recovery.type}")
