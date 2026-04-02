import os
import shutil
from pathlib import Path

from sanic import Sanic, json
from sanic.response import file

from wan_monitor.api.routes import build_api_blueprint
from wan_monitor.config.store import ConfigStore
from wan_monitor.events.bus import EventBus
from wan_monitor.monitor.supervisor import MonitorSupervisor
from wan_monitor.recovery.actions import run_command_sequence
from wan_monitor.version import APP_VERSION

APP_NAME = "wan-redial-monitor"
EXAMPLE_CONFIG_PATH = Path(__file__).resolve().parents[2] / "config" / "config.example.yaml"
DEFAULT_RUNTIME_CONFIG_PATH = Path("/app/data/config.yaml")


def _default_config_path() -> Path:
    configured_path = os.getenv("WAN_MONITOR_CONFIG")
    if configured_path and configured_path.strip():
        return Path(configured_path.strip())
    return EXAMPLE_CONFIG_PATH


def _bootstrap_config_path(config_path: Path) -> None:
    if config_path.exists():
        return

    config_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(EXAMPLE_CONFIG_PATH, config_path)


def create_app(config_path: str | Path | None = None, static_dir: str | Path | None = None) -> Sanic:
    app = Sanic(APP_NAME)
    resolved_config_path = Path(config_path) if config_path is not None else _default_config_path()
    static_root = Path(static_dir) if static_dir is not None else None
    if resolved_config_path != EXAMPLE_CONFIG_PATH:
        _bootstrap_config_path(resolved_config_path)
    app.ctx.config_path = resolved_config_path
    app.ctx.static_dir = static_root
    app.ctx.app_name = APP_NAME
    app.ctx.version = APP_VERSION
    app.ctx.config_store = ConfigStore
    app.ctx.config = ConfigStore.load(resolved_config_path)
    app.ctx.event_bus = EventBus(app.ctx.config.global_settings.event_buffer_size)
    app.ctx.monitor_supervisor = MonitorSupervisor()
    app.ctx.interface_dump_provider = lambda: None
    app.ctx.recovery_runner = run_command_sequence
    app.ctx.stream_idle_timeout_seconds = None
    app.blueprint(build_api_blueprint())

    @app.before_server_start
    async def seed_supervisor(_app: Sanic):
        await _app.ctx.monitor_supervisor.apply_config(_app.ctx.config.wans)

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
