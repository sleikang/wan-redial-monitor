from uuid import uuid4

from sanic import Sanic, json

from wan_monitor.events.bus import EventBus
from wan_monitor.monitor.supervisor import MonitorSupervisor


def create_app() -> Sanic:
    app = Sanic(f"wan-redial-monitor-{uuid4().hex}")
    app.ctx.event_bus = EventBus()
    app.ctx.monitor_supervisor = MonitorSupervisor()

    @app.get("/api/health")
    async def health(_request):
        return json({"status": "ok"})

    return app
