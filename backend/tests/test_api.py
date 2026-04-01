from sanic import Sanic
from sanic_testing.testing import SanicTestClient

from wan_monitor.app import create_app


def test_health_endpoint_returns_ok():
    app: Sanic = create_app()
    request, response = SanicTestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json == {"status": "ok"}


def test_create_app_can_be_called_multiple_times():
    first_app: Sanic = create_app()
    second_app: Sanic = create_app()

    assert first_app.name != second_app.name
    assert first_app.name.startswith("wan-redial-monitor-")
    assert second_app.name.startswith("wan-redial-monitor-")