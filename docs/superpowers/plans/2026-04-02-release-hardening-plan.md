# Release Hardening And Formal Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden the project into a stable OpenWrt-ready Docker deployment with formal version visibility, repeatable tagged releases, and documented upgrade/rollback flows.

**Architecture:** Move the runtime to a persistent `/app/data` layout, expose a single-source version string through backend and frontend runtime surfaces, and then align Docker, Compose, and README documentation around a formal release model. Keep the implementation lightweight and manual-friendly rather than introducing a full CI release pipeline.

**Tech Stack:** Sanic, Vue 3, Vite, Docker, Docker Compose, YAML config, Vitest, pytest

---

## File Structure

- `Dockerfile`
  - Production image definition; needs persistent runtime defaults, healthcheck, and version metadata wiring.
- `docker-compose.yml`
  - Official deployment manifest; should reflect hardened service defaults.
- `README.md`
  - Primary operator guide; must document install, upgrade, rollback, and tagged release workflow.
- `backend/src/wan_monitor/app.py`
  - Startup wiring; likely the place where config path and runtime metadata become operational defaults.
- `backend/src/wan_monitor/...`
  - Supporting runtime/version helpers and API route wiring if runtime version exposure does not already exist.
- `backend/tests/...`
  - Backend regression coverage for runtime/version metadata and production config defaults.
- `frontend/src/components/system/...`
  - System page display components that will show runtime version information.
- `frontend/src/stores/...` / `frontend/src/lib/...`
  - If needed, wire new runtime/version payload into the frontend.
- `frontend/src/.../__tests__/...`
  - Frontend regression coverage if system/runtime display changes.

### Task 1: Harden Runtime Defaults Around `/app/data`

**Files:**
- Modify: `Dockerfile`
- Modify: `backend/src/wan_monitor/app.py`
- Modify: `docker-compose.yml`
- Test: `backend/tests/test_api.py`

- [ ] **Step 1: Write a backend test for the production runtime path or runtime metadata surface**

Extend `backend/tests/test_api.py` with a focused assertion around runtime/system metadata or app boot wiring so the production config path change is exercised through an API-visible behavior:

```python
def test_runtime_metadata_includes_expected_config_path(app_client):
    request, response = app_client.get("/api/system/runtime")
    assert response.status == 200
    assert response.json["config_path"] == "/app/data/config.yaml"
```

If the route name differs in the codebase, use the existing runtime/system endpoint instead of inventing a new one.

- [ ] **Step 2: Run the targeted backend test to verify the baseline**

Run: `python -m pytest backend/tests/test_api.py -v`
Expected: FAIL if runtime metadata or config defaults do not yet reflect the production path.

- [ ] **Step 3: Change the application runtime default to `/app/data/config.yaml`**

Update the Sanic startup wiring so the production container default no longer points at the example config:

```python
DEFAULT_CONFIG_PATH = Path("/app/data/config.yaml")
DEFAULT_STATIC_DIR = Path("/app/backend/dist")
```

If the app currently accepts an explicit config path factory argument, preserve that override behavior while changing the container/default bootstrap path.

- [ ] **Step 4: Harden the Docker image and Compose defaults**

Update `Dockerfile` and `docker-compose.yml` so they reflect the production runtime contract:

```dockerfile
ENV WAN_MONITOR_CONFIG=/app/data/config.yaml \
    TZ=UTC

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python - <<'PY'
import urllib.request
urllib.request.urlopen("http://127.0.0.1:8080/api/health", timeout=3)
PY
```

And in `docker-compose.yml`:

```yaml
restart: unless-stopped
network_mode: host
privileged: true
volumes:
  - /opt/wan-redial-monitor/data:/app/data
environment:
  TZ: Asia/Shanghai
```

Keep the compose file aligned with the Docker runtime assumptions rather than leaving example-only values.

- [ ] **Step 5: Re-run the targeted backend test**

Run: `python -m pytest backend/tests/test_api.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add Dockerfile docker-compose.yml backend/src/wan_monitor/app.py backend/tests/test_api.py
git commit -m "feat: harden runtime deployment defaults"
```

### Task 2: Add Formal Version Metadata Across Runtime Surfaces

**Files:**
- Modify: backend version/runtime source files under `backend/src/wan_monitor/`
- Modify: frontend runtime/system display files under `frontend/src/components/system/` and any supporting store/api files
- Test: `backend/tests/test_api.py`
- Test: `frontend/src/App.spec.ts` or the relevant system/runtime tests already present in the repo

- [ ] **Step 1: Write a backend assertion for version exposure**

Add a backend test that checks runtime metadata includes a version field:

```python
def test_runtime_metadata_exposes_version(app_client):
    request, response = app_client.get("/api/system/runtime")
    assert response.status == 200
    assert "version" in response.json
    assert response.json["version"]
```

- [ ] **Step 2: Run the targeted backend test**

Run: `python -m pytest backend/tests/test_api.py -v`
Expected: FAIL if version metadata is not currently surfaced.

- [ ] **Step 3: Introduce a single-source version value**

Add a lightweight backend version source and expose it through runtime metadata. Keep it simple and consistent:

```python
APP_VERSION = os.getenv("WAN_MONITOR_VERSION", "dev")
```

Return that same value from the runtime/system API response, and use it in startup logging if practical.

- [ ] **Step 4: Wire the frontend system page to display the runtime version**

Update the frontend system/runtime display to show the reported version rather than inventing a frontend-only constant:

```ts
runtime.version ?? "unknown"
```

If the runtime payload already flows through a store, extend the existing type and store mapping instead of creating a parallel request path.

- [ ] **Step 5: Add or update frontend coverage if needed**

If an existing system/runtime component test exists, extend it. Otherwise add a light assertion in the most relevant frontend test that version text renders when runtime metadata is present.

Example assertion:

```ts
expect(wrapper.text()).toContain("v0.1.0")
```

- [ ] **Step 6: Run backend and frontend targeted verification**

Run:

```bash
python -m pytest backend/tests/test_api.py -v
npm test -- src/App.spec.ts
```

Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add backend/src/wan_monitor backend/tests/test_api.py frontend/src/components/system frontend/src/App.spec.ts frontend/src/lib frontend/src/stores
git commit -m "feat: expose runtime version metadata"
```

### Task 3: Rewrite Deployment And Release Documentation

**Files:**
- Modify: `README.md`
- Modify: `docker-compose.yml`
- Verify: `Dockerfile`

- [ ] **Step 1: Inspect current deployment docs and manifest together**

Read the current `README.md`, `docker-compose.yml`, and `Dockerfile` side-by-side and note any mismatch in:

- config path
- mounted volume path
- restart policy
- healthcheck expectations
- version tagging guidance

- [ ] **Step 2: Rewrite the README around formal deployment**

Update `README.md` to include:

- OpenWrt deployment prerequisites
- recommended host directory: `/opt/wan-redial-monitor/data`
- hardened `docker run` example
- `docker compose` example
- health verification with `/api/health`
- upgrade steps
- rollback steps
- tagged image/release guidance

Use concrete examples like:

```bash
docker build -t wan-redial-monitor:v0.1.0 .
docker tag wan-redial-monitor:v0.1.0 wan-redial-monitor:latest
```

Keep the release workflow manual but explicit.

- [ ] **Step 3: Align the compose file with the README**

Ensure `docker-compose.yml` reflects the same runtime contract described in the README so operators are not reading two conflicting setups.

- [ ] **Step 4: Static-verify docs against the image contract**

Manually inspect:

- `Dockerfile`
- `docker-compose.yml`
- `README.md`

And confirm these values match exactly:

- config path `/app/data/config.yaml`
- mounted data directory `/app/data`
- host example `/opt/wan-redial-monitor/data`
- health endpoint `/api/health`

- [ ] **Step 5: Commit**

```bash
git add README.md docker-compose.yml Dockerfile
git commit -m "docs: finalize deployment and release guide"
```

### Task 4: Final Verification For Release Hardening

**Files:**
- Verify only: `Dockerfile`
- Verify only: `docker-compose.yml`
- Verify only: `README.md`
- Verify only: backend runtime/version files
- Verify only: frontend runtime/system display files

- [ ] **Step 1: Run backend verification**

Run: `python -m pytest -v`
Expected: PASS

- [ ] **Step 2: Run frontend verification**

Run:

```bash
npm test
npm run typecheck
npm run build
```

Expected: PASS

- [ ] **Step 3: Perform Docker static verification**

Inspect the final `Dockerfile` and `docker-compose.yml` to confirm:

- runtime default config points to `/app/data/config.yaml`
- healthcheck exists
- compose includes restart policy and persistent volume
- version env/tag guidance is reflected in docs

If Docker runtime is unavailable, this step is satisfied by static inspection plus documented commands.

- [ ] **Step 4: Commit any verification-driven fixes**

```bash
git add Dockerfile docker-compose.yml README.md backend frontend
git commit -m "test: verify release hardening"
```
