# OpenWrt System Integration Design

## Goal

Make the system page reflect real OpenWrt runtime information instead of placeholder content by:
- discovering live device interfaces from OpenWrt at runtime
- exposing configuration file metadata and safe maintenance capabilities from the backend
- wiring the frontend to those APIs
- removing the visual overlay artifact that can cover content near the top of the page

## Backend Design

The backend will gain a real interface provider in `backend/src/wan_monitor/device/openwrt.py`. It will try `ubus call network.interface dump` first because that is the most OpenWrt-native source for logical interfaces. If that command is unavailable or returns invalid JSON, it will fall back to `ip -json link show` plus `ip -json addr show` so the UI can still list existing interfaces on systems that do not expose `ubus`.

`create_app()` will use this provider by default instead of a null lambda, while still allowing tests to inject a custom provider. The provider output will continue flowing through the existing reconciliation and serialization path so configured WANs are preserved and newly discovered interfaces are still auto-added.

The API will gain:
- `GET /api/system/config-file` for config path, existence, size, modified time, and content checksum
- `GET /api/system/maintenance` for capability/status discovery
- `POST /api/system/maintenance/<action>` for safe actions supported by the current runtime

The first maintenance actions will be intentionally small and safe:
- `reload-runtime`: reload config from disk and re-apply supervisor state
- `restart-monitoring`: rebuild supervisor tasks from in-memory config
- `create-backup`: write a timestamped copy of the config file next to the active config

These are app-local actions, not privileged OpenWrt system mutations, so they stay within the project’s current trust boundary.

## Frontend Design

The app store will load and retain system runtime metadata, config file metadata, and maintenance capability data. The system page panels will render actual values, show action progress, and only disable buttons when the backend marks a capability unavailable.

The current “API unsupported” copy will remain only as a fallback when a request truly fails, not as the default steady state. The config file panel will render concrete metadata when present.

## Visual Fix

The fixed `body::before` blend layer in `frontend/src/styles.css` will be removed or reduced so it no longer paints a horizontal haze across cards and the sidebar. Ambient decoration will stay inside local containers rather than using one global overlay across the viewport.

## Testing

Backend tests will cover:
- default interface provider discovery from command output
- fallback parsing behavior
- config metadata endpoint
- maintenance capability endpoint and action execution

Frontend tests will cover:
- system panels rendering fetched metadata/capabilities
- action button enabled and loading states
- regression protection for the “unsupported” placeholder only appearing on true failure conditions
