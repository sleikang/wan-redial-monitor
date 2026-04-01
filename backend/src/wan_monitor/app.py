from uuid import uuid4

from sanic import Sanic, json


def create_app() -> Sanic:
    app = Sanic(f"wan-redial-monitor-{uuid4().hex}")

    @app.get("/api/health")
    async def health(_request):
        return json({"status": "ok"})

    return app