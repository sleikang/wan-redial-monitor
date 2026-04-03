# WAN Redial Monitor

- English: [README.md](README.md)
- 中文: [README.zh-CN.md](README.zh-CN.md)

WAN Redial Monitor is a Sanic + Vue application for OpenWrt devices that monitors WAN connectivity, validates interface IPs, and triggers recovery actions such as redial, interface restart, or custom commands.

It is designed to run as a Docker container with:

- `network_mode: host`
- `privileged: true`
- persistent YAML config storage
- a built-in web console on `http://<device>:8080` by default

## Deployment Modes

The application now supports two execution modes for system commands:

- `host`: run interface discovery, checks, and recovery commands inside the container
- `ssh`: connect to the target OpenWrt device over SSH and run commands remotely

Use `host` when the container runs directly on the OpenWrt router with host networking and the required tools are available inside the image.

Use `ssh` when:

- the app is deployed on another Linux host but should manage an OpenWrt router remotely
- you want to use OpenWrt-native tools such as `ubus`, `ifstatus`, or `uclient-fetch`
- you prefer to keep the container image generic and execute device-specific tools on the router itself

SSH auth supports:

- password authentication
- key authentication with either a mounted key path or pasted inline PEM content

## Runtime Tool Availability

The default container image includes these local tools:

- `ip`
- `ping`
- `ifup` / `ifdown`
- `curl`
- `wget`
- `ssh`
- `sshpass`

The default image does **not** provide OpenWrt-specific tools such as:

- `ubus`
- `ifstatus`
- `uclient-fetch`

That means:

- for `host` mode, prefer `ip`, `ping`, `curl` or `wget`, and `ifupdown`
- for `ssh` mode, you can safely select `ubus`, `ifstatus`, and `uclient-fetch` as long as they exist on the remote OpenWrt device

The System page in the web console shows the active connection mode, selected tools, and command discovery diagnostics so you can verify the deployment matches your expectations.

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

## Recommended Production Profiles

### Profile A: Local OpenWrt Container

Use this profile when Docker runs on the router itself.

- container mode: `host`
- recommended discovery tool: `ip`
- recommended ping tool: `ping`
- recommended HTTP tool: `curl` or `wget`
- recommended redial / restart tool: `ifupdown`

### Profile B: Remote OpenWrt Over SSH

Use this profile when the app runs on another machine and manages the router remotely.

- container mode: `ssh`
- recommended discovery tool: `ubus` or `ifstatus`
- recommended ping tool: `ping`
- recommended HTTP tool: `uclient-fetch`
- recommended redial / restart tool: `ubus` or `ifupdown`

Example global config fragment for SSH mode:

```yaml
global:
  system_connection:
    mode: ssh
    ssh:
      host: 192.168.1.1
      port: 22
      username: root
      auth_type: password
      password: your-router-password
  tooling:
    interface_discovery: ubus
    ping: ping
    http: uclient-fetch
    restart_interface: ubus
    redial: ubus
```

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

After first login:

1. Open `Settings -> Global`
2. Choose `Connection mode`
3. If using `ssh`, fill in host, port, username, and auth method
4. Pick tooling that matches the environment where commands will run
5. Save, then open `System` to confirm the selected mode and tool diagnostics

## Docker Compose

The repository includes a hardened compose example in [docker-compose.yml](docker-compose.yml).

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

If you want to manage a different router over SSH, you usually do **not** need to change the compose file. Start the container first, then configure the SSH target from the web UI in `Settings -> Global`.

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
- If you deploy in `ssh` mode, ensure the remote OpenWrt host accepts SSH connections from the machine running this container.
- For password auth, the runtime image uses `sshpass` for non-interactive login.
- For key auth, you can either paste the private key into the UI or reference a path stored in the config file.
- If the remote host uses `ubus`, `ifstatus`, or `uclient-fetch`, verify those commands are available on the router itself rather than inside the container.

## Post-Deployment Checklist

After deployment or upgrades, verify:

1. `curl http://127.0.0.1:<port>/api/health` returns `status=ok`
2. the `System` page shows the expected version
3. the `System` page reports the intended connection mode
4. the selected discovery / HTTP / recovery tools match the target environment
5. no command capability or discovery errors appear unexpectedly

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
