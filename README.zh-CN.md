# WAN Redial Monitor

- English: [README.md](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/README.md)
- 中文: [README.zh-CN.md](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/README.zh-CN.md)

WAN Redial Monitor 是一个面向 OpenWrt 设备的 `Sanic + Vue` 应用，用于监控 WAN 连通性、校验接口 IP，并在异常时触发恢复动作，例如重拨、重启接口或执行自定义命令。

它设计为 Docker 容器运行，要求：

- `network_mode: host`
- `privileged: true`
- 持久化 YAML 配置存储
- 内置 Web 控制台，默认访问地址为 `http://<设备地址>:8080`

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

## Docker Compose

仓库内已经提供正式部署用的 [docker-compose.yml](C:/Users/sleik/Documents/New%20project%202/.worktrees/codex-wan-redial-monitor/docker-compose.yml)。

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
