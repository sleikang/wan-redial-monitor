FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /src/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY backend/ /tmp/backend/
RUN pip install --no-cache-dir /tmp/backend

COPY --from=frontend-builder /src/backend/dist ./backend/dist
COPY backend/config ./backend/config

EXPOSE 8080

CMD ["python", "-c", "from wan_monitor.app import create_app; create_app(config_path='/app/backend/config/config.example.yaml', static_dir='/app/backend/dist').run(host='0.0.0.0', port=8080, access_log=False)"]
