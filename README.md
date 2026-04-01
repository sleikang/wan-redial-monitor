# WAN Redial Monitor

WAN Redial Monitor is a Sanic backend that serves the built Vue dashboard and manages OpenWrt WAN recovery from a single container.

## Build And Run

```bash
docker build -t wan-redial-monitor .
docker run --rm --network host --privileged -v "$PWD/backend/config:/app/backend/config" wan-redial-monitor
```

With Docker Compose:

```bash
docker compose up --build
```

## Runtime Expectations

- The container is designed for OpenWrt-style host networking, so the service binds to `0.0.0.0:8080` and expects `network_mode: host`.
- The container is intended to run privileged so WAN redial and interface recovery commands can operate on the host.
- YAML configuration lives in `backend/config/config.example.yaml` by default. Mount `backend/config` into the container to keep the config writable and persistent.
- The Vue frontend is built into `backend/dist` during the Docker image build and served by the Sanic process.

## Verification

The basic end-to-end smoke check is:

```bash
curl http://127.0.0.1:8080/api/health
```

If you expose the dashboard on a different host or port, update the URL accordingly.
