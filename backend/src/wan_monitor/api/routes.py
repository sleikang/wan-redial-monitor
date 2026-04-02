from __future__ import annotations

import asyncio
import json as json_module
from collections.abc import Mapping
from typing import Any

from sanic import Blueprint, Request, json
from sanic.response import ResponseStream

from wan_monitor.config.models import AppConfig, RecoveryType, WanConfig
from wan_monitor.device.openwrt import parse_interface_dump
from wan_monitor.recovery.actions import build_redial_commands, run_command_sequence

from .responses import error_response
from .schemas import (
    deep_merge_mapping,
    find_wan,
    serialize_config,
    serialize_events,
    serialize_interfaces,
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
            config = _coerce_app_config(request.json)
        except ValueError:
            return error_response(request, status=400, code="request.invalid_body")
        await _save_config(request, config)
        return json(serialize_config(config))

    @blueprint.get("/events")
    async def get_events(request: Request):
        event_bus = request.app.ctx.event_bus
        return json(serialize_events(event_bus.snapshot()))

    @blueprint.get("/stream")
    async def stream_events(request: Request):
        event_bus = request.app.ctx.event_bus
        subscriber = event_bus.subscribe()
        idle_timeout = getattr(request.app.ctx, "stream_idle_timeout_seconds", None)

        async def streaming(response):
            try:
                for event in event_bus.snapshot():
                    await response.write(f"data: {json_module.dumps(event)}\n\n")
                while True:
                    if idle_timeout is None:
                        event = await subscriber.get()
                    else:
                        try:
                            event = await asyncio.wait_for(subscriber.get(), timeout=idle_timeout)
                        except asyncio.TimeoutError:
                            break
                    await response.write(f"data: {json_module.dumps(event)}\n\n")
            finally:
                event_bus.unsubscribe(subscriber)

        return ResponseStream(streaming, content_type="text/event-stream")

    @blueprint.get("/status")
    async def get_status(request: Request):
        config = _get_config(request)
        supervisor = request.app.ctx.monitor_supervisor
        running_wan_ids = set(getattr(supervisor, "tasks", {}).keys())
        provider = getattr(request.app.ctx, "interface_dump_provider", None)
        dump = provider() if callable(provider) else getattr(request.app.ctx, "interface_dump", None)
        present_interfaces = {
            item["interface_name"]
            for item in parse_interface_dump(dump)
            if isinstance(item.get("interface_name"), str)
        }
        return json(serialize_status(config, running_wan_ids, present_interfaces))

    @blueprint.get("/system/interfaces")
    async def get_system_interfaces(request: Request):
        config = _get_config(request)
        provider = getattr(request.app.ctx, "interface_dump_provider", None)
        dump = provider() if callable(provider) else getattr(request.app.ctx, "interface_dump", None)
        return json(serialize_interfaces(parse_interface_dump(dump), config.wans))

    @blueprint.get("/system/runtime")
    async def get_system_runtime(request: Request):
        return json(
            serialize_runtime(
                request.app.ctx.app_name,
                request.app.ctx.version,
                str(request.app.ctx.config_path),
            )
        )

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
                "ok": ok,
                "recovery_type": wan.recovery.type.value,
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


def _coerce_app_config(raw: Any) -> AppConfig:
    try:
        return AppConfig.from_dict(_coerce_mapping(raw))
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
    event_bus.buffer_size = config.global_settings.event_buffer_size
    event_bus.events = event_bus.events[-event_bus.buffer_size :]
    event_bus.queue = asyncio.Queue(maxsize=event_bus.buffer_size)

    supervisor = request.app.ctx.monitor_supervisor
    await supervisor.apply_config(config.wans)
    await event_bus.publish({"type": "config_saved", "wan_count": len(config.wans)})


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
