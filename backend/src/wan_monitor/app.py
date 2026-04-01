from pathlib import Path
from uuid import uuid4

from sanic import Sanic, json
from sanic.response import file

from wan_monitor.api.routes import build_api_blueprint
from wan_monitor.config.store import ConfigStore
from wan_monitor.events.bus import EventBus
from wan_monitor.monitor.supervisor import MonitorSupervisor
from wan_monitor.recovery.actions import run_command_sequence


def _default_config_path() -> Path:
    return Path(__file__).resolve().parents[2] / "config" / "config.example.yaml"


def create_app(config_path: str | Path | None = None, static_dir: str | Path | None = None) -> Sanic:
    app = Sanic(f"wan-redial-monitor-{uuid4().hex}")
    resolved_config_path = Path(config_path) if config_path is not None else _default_config_path()
    static_root = Path(static_dir) if static_dir is not None else None
    app.ctx.config_path = resolved_config_path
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
    async def health(_request):
        return json({"status": "ok"})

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
