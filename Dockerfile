ARG BUILDPLATFORM
ARG TARGETPLATFORM

FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS frontend-builder
WORKDIR /src/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

FROM --platform=$TARGETPLATFORM python:3.12-slim AS runtime
ARG WAN_MONITOR_VERSION=0.1.0
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    WAN_MONITOR_CONFIG=/app/data/config.yaml \
    WAN_MONITOR_PORT=8080 \
    WAN_MONITOR_VERSION=${WAN_MONITOR_VERSION} \
    TZ=UTC

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        busybox \
        iproute2 \
        iputils-ping \
    && rm -rf /var/lib/apt/lists/*

COPY docker/openwrt-shims/ubus /usr/local/bin/ubus
COPY docker/openwrt-shims/ifstatus /usr/local/bin/ifstatus
RUN chmod +x /usr/local/bin/ubus /usr/local/bin/ifstatus

COPY backend/ /tmp/backend/
RUN pip install --no-cache-dir /tmp/backend

COPY --from=frontend-builder /src/backend/dist ./backend/dist
RUN mkdir -p /app/data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["sh", "-c", "python -c \"import os, urllib.request; port = int(os.getenv('WAN_MONITOR_PORT', '8080')); urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=3)\""]

CMD ["python", "-m", "wan_monitor"]
