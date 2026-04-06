# WAN Redial Monitor

- English: [README.md](README.md)
- 中文: [README.zh-CN.md](README.zh-CN.md)

WAN Redial Monitor 是一个面向 OpenWrt 设备的 `Sanic + Vue` 应用，用于监控 WAN 连通性、校验接口 IP，并在异常时触发恢复动作，例如重拨、重启接口或执行自定义命令。

它设计为 Docker 容器运行，要求：

- `network_mode: host`
- `privileged: true`
- 持久化 YAML 配置存储
- 内置 Web 控制台，默认访问地址为 `http://<设备地址>:8080`

## 项目说明
- 使用场景：例如我家网络电信后台会经常隔几天重启，有时候openwrt会出现拨号得到一个临时IP，而且无法上网，必须重播才可以上网。
- 我之前是写了一个不带界面的Python应用，现在有AI所以顺便测试下AI生产力，故有了这个项目，AI虽然有了生产力，但是有很多东西AI还是不会，得人为去提供思路，比如有很多逻辑，或者BUG，AI都告诉我无法实现，BUG修N次都无法修复，最后都是得你去给他提供方法和思路引导他才能解决问题

## 界面
<img width="3824" height="1896" alt="image" src="https://github.com/user-attachments/assets/f20cb641-f2a8-493c-9934-08c2abc133e3" />
<img width="3824" height="1896" alt="image" src="https://github.com/user-attachments/assets/1ba0940b-2ac3-4f7a-aae0-806b087ea427" />
<img width="984" height="1730" alt="image" src="https://github.com/user-attachments/assets/66b5d272-be71-42c5-978d-c23505884606" />
<img width="984" height="1730" alt="image" src="https://github.com/user-attachments/assets/bf532c80-8f49-4f6b-b968-2a48caae72a5" />

## 部署模式

应用现在支持两种系统命令执行模式：

- `host`：在容器内部直接执行接口发现、检查和恢复命令
- `ssh`：通过 SSH 连接目标 OpenWrt 设备，在远端执行命令

以下场景适合使用 `host`：

- 容器就部署在 OpenWrt 路由器本机上
- 使用宿主网络并且镜像内已经具备所需命令

以下场景更适合使用 `ssh`：

- 应用部署在另一台 Linux 主机上，但需要远程管理 OpenWrt 路由器
- 你希望让 OpenWrt 原生的逻辑 WAN 发现和 `ubus` 恢复都在路由器本机执行
- 你希望容器镜像保持通用，而设备相关命令仍在路由器本机执行

SSH 认证支持：

- 密码认证
- 私钥认证，可使用宿主路径，也可直接在界面里粘贴 PEM 私钥内容

即使容器就运行在路由器本机，生产环境仍然优先推荐 `SSH` 模式。这样可以让 OpenWrt 原生命令继续在 OpenWrt 用户态中执行，容器本身的运行环境也更简单、更稳定。

## 运行时工具可用性

默认 Alpine 主镜像已经包含这些本地工具：

- `ip`
- `ping`
- `curl`
- `ssh`
- `sshpass`
- `ubus`

所以建议这样理解：

- `ssh` 模式下，`ubus`、`ip`、`ping`、`curl` 都在远端 OpenWrt 上执行
- `host` 模式下，当前支持的本地工具是 `ip`、`ping`、`curl`、`ubus`
- `host` 模式如果要使用 `ubus`，镜像里虽然已经带了 `ubus` 客户端，但必须额外挂载宿主机的 ubus socket

Web 控制台的 `系统` 页面会显示当前连接模式、所选工具以及命令发现诊断，可用来确认部署是否和预期一致。同一页的 `维护操作` 面板默认就可以直接使用，不需要额外打开隐藏开关。

## 运行模型

生产容器使用固定的数据目录：

- 容器内数据目录：`/app/data`
- 生效配置文件：`/app/data/config.yaml`

首次启动时，如果 `/app/data/config.yaml` 不存在，容器会自动创建一份不包含任何 WAN 条目的最小运行配置。

如果已有的 `/app/data/config.yaml` 与历史版本内置的演示配置完全一致，容器会在启动时自动将其迁移为空运行配置。

监听端口默认为 `8080`，也可以通过 `WAN_MONITOR_PORT` 环境变量覆盖。

运行时后端会自动发现设备当前接口，但不会再自动把新接口写回 WAN 配置。WAN 条目只会在你明确保存时更新，前端新增/编辑 WAN 时会从已发现接口列表中选择，而不是手工输入接口名。

推荐的 OpenWrt 宿主目录：

- `/opt/wan-redial-monitor/data`

## 推荐生产配置

### 方案 A：直接部署在 OpenWrt 本机

适用于 Docker 就运行在路由器本机上的场景。

- 连接模式：`host`
- 推荐发现工具：`ip`
- 推荐 Ping 工具：`ping`
- 推荐 HTTP 工具：`curl`
- 支持的重启工具：`ubus`
- `host` 模式不支持重拨
- `host` 模式不支持 `reboot_device`，如果旧配置里存在该动作，运行时会自动收敛为 `restart_interface`
- 说明：检查会绑定逻辑 WAN 反推得到的真实设备名，重启仍然使用 `ubus call network.interface.<wan> down/up`

### 方案 B：通过 SSH 远程管理 OpenWrt

适用于应用部署在其他主机，但需要远程控制路由器的场景。

- 连接模式：`ssh`
- 推荐发现工具：`ubus` 或 `ip`
- 推荐 Ping 工具：`ping`
- 推荐 HTTP 工具：`curl`
- 支持的重拨工具：`ifup`
- 支持的重启工具：`ubus`、`ifdown_ifup`
- 如果 WAN 恢复动作选择 `reboot_device`，会直接在远端 OpenWrt 上执行 `reboot`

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
    http: curl
    restart_interface: ifdown_ifup
    redial: ifup
```

### 方案 C：本机容器 + 共享 `ubus`

只在你明确希望 `host` 模式直接调用 OpenWrt `ubus` API 时使用这个方案。

要求：

- 容器模式：`host`
- `privileged: true`
- 把宿主机 ubus socket 目录挂进容器：`/var/run/ubus:/var/run/ubus`
- 推荐发现工具：`ubus`
- 推荐 HTTP 工具：`curl`
- 支持的重启工具：`ubus`
- `host` 模式不支持重拨

说明：

- 这个方案可行，是因为 Alpine 镜像里已经安装了 `ubus` 客户端
- 容器仍然依赖宿主 OpenWrt 提供可用的 ubus socket
- 如果 `ubus` 调用异常，建议优先切回 `ssh` 模式，而不是继续深入排查容器与宿主的兼容细节
- 当连接模式从 `ssh` 切换到 `host` 时，系统会自动收敛不兼容的恢复配置：
  - WAN 的 `redial` 会自动改成 `restart_interface`
  - 全局重启工具会自动改成 `ubus`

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

如果你要让本机 `host` 模式直接使用 OpenWrt `ubus`，再额外挂载 socket：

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

如果你希望本机 `host` 模式直接使用 `ubus`，请在 compose 示例里把可选的 `/var/run/ubus` 挂载取消注释后再启动。

## 系统维护按钮

`系统 -> 维护操作` 里的三个按钮默认可直接使用：

- `重新加载运行态`：重新读取当前配置文件并重建运行时上下文
- `重启监控循环`：重新应用当前 WAN 配置并重启监控任务
- `创建配置备份`：在当前配置文件同目录生成一个带时间戳的 `.bak` 备份

这些按钮调用的是后端 API：

- `POST /api/system/maintenance/reload-runtime`
- `POST /api/system/maintenance/restart-monitoring`
- `POST /api/system/maintenance/create-backup`

执行时按钮会暂时进入运行中状态，完成后界面会自动刷新系统信息。当前不需要额外权限开关。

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
- `SSH` 模式仍然是生产环境首选，因为整条命令链都在 OpenWrt 本机执行。
- 如果你明确选择 `host` 模式使用 `ubus`，请把宿主机的 `/var/run/ubus` 挂载进容器，并确认容器内可见 `/var/run/ubus/ubus.sock`。
- 在 `host` 模式下，逻辑 WAN 发现和恢复依赖 `ubus`，`ping` 与 `curl` 会绑定到解析出的真实接口名。

## 部署后检查清单

部署完成或升级后，建议检查：

1. `curl http://127.0.0.1:<port>/api/health` 返回 `status=ok`
2. `系统` 页面显示的版本号符合预期
3. `系统` 页面中的连接模式符合当前部署方案
4. 发现 / HTTP / 恢复工具与实际运行环境一致
5. 如果使用 host 模式的 `ubus`，确认 `/var/run/ubus/ubus.sock` 已经映射并可在容器内访问
6. 页面中没有异常的 command capability 或 discovery 错误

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
