# Release Hardening And Formal Deployment Design

## Context

The project is functionally close to release-ready, but deployment and release mechanics are still closer to a development package than a stable OpenWrt-targeted product:

- the container still defaults to an example config path
- Docker runtime guidance is minimal and not hardened for long-lived service use
- versioning and release tagging are not defined as a formal workflow
- upgrade and rollback guidance is not yet documented as an operational process

The goal of this design is to move the project from “works in development” to “stable enough to deploy and publish as a formal release.”

## Goals

- define a production-ready runtime layout for OpenWrt Docker deployments
- make configuration persistent across upgrades with a stable container path
- expose application version information in a formal, user-visible way
- define a repeatable release workflow with image tagging, upgrade, and rollback guidance
- improve deployment docs so the project can be installed and operated without reverse-engineering defaults

## Non-Goals

- no rewrite of the monitoring engine
- no change to YAML schema semantics beyond location/default-path handling
- no full CI/CD platform integration in this increment
- no registry-specific automation requirement

## Approaches

### Option 1: Runtime Hardening Plus Lightweight Formal Release Process

Harden the container, define a stable runtime data path, add version metadata, and document a formal manual release workflow with tagged images.

Pros:

- addresses real deployment risk now
- keeps the project simple enough for self-hosted OpenWrt workflows
- enables repeatable upgrades and rollbacks without requiring a cloud CI system

Cons:

- release steps are still manual, though formalized

Recommended.

### Option 2: Runtime Hardening Only

Only improve deployment defaults and service stability, without adding a versioned release model.

Pros:

- smallest implementation

Cons:

- still leaves releases informal and harder to track or roll back

### Option 3: Full Automated Release Pipeline

Add runtime hardening plus CI-based multi-arch publishing and release automation.

Pros:

- strongest long-term workflow

Cons:

- more scope than needed for the current stage
- introduces infrastructure assumptions not required for local/OpenWrt users

## Design

### 1. Production Runtime Layout

The container should stop using the bundled example config as the operational default. Instead, runtime data should live in a dedicated persistent directory:

- container data directory: `/app/data`
- production config path: `/app/data/config.yaml`
- bundled example config remains in the image as reference only

This gives upgrades a clear boundary:

- image contents are replaceable
- mounted data remains persistent

Recommended host-side example:

- `/opt/wan-redial-monitor/data:/app/data`

### 2. Container Hardening

The image and recommended deployment should behave like a durable service:

- `host` networking remains the expected mode
- `privileged: true` remains documented because interface recovery touches host networking
- add Docker healthcheck using `/api/health`
- recommend restart policy such as `unless-stopped`
- add timezone environment support (for example `TZ=Asia/Shanghai`)

The Docker and Compose examples should reflect this hardened service posture by default rather than leaving operators to infer it.

### 3. Version Metadata

The application should expose a formal version string in runtime-facing surfaces:

- backend API response for system/runtime metadata
- optional startup log output
- frontend system page display

Version data should come from a single source of truth and be injectable at build time or package time. The exact mechanism can be lightweight, such as:

- package version metadata
- environment variable baked into the image
- a small version module/file generated or maintained in source

The important requirement is consistency between:

- image tag
- backend-reported version
- frontend-displayed version

### 4. Image Tagging And Release Semantics

Formal release guidance should define:

- stable version tags like `v0.1.0`
- optional floating tag `latest` for the newest stable release
- supported architecture expectations, primarily `amd64` and `arm64`
- how to build a tagged image locally
- how to verify the running container is on the expected version

The design intentionally does not require automated registry publishing in this phase. Manual tagging and distribution are acceptable as long as the process is explicit and repeatable.

### 5. Upgrade And Rollback Model

Documentation should define an operational upgrade flow:

1. back up `/app/data/config.yaml`
2. pull or load the new versioned image
3. recreate the container with the same mounted data directory
4. verify `/api/health`
5. verify the UI/system page reports the new version

Rollback should be equally explicit:

1. stop the current container
2. run the previous version tag
3. reuse the same mounted data directory
4. verify health and runtime version

This is enough to make releases operationally safe even without orchestration tooling.

### 6. Documentation Deliverables

The README and deployment assets should be rewritten around a formal deployment model:

- quick start for OpenWrt Docker deployment
- recommended directory layout
- `docker run` example
- `docker compose` example
- health verification
- upgrade steps
- rollback steps
- release tagging guidance

If the repo already includes a compose file, it should be updated to match the new defaults instead of leaving docs and deployment manifests divergent.

## Files Likely Affected

- `Dockerfile`
- `docker-compose.yml`
- `README.md`
- backend application version/config bootstrap files
- frontend system/runtime display components

## Testing And Verification

- backend tests for runtime/version metadata if added at the API layer
- frontend tests if runtime version display changes existing views
- Docker-related verification through static inspection where Docker runtime is unavailable
- final local frontend/backend test suite verification

## Success Criteria

- the container defaults to a persistent production config path
- the recommended deployment manifest is stable enough for long-running OpenWrt use
- version information is visible and consistent across runtime surfaces
- release, upgrade, and rollback steps are documented clearly
- the project can be handed to another operator without hidden deployment assumptions
