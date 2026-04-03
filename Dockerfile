ARG BUILDPLATFORM
ARG TARGETPLATFORM

FROM --platform=$BUILDPLATFORM node:22-alpine3.21 AS frontend-builder
WORKDIR /src/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

FROM --platform=$TARGETPLATFORM python:3.12-alpine3.21 AS runtime
ARG WAN_MONITOR_VERSION=0.1.0
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    WAN_MONITOR_CONFIG=/app/data/config.yaml \
    WAN_MONITOR_PORT=8080 \
    WAN_MONITOR_VERSION=${WAN_MONITOR_VERSION} \
    TZ=UTC

WORKDIR /app

RUN set -eux; \
    apk add --no-cache \
        ca-certificates \
        curl \
        wget \
        iproute2 \
        iputils-ping \
        ifupdown-ng \
        openssh-client-default \
        sshpass; \
    apk add --no-cache \
        --repository=https://dl-cdn.alpinelinux.org/alpine/edge/main \
        --repository=https://dl-cdn.alpinelinux.org/alpine/edge/community \
        --repository=https://dl-cdn.alpinelinux.org/alpine/edge/testing \
        ubus \
        uclient-fetch; \
    apk add --no-cache --virtual .build-deps \
        build-base \
        linux-headers \
        libffi-dev \
        python3-dev

COPY backend/ /tmp/backend/
RUN pip install --no-cache-dir /tmp/backend \
    && apk del .build-deps

COPY --from=frontend-builder /src/backend/dist ./backend/dist
RUN mkdir -p /app/data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["sh", "-c", "python -c \"import os, urllib.request; port = int(os.getenv('WAN_MONITOR_PORT', '8080')); urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=3)\""]

CMD ["python", "-m", "wan_monitor"]
