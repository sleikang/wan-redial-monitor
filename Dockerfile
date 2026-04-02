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
    WAN_MONITOR_VERSION=${WAN_MONITOR_VERSION} \
    TZ=UTC

WORKDIR /app

COPY backend/ /tmp/backend/
RUN pip install --no-cache-dir /tmp/backend

COPY --from=frontend-builder /src/backend/dist ./backend/dist
COPY backend/config ./backend/config
RUN mkdir -p /app/data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/api/health', timeout=3)"]

CMD ["python", "-c", "from wan_monitor.app import create_app; create_app(static_dir='/app/backend/dist').run(host='0.0.0.0', port=8080, access_log=False, single_process=True)"]
