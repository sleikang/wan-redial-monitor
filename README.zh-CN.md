# WAN Redial Monitor

- English: [README.md](README.md)
- 中文: [README.zh-CN.md](README.zh-CN.md)

WAN Redial Monitor 是一个面向 OpenWrt 设备的 `Sanic + Vue` 应用，用于监控 WAN 连通性、校验接口 IP，并在异常时触发恢复动作，例如重拨、重启接口或执行自定义命令。

它设计为 Docker 容器运行，要求：

- `network_mode: host`
- `privileged: true`
- 持久化 YAML 配置存储
- 内置 Web 控制台，默认访问地址为 `http://<设备地址>:8080`

## 部署模式

应用现在支持两种系统命令执行模式：

- `host`：在容器内部直接执行接口发现、检查和恢复命令
- `ssh`：通过 SSH 连接目标 OpenWrt 设备，在远端执行命令

以下场景适合使用 `host`：

- 容器就部署在 OpenWrt 路由器本机上
- 使用宿主网络并且镜像内已经具备所需命令

以下场景更适合使用 `ssh`：

- 应用部署在另一台 Linux 主机上，但需要远程管理 OpenWrt 路由器
- 你希望使用 OpenWrt 原生命令，比如 `ubus`、`ifstatus`、`uclient-fetch`
- 你希望容器镜像保持通用，而设备相关命令仍在路由器本机执行

SSH 认证支持：

- 密码认证
- 私钥认证，可使用宿主路径，也可直接在界面里粘贴 PEM 私钥内容

## 运行时工具可用性

默认镜像内已经包含这些本地工具：

- `ip`
- `ping`
- `ifup` / `ifdown`
- `curl`
- `wget`
- `ssh`
- `sshpass`

默认镜像内**不包含**这些 OpenWrt 专属工具：

- `ubus`
- `ifstatus`
- `uclient-fetch`

所以建议这样理解：

- `host` 模式优先选 `ip`、`ping`、`curl` 或 `wget`、`ifupdown`
- `ssh` 模式下，只要远端 OpenWrt 设备本身具备命令，就可以安全选择 `ubus`、`ifstatus`、`uclient-fetch`

Web 控制台的 `系统` 页面会显示当前连接模式、所选工具以及命令发现诊断，可用来确认部署是否和预期一致。

## 运行模型

生产容器使用固定的数据目录：

- 容器内数据目录：`/app/data`
- 生效配置文件：`/app/data/config.yaml`

首次启动时，如果 `/app/data/config.yaml` 不存在，容器会自动创建一份不包含任何 WAN 条目的最小运行配置。

如果已有的 `/app/data/config.yaml` 与历史版本内置的演示配置完全一致，容器会在启动时自动将其迁移为空运行配置。

监听端口默认为 `8080`，也可以通过 `WAN_MONITOR_PORT` 环境变量覆盖。

运行时后端会自动发现设备当前接口，并把新发现但尚未配置的接口追加为默认禁用的 WAN 条目。已有 WAN 配置不会被覆盖，前端新增/编辑 WAN 时也会改为从已发现接口列表中选择，而不是手工输入接口名。

推荐的 OpenWrt 宿主目录：

- `/opt/wan-redial-monitor/data`

## 推荐生产配置

### 方案 A：直接部署在 OpenWrt 本机

适用于 Docker 就运行在路由器本机上的场景。

- 连接模式：`host`
- 推荐发现工具：`ip`
- 推荐 Ping 工具：`ping`
- 推荐 HTTP 工具：`curl` 或 `wget`
- 推荐重拨 / 重启工具：`ifupdown`

### 方案 B：通过 SSH 远程管理 OpenWrt

适用于应用部署在其他主机，但需要远程控制路由器的场景。

- 连接模式：`ssh`
- 推荐发现工具：`ubus` 或 `ifstatus`
- 推荐 Ping 工具：`ping`
- 推荐 HTTP 工具：`uclient-fetch`
- 推荐重拨 / 重启工具：`ubus` 或 `ifupdown`

SSH 模式下的全局配置片段示例：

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

## 快速开始

先创建宿主数据目录：

```bash
mkdir -p /opt/wan-redial-monitor/data
```

构建镜像：

```bash
docker build -t wan-redial-monitor:v0.1.0 --build-arg WAN_MONITOR_VERSION=v0.1.0 .
docker tag wan-redial-monitor:v0.1.0 wan-redial-monitor:latest
```

直接运行：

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

然后打开：

```text
http://<openwrt-ip>:${WAN_MONITOR_PORT:-8080}
```

首次进入 Web 界面后，建议继续完成这几步：

1. 打开 `设置 -> 全局`
2. 选择 `连接模式`
3. 如果使用 `ssh`，填写主机、端口、用户名和认证方式
4. 根据命令实际运行的位置选择对应 tooling
5. 保存后进入 `系统` 页面，确认模式和工具诊断都正确

## Docker Compose

仓库内已经提供正式部署用的 [docker-compose.yml](docker-compose.yml)。

启动命令：

```bash
docker compose up -d --build
```

该 compose 默认约定：

- 宿主目录：`/opt/wan-redial-monitor/data`
- 容器内配置路径：`/app/data/config.yaml`
- 容器内监听端口：`WAN_MONITOR_PORT`，默认 `8080`
- `TZ=Asia/Shanghai`
- `restart: unless-stopped`

如果你是通过 SSH 管理另一台路由器，通常**不需要**改 compose 文件。先把容器启动起来，再到 Web 界面的 `设置 -> 全局` 中填写 SSH 目标即可。

## 健康检查

检查容器健康接口：

```bash
curl http://127.0.0.1:8080/api/health
```

如果你修改了 `WAN_MONITOR_PORT`，请改用对应端口验证。

预期返回：

```json
{"status":"ok","version":"v0.1.0"}
```

也可以在 Web 控制台的 `系统` 页面确认当前运行版本。

## OpenWrt 部署说明

- 容器必须使用宿主网络，才能观察并操作宿主机的 WAN 接口。
- 容器建议以 `privileged` 方式运行，因为恢复动作可能需要调用宿主网络工具。
- 请把 `/app/data` 挂载到容器外部，避免升级镜像时覆盖配置。
- 如果 OpenWrt 存储较小，只需要持久化 YAML 配置，应用代码和前端资源由镜像本身提供即可。
- 如果使用 `ssh` 模式，请确认远端 OpenWrt 设备允许来自该容器所在主机的 SSH 访问。
- 密码认证在运行时通过 `sshpass` 实现非交互登录。
- 私钥认证既可以使用配置中的文件路径，也可以直接在界面中粘贴私钥内容。
- 如果远端需要使用 `ubus`、`ifstatus`、`uclient-fetch`，请确认这些命令存在于路由器本机，而不是容器内部。

## 部署后检查清单

部署完成或升级后，建议检查：

1. `curl http://127.0.0.1:<port>/api/health` 返回 `status=ok`
2. `系统` 页面显示的版本号符合预期
3. `系统` 页面中的连接模式符合当前部署方案
4. 发现 / HTTP / 恢复工具与实际运行环境一致
5. 页面中没有异常的 command capability 或 discovery 错误

## 发布标签规范

推荐镜像标签策略：

- 稳定版本：`wan-redial-monitor:v0.1.0`
- 浮动稳定别名：`wan-redial-monitor:latest`

示例：

```bash
docker build -t wan-redial-monitor:v0.1.0 --build-arg WAN_MONITOR_VERSION=v0.1.0 .
docker tag wan-redial-monitor:v0.1.0 wan-redial-monitor:latest
```

建议保持以下版本信息一致：

- Docker 镜像标签
- `WAN_MONITOR_VERSION` 环境变量
- 后端运行时元数据
- Web 界面 `系统` 页面显示的版本号

## 升级

1. 备份当前配置：

```bash
cp /opt/wan-redial-monitor/data/config.yaml /opt/wan-redial-monitor/data/config.yaml.bak
```

2. 构建或导入新的版本镜像：

```bash
docker build -t wan-redial-monitor:v0.1.1 --build-arg WAN_MONITOR_VERSION=v0.1.1 .
```

3. 使用同一个数据目录重建容器。

如果你使用 `docker run`：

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

如果你使用 Compose：

```bash
docker compose up -d --build
```

4. 升级后验证：

```bash
curl http://127.0.0.1:8080/api/health
```

如果这次部署修改了 `WAN_MONITOR_PORT`，请用对应端口进行验证。

5. 打开 `系统` 页面，确认版本号已经切换到目标发布版本。

## 回滚

1. 停止并删除当前容器：

```bash
docker rm -f wan-redial-monitor
```

2. 使用同一个数据目录重新启动旧版本镜像：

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

3. 再次验证健康接口和 Web 界面版本号。

## 开发验证

后端：

```bash
python -m pytest -v
```

前端：

```bash
cd frontend
npm test
npm run typecheck
npm run build
```
