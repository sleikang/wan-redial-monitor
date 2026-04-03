import os
import subprocess
from collections.abc import Callable
from importlib.resources import files
from pathlib import Path
from typing import Any

import yaml
from sanic import Sanic, json
from sanic.response import file

from wan_monitor.api.routes import build_api_blueprint
from wan_monitor.config.models import AppConfig, default_app_config_payload
from wan_monitor.config.reconcile import reconcile_config_with_interfaces
from wan_monitor.config.store import ConfigStore
from wan_monitor.device.openwrt import (
    detect_command_capabilities,
    normalize_interface_discovery_snapshot,
    parse_interface_dump,
    read_interface_discovery_snapshot,
    read_managed_wan_snapshot,
)
from wan_monitor.events.bus import EventBus
from wan_monitor.events.store import EventStore
from wan_monitor.monitor.runtime import build_monitor_task_factory
from wan_monitor.monitor.supervisor import MonitorSupervisor
from wan_monitor.recovery.actions import run_command_sequence
from wan_monitor.system.host_executor import HostExecutor
from wan_monitor.system.ssh_executor import SshExecutor
from wan_monitor.version import APP_VERSION

APP_NAME = "wan-redial-monitor"
DEFAULT_RUNTIME_CONFIG_PATH = Path("/app/data/config.yaml")
DEFAULT_EVENTS_DB_PATH = Path("/app/data/events.db")
DEFAULT_STATIC_DIR = Path("/app/backend/dist")
DEFAULT_LISTEN_HOST = "0.0.0.0"
DEFAULT_LISTEN_PORT = 8080


def example_config_text() -> str:
    return files("wan_monitor.config").joinpath("config.example.yaml").read_text(encoding="utf-8")


def default_bootstrap_config_text() -> str:
    return yaml.safe_dump(AppConfig.from_dict(default_app_config_payload()).to_dict(), sort_keys=False)


def _default_config_path() -> Path:
    configured_path = os.getenv("WAN_MONITOR_CONFIG")
    if configured_path and configured_path.strip():
        return Path(configured_path.strip())
    return DEFAULT_RUNTIME_CONFIG_PATH


def default_listen_port() -> int:
    configured_port = os.getenv("WAN_MONITOR_PORT")
    if configured_port and configured_port.strip():
        try:
            parsed_port = int(configured_port.strip())
        except ValueError:
            return DEFAULT_LISTEN_PORT
        if 1 <= parsed_port <= 65535:
            return parsed_port
    return DEFAULT_LISTEN_PORT


def _default_static_dir() -> Path | None:
    return DEFAULT_STATIC_DIR if DEFAULT_STATIC_DIR.is_dir() else None


def _default_events_db_path(config_path: Path) -> Path:
    configured_path = os.getenv("WAN_MONITOR_EVENTS_DB")
    if configured_path and configured_path.strip():
        return Path(configured_path.strip())

    if config_path.parent.exists() or config_path.parent == DEFAULT_RUNTIME_CONFIG_PATH.parent:
        return config_path.parent / DEFAULT_EVENTS_DB_PATH.name

    return DEFAULT_EVENTS_DB_PATH


def _bootstrap_config_path(config_path: Path) -> None:
    if config_path.exists():
        if config_path.read_text(encoding="utf-8").strip() == example_config_text().strip():
            config_path.write_text(default_bootstrap_config_text(), encoding="utf-8")
        return

    config_path.parent.mkdir(parents=True, exist_ok=True)
    config_path.write_text(default_bootstrap_config_text(), encoding="utf-8")


def _run_sync_command(command: list[str]) -> str:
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


def _build_system_executor(config: AppConfig):
    settings = config.global_settings
    if settings.system_connection.mode.value == "ssh" and settings.system_connection.ssh is not None:
        ssh = settings.system_connection.ssh
        return SshExecutor(
            host=ssh.host,
            port=ssh.port,
            username=ssh.username,
            auth_type=ssh.auth_type,
            password=ssh.password,
            private_key=ssh.private_key,
            passphrase=ssh.passphrase,
            command_timeout_seconds=settings.command_timeout_seconds,
        )
    return HostExecutor(command_timeout_seconds=settings.command_timeout_seconds)


def _build_system_command_runner(config: AppConfig) -> Callable[[list[str]], str]:
    executor = _build_system_executor(config)
    if isinstance(executor, SshExecutor):
        return lambda command: _run_sync_command(executor.build_ssh_command(command))
    return _run_sync_command


def create_app(
    config_path: str | Path | None = None,
    static_dir: str | Path | None = None,
    interface_dump_provider: Callable[[], object] | None = None,
    enable_monitoring: bool = True,
) -> Sanic:
    app = Sanic(APP_NAME)
    resolved_config_path = Path(config_path) if config_path is not None else _default_config_path()
    static_root = Path(static_dir) if static_dir is not None else _default_static_dir()
    _bootstrap_config_path(resolved_config_path)
    loaded_config = ConfigStore.load(resolved_config_path)
    system_executor = _build_system_executor(loaded_config)
    command_runner = _build_system_command_runner(loaded_config)
    discovery_tool = loaded_config.global_settings.tooling.interface_discovery.value
    provider = (
        interface_dump_provider
        if interface_dump_provider is not None
        else lambda: read_interface_discovery_snapshot(
            command_runner=command_runner,
            preferred_tool=discovery_tool,
        )
    )
    discovery_snapshot = normalize_interface_discovery_snapshot(provider())
    managed_wan_snapshot = (
        read_managed_wan_snapshot(
            command_runner=command_runner,
            preferred_tool=discovery_tool,
        )
        if interface_dump_provider is None
        else {"dump": {"interface": []}, "source": "custom", "errors": []}
    )
    discovered_interfaces = parse_interface_dump(discovery_snapshot["dump"])
    managed_wan_interfaces = [item for item in discovered_interfaces if item.get("interface_name") == "wan"]
    if interface_dump_provider is None and not managed_wan_interfaces:
        managed_wan_interfaces = parse_interface_dump(managed_wan_snapshot["dump"])
    reconciled_config, config_changed = reconcile_config_with_interfaces(loaded_config, managed_wan_interfaces)
    if config_changed:
        ConfigStore.save(reconciled_config, resolved_config_path)
    system_executor = _build_system_executor(reconciled_config)
    command_runner = _build_system_command_runner(reconciled_config)
    event_store = EventStore(_default_events_db_path(resolved_config_path))
    app.ctx.config_path = resolved_config_path
    app.ctx.static_dir = static_root
    app.ctx.app_name = APP_NAME
    app.ctx.version = APP_VERSION
    app.ctx.config_store = ConfigStore
    app.ctx.config = reconciled_config
    app.ctx.system_executor = system_executor
    app.ctx.system_command_runner = command_runner
    app.ctx.event_store = event_store
    app.ctx.event_bus = EventBus(app.ctx.config.global_settings.event_buffer_size, store=event_store)
    app.ctx.recovery_runner = run_command_sequence
    app.ctx.interface_dump_provider = provider
    app.ctx.interface_discovery_snapshot = discovery_snapshot
    app.ctx.managed_wan_snapshot = managed_wan_snapshot
    app.ctx.command_capabilities = detect_command_capabilities() if interface_dump_provider is None else {}
    app.ctx.monitor_supervisor = MonitorSupervisor(
        task_factory=(
            build_monitor_task_factory(
                event_bus=app.ctx.event_bus,
                interface_dump_provider=provider,
                fingerprint_value=lambda value: tuple(sorted(vars(value).items())) if hasattr(value, "__dict__") else value,
                system_executor=system_executor,
            )
            if enable_monitoring
            else None
        )
    )
    app.ctx.system_maintenance_running = set()
    app.ctx.stream_idle_timeout_seconds = None
    app.blueprint(build_api_blueprint())

    @app.before_server_start
    async def seed_supervisor(_app: Sanic):
        await _app.ctx.monitor_supervisor.apply_config(_app.ctx.config.wans)

    @app.after_server_stop
    async def shutdown_supervisor(_app: Sanic):
        await _app.ctx.monitor_supervisor.shutdown()

    @app.get("/api/health")
    async def health(request):
        return json({"status": "ok", "version": request.app.ctx.version})

    if static_root is not None:

        @app.get("/")
        async def frontend_index(_request):
            return await file(static_root / "index.html")

        @app.get("/<asset_path:path>")
        async def frontend_asset(_request, asset_path: str):
            asset = static_root / asset_path
            if asset.is_file():
                return await file(asset)
            return await file(static_root / "index.html")

    return app


def run() -> None:
    create_app().run(
        host=DEFAULT_LISTEN_HOST,
        port=default_listen_port(),
        access_log=False,
        single_process=True,
    )
