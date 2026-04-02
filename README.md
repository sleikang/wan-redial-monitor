# WAN Redial Monitor

- English: [README.md](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/README.md)
- 中文: [README.zh-CN.md](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/README.zh-CN.md)

WAN Redial Monitor is a Sanic + Vue application for OpenWrt devices that monitors WAN connectivity, validates interface IPs, and triggers recovery actions such as redial, interface restart, or custom commands.

It is designed to run as a Docker container with:

- `network_mode: host`
- `privileged: true`
- persistent YAML config storage
- a built-in web console on `http://<device>:8080` by default

## Runtime Model

The production container uses a persistent data directory:

- container data directory: `/app/data`
- active config file: `/app/data/config.yaml`

On first boot, if `/app/data/config.yaml` does not exist, the container automatically creates a minimal runtime configuration with no WAN entries.

If an existing `/app/data/config.yaml` exactly matches the legacy bundled demo config, the container will migrate it to the empty runtime config on startup.

The listen port defaults to `8080` and can be overridden with `WAN_MONITOR_PORT`.

At runtime, the backend discovers the device's current interfaces and automatically appends newly found interfaces into the WAN config as disabled entries. Existing WAN configuration is preserved, and manual WAN editing/creation now uses the discovered interface list instead of free-text names.

Recommended host directory on OpenWrt:

- `/opt/wan-redial-monitor/data`

## Quick Start

Create the host data directory:

```bash
mkdir -p /opt/wan-redial-monitor/data
```

Build the image:

```bash
docker build -t wan-redial-monitor:v0.1.0 --build-arg WAN_MONITOR_VERSION=v0.1.0 .
docker tag wan-redial-monitor:v0.1.0 wan-redial-monitor:latest
```

Run it directly:

```bash
docker run -d \
  --name wan-redial-monitor \
  --restart unless-stopped \
  --network host \
  --privileged \
  -e TZ=Asia/Shanghai \
  -e WAN_MONITOR_CONFIG=/app/data/config.yaml \
  -e WAN_MONITOR_PORT=8080 \
  -e WAN_MONITOR_VERSION=v0.1.0 \
  -v /opt/wan-redial-monitor/data:/app/data \
  wan-redial-monitor:v0.1.0
```

Then open:

```text
http://<openwrt-ip>:${WAN_MONITOR_PORT:-8080}
```

## Docker Compose

The repository includes a hardened compose example in [docker-compose.yml](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/docker-compose.yml).

Start it with:

```bash
docker compose up -d --build
```

The compose file assumes:

- host path: `/opt/wan-redial-monitor/data`
- config path inside container: `/app/data/config.yaml`
- listen port inside container: `WAN_MONITOR_PORT` (default `8080`)
- `TZ=Asia/Shanghai`
- `restart: unless-stopped`

## Health Verification

Check the container health endpoint:

```bash
curl http://127.0.0.1:8080/api/health
```

If you changed `WAN_MONITOR_PORT`, use that port instead.

Expected response:

```json
{"status":"ok","version":"v0.1.0"}
```

You can also confirm the running version from the web UI in the `System` page.

## OpenWrt Deployment Notes

- The container must run with host networking so it can observe and act on host WAN interfaces.
- The container is expected to run privileged because recovery actions may call host networking tools.
- Persist `/app/data` outside the container so upgrades do not overwrite configuration.
- If OpenWrt storage is limited, keep only the YAML config and let the image provide application code and frontend assets.

## Release Tagging

Recommended image tag policy:

- stable release: `wan-redial-monitor:v0.1.0`
- floating stable alias: `wan-redial-monitor:latest`

Example:

```bash
docker build -t wan-redial-monitor:v0.1.0 --build-arg WAN_MONITOR_VERSION=v0.1.0 .
docker tag wan-redial-monitor:v0.1.0 wan-redial-monitor:latest
```

The version string should match:

- the Docker image tag
- the `WAN_MONITOR_VERSION` environment value
- the backend runtime metadata
- the version shown in the web UI

## Upgrade

1. Back up the active config:

```bash
cp /opt/wan-redial-monitor/data/config.yaml /opt/wan-redial-monitor/data/config.yaml.bak
```

2. Build or load the new tagged image:

```bash
docker build -t wan-redial-monitor:v0.1.1 --build-arg WAN_MONITOR_VERSION=v0.1.1 .
```

3. Recreate the container with the same mounted data directory.

For `docker run` users:

```bash
docker rm -f wan-redial-monitor
docker run -d \
  --name wan-redial-monitor \
  --restart unless-stopped \
  --network host \
  --privileged \
  -e TZ=Asia/Shanghai \
  -e WAN_MONITOR_CONFIG=/app/data/config.yaml \
  -e WAN_MONITOR_PORT=8080 \
  -e WAN_MONITOR_VERSION=v0.1.1 \
  -v /opt/wan-redial-monitor/data:/app/data \
  wan-redial-monitor:v0.1.1
```

For Compose users:

```bash
docker compose up -d --build
```

4. Verify the release:

```bash
curl http://127.0.0.1:8080/api/health
```

If `WAN_MONITOR_PORT` was changed for this deployment, verify with that port.

5. Open the `System` page and confirm the version string is the expected release.

## Rollback

1. Stop and remove the current container:

```bash
docker rm -f wan-redial-monitor
```

2. Start the previous tagged version while reusing the same mounted data directory:

```bash
docker run -d \
  --name wan-redial-monitor \
  --restart unless-stopped \
  --network host \
  --privileged \
  -e TZ=Asia/Shanghai \
  -e WAN_MONITOR_CONFIG=/app/data/config.yaml \
  -e WAN_MONITOR_PORT=8080 \
  -e WAN_MONITOR_VERSION=v0.1.0 \
  -v /opt/wan-redial-monitor/data:/app/data \
  wan-redial-monitor:v0.1.0
```

3. Verify health and UI-reported version again.

## Development Verification

Backend:

```bash
python -m pytest -v
```

Frontend:

```bash
cd frontend
npm test
npm run typecheck
npm run build
```
