# WAN Redial Monitor

- English: [README.md](README.md)
- 中文: [README.zh-CN.md](README.zh-CN.md)

WAN Redial Monitor is a Sanic + Vue application for OpenWrt devices that monitors WAN connectivity, validates interface IPs, and triggers recovery actions such as redial, interface restart, or custom commands.

It is designed to run as a Docker container with:

- `network_mode: host`
- `privileged: true`
- persistent YAML config storage
- a built-in web console on `http://<device>:8080` by default

## Interface
<img width="3824" height="1896" alt="image" src="https://github.com/user-attachments/assets/f20cb641-f2a8-493c-9934-08c2abc133e3" />
<img width="3824" height="1896" alt="image" src="https://github.com/user-attachments/assets/1ba0940b-2ac3-4f7a-aae0-806b087ea427" />
<img width="984" height="1730" alt="image" src="https://github.com/user-attachments/assets/66b5d272-be71-42c5-978d-c23505884606" />
<img width="984" height="1730" alt="image" src="https://github.com/user-attachments/assets/bf532c80-8f49-4f6b-b968-2a48caae72a5" />

## Deployment Modes

The application now supports two execution modes for system commands:

- `host`: run interface discovery, checks, and recovery commands inside the container
- `ssh`: connect to the target OpenWrt device over SSH and run commands remotely

Use `host` when the container runs directly on the OpenWrt router with host networking and the required tools are available inside the image.

Use `ssh` when:

- the app is deployed on another Linux host but should manage an OpenWrt router remotely
- you want OpenWrt-native logical WAN discovery and `ubus` recovery to run on the router itself
- you prefer to keep the container image generic and execute device-specific tools on the router itself

SSH auth supports:

- password authentication
- key authentication with either a mounted key path or pasted inline PEM content

`SSH` mode is still the recommended production default, even when the container runs on the router itself. It keeps the container/runtime environment simpler and lets OpenWrt-native tools execute in the OpenWrt userland where they naturally belong.

## Runtime Tool Availability

The default Alpine-based container image includes these local tools:

- `ip`
- `ping`
- `curl`
- `ssh`
- `sshpass`
- `ubus`

That means:

- for `ssh` mode, `ubus`, `ip`, `ping`, and `curl` run on the remote OpenWrt host
- for `host` mode, `ip`, `ping`, `curl`, and `ubus` are the supported local tools
- for `host` mode with `ubus`, the image already contains the `ubus` client, but you must share the host's ubus socket into the container

The System page in the web console shows the active connection mode, selected tools, and command discovery diagnostics so you can verify the deployment matches your expectations. The same page also exposes the maintenance actions directly; there is no extra feature flag you need to enable first.

## Runtime Model

The production container uses a persistent data directory:

- container data directory: `/app/data`
- active config file: `/app/data/config.yaml`

On first boot, if `/app/data/config.yaml` does not exist, the container automatically creates a minimal runtime configuration with no WAN entries.

If an existing `/app/data/config.yaml` exactly matches the legacy bundled demo config, the container will migrate it to the empty runtime config on startup.

The listen port defaults to `8080` and can be overridden with `WAN_MONITOR_PORT`.

At runtime, the backend discovers the device's current interfaces and keeps interface discovery separate from saved WAN configuration. WAN entries are only changed when you edit them explicitly in the UI.

Recommended host directory on OpenWrt:

- `/opt/wan-redial-monitor/data`

## Recommended Production Profiles

### Profile A: Local OpenWrt Container

Use this profile when Docker runs on the router itself.

- container mode: `host`
- recommended discovery tool: `ip`
- recommended ping tool: `ping`
- recommended HTTP tool: `curl`
- supported restart tool: `ubus`
- redial is not supported in host mode
- `reboot_device` is not supported in host mode; if an older config still contains it, runtime normalization downgrades it to `restart_interface`
- note: checks bind to the real device behind the logical WAN, while restart targets `ubus call network.interface.<wan> down/up`

### Profile B: Remote OpenWrt Over SSH

Use this profile when the app runs on another machine and manages the router remotely.

- container mode: `ssh`
- recommended discovery tool: `ubus` or `ip`
- recommended ping tool: `ping`
- recommended HTTP tool: `curl`
- supported redial tool: `ifup`
- supported restart tools: `ubus`, `ifdown_ifup`
- if a WAN uses `reboot_device`, the remote OpenWrt host is rebooted directly with `reboot`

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
    http: curl
    restart_interface: ifdown_ifup
    redial: ifup
```

### Profile C: Local OpenWrt Container With Shared `ubus`

Use this profile only when you explicitly want `host` mode to call OpenWrt's `ubus` APIs directly from inside the container.

Requirements:

- container mode: `host`
- `privileged: true`
- mount the host ubus socket directory: `/var/run/ubus:/var/run/ubus`
- recommended discovery tool: `ubus`
- recommended HTTP tool: `curl`
- supported restart tool: `ubus`
- redial is not supported in host mode

Notes:

- this works because the Alpine image already includes the `ubus` client binary
- the container still depends on the host OpenWrt runtime exposing a working ubus socket
- if `ubus` calls fail unexpectedly, switch back to `ssh` mode before debugging container internals
- when connection mode changes from `ssh` to `host`, incompatible WAN recovery settings are normalized automatically:
  - `redial` WAN actions become `restart_interface`
  - global restart tooling becomes `ubus`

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

If you want local `host` mode to use OpenWrt `ubus`, add the socket mount:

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
  -v /var/run/ubus:/var/run/ubus \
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

If you want local `host` mode to use `ubus`, uncomment the optional `/var/run/ubus` volume in the compose example before starting the service.

## System Maintenance Actions

The `System -> Maintenance` panel is available by default and exposes three actions:

- `Reload runtime state`: reloads the current config file and rebuilds the runtime context
- `Restart monitor loop`: reapplies the current WAN configuration to the monitoring supervisor
- `Create config backup`: writes a timestamped `.bak` file next to the active config file

These buttons call the backend APIs directly:

- `POST /api/system/maintenance/reload-runtime`
- `POST /api/system/maintenance/restart-monitoring`
- `POST /api/system/maintenance/create-backup`

Buttons are only disabled while an action is running, and the page refreshes system metadata after completion.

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
- `SSH` mode is still the recommended production mode because it executes the full command chain in OpenWrt itself.
- If you intentionally use `host` mode with `ubus`, mount `/var/run/ubus` from the host into the container and verify `/var/run/ubus/ubus.sock` exists inside the container.
- In `host` mode, logical WAN discovery and recovery still rely on `ubus`, while `ping` and `curl` bind to the resolved real device name.

## Post-Deployment Checklist

After deployment or upgrades, verify:

1. `curl http://127.0.0.1:<port>/api/health` returns `status=ok`
2. the `System` page shows the expected version
3. the `System` page reports the intended connection mode
4. the selected discovery / HTTP / recovery tools match the target environment
5. if using host-mode `ubus`, `/var/run/ubus/ubus.sock` is mounted and usable inside the container
6. no command capability or discovery errors appear unexpectedly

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
