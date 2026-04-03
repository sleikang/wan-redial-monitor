# Remote OpenWrt Execution Design

## Summary

This design adds a configurable system connection layer so the monitor can run all OpenWrt operations either directly on the host or remotely over SSH. It also introduces explicit tool selection for interface discovery, health checks, and recovery commands, and requires WAN checks to bind to the selected WAN interface so multi-WAN monitoring remains meaningful.

The goal is to stop mixing runtime environments. In `host` mode, the backend executes local system commands. In `ssh` mode, interface discovery, IP refresh, ping, HTTP checks, and recovery commands all execute on the remote OpenWrt device through one SSH transport. This ensures the status shown in the dashboard matches the network path and tools actually used by the monitored WAN.

## Problem Statement

The current implementation still has three structural problems:

1. Recovery commands such as `ifdown` and `ifup` depend on whatever tools exist inside the container image, which is not equivalent to running on the real OpenWrt system.
2. Interface and IP refresh can lag behind reality because not every runtime action triggers an immediate authoritative refresh from the target system.
3. Multi-WAN checks are not meaningful unless `ping` and `http` are explicitly tied to the configured WAN interface or source address.

The user also needs operational flexibility because OpenWrt devices do not all expose the same command set. Some devices are best managed with `ubus`, some with `ifstatus` and `ifup/ifdown`, and some require `wget`, `curl`, or `uclient-fetch` for HTTP checks.

## Goals

- Add a global system connection mode: `host` or `ssh`.
- Support SSH authentication using either password or private key, with optional key passphrase.
- Run all OpenWrt interactions through one execution layer.
- When `ssh` mode is selected, execute every OpenWrt interaction remotely.
- Allow the user to choose which tool family is used for discovery, checks, and recovery operations.
- Ensure ping and HTTP checks bind to the selected WAN interface or source identity.
- Refresh WAN runtime state immediately after recovery or other disruptive network actions.
- Surface clear diagnostics when a selected tool is not available or cannot bind to the requested interface.

## Non-Goals

- Supporting non-OpenWrt remote systems in this iteration.
- Building a general plugin system for arbitrary connection providers.
- Implementing background secret storage outside the existing config system in this iteration.
- Automatically guessing the best tool chain without user visibility.

## User Experience

### Global Settings

The global settings view gains a new system execution section.

Fields:
- Connection mode: `Host` or `SSH`
- SSH host
- SSH port
- SSH username
- SSH authentication type: `Password` or `Private key`
- SSH password
- SSH private key
- SSH key passphrase
- Interface discovery tool: `ubus`, `ifstatus`, or `ip`
- Ping tool: `ping`
- HTTP tool: `uclient-fetch`, `wget`, or `curl`
- Interface restart tool: `ifupdown` or `ubus`
- Redial tool: `ifupdown` or `ubus`

Behavior:
- Host-only fields stay hidden when `host` mode is selected.
- Password and private key inputs are mutually exclusive based on auth type.
- Tool selectors only show supported values for that operation.
- Saving invalid combinations is blocked with actionable validation errors.

### WAN Checks

Each WAN check shows which interface it is bound to. The interface binding is not optional in practice because the WAN itself already defines the target interface. For this iteration, the binding remains implicit from `wan.interface_name`, but all generated commands must use it.

If the selected tool cannot bind to the interface in the current mode, the check fails explicitly with a translated diagnostic event instead of silently falling back to an unbound network path.

### Runtime Feedback

System diagnostics show:
- Current connection mode
- Current auth mode in SSH mode
- Selected tools per operation
- Whether each chosen tool is available
- Which transport handled the last interface discovery and refresh

Recovery and post-recovery status should become easier to understand because events will indicate both the selected tool chain and the transport path used to run the command.

## Architecture

### Execution Layer

Introduce a backend execution abstraction:

- `SystemExecutor`
- `HostExecutor`
- `SshExecutor`

Responsibilities:
- Execute commands with stdout/stderr capture
- Enforce command timeout rules
- Return structured results
- Keep transport concerns out of device discovery, checks, and recovery logic

`HostExecutor`:
- Runs commands with local subprocess execution
- Used when connection mode is `host`

`SshExecutor`:
- Connects to the configured OpenWrt target over SSH
- Executes all OpenWrt commands remotely
- Supports password auth and key auth
- Applies timeout and output capture consistently

### Tooling Layer

Introduce an operation-to-tool mapping in global config.

Operations:
- Interface discovery
- Managed WAN discovery
- Ping checks
- HTTP checks
- Interface restart
- Redial

The implementation should generate commands from a selected tool strategy rather than directly calling hard-coded commands from unrelated modules.

Examples:
- Discovery via `ubus`: `ubus call network.interface dump`
- Discovery via `ifstatus`: query logical interface status one at a time, starting with `wan`
- Discovery via `ip`: `ip -json link show`, `ip -json addr show`, `ip -json route show default`
- Restart via `ifupdown`: `ifdown <iface>` then `ifup <iface>`
- Restart via `ubus`: use OpenWrt network reload or interface-level ubus actions if available
- HTTP via `uclient-fetch`, `wget`, or `curl`, with interface/source binding arguments when supported

### Check Binding

Ping and HTTP checks must use the configured WAN interface.

Rules:
- In `host` mode, bind via interface-aware flags if the selected tool supports them.
- In `ssh` mode, bind on the remote OpenWrt system using that interface or source IP.
- If the selected tool cannot bind to an interface, return a check failure with a clear translated reason code such as `monitor.check.tool.unsupported_binding`.

### Runtime State Refresh

Any operation that may change WAN state should trigger a targeted refresh:
- Recovery finished
- Manual recovery triggered
- System maintenance reload
- Monitor restart if it replaces worker state

The refresh path should re-read:
- Logical WAN snapshot
- Interface discovery snapshot
- Current WAN IP
- Failure and last-result state from worker runtime

This refresh should update both the API snapshot and the next SSE-visible dashboard state.

## Data Model Changes

### Global Config

Add a nested global section such as:

- `system_connection.mode`
- `system_connection.ssh.host`
- `system_connection.ssh.port`
- `system_connection.ssh.username`
- `system_connection.ssh.auth_type`
- `system_connection.ssh.password`
- `system_connection.ssh.private_key`
- `system_connection.ssh.passphrase`
- `tooling.interface_discovery`
- `tooling.ping`
- `tooling.http`
- `tooling.restart_interface`
- `tooling.redial`

Defaults:
- mode: `host`
- discovery: `ip`
- ping: `ping`
- http: `uclient-fetch` if available, otherwise `wget`, otherwise `curl`
- restart/redial: `ifupdown`

Validation:
- SSH host and username required in SSH mode
- Password required for password auth
- Private key required for key auth
- Port must be a valid positive integer
- Tool choice must be one of the allowed values for each operation

### Runtime API

Extend system runtime and interfaces responses with:
- active connection mode
- active tool mapping
- transport/tool availability diagnostics
- refresh source metadata

## Error Handling

New failure classes should be explicit and translated:
- SSH authentication failure
- SSH connection timeout
- Selected tool not found
- Selected tool does not support interface binding
- Recovery tool command failed
- Discovery tool command failed
- HTTP tool returned unsupported output shape

The UI should surface these in:
- toasts for save/validation failures
- system diagnostics for environment issues
- event logs for runtime execution failures

## Security Considerations

- SSH credentials must never be emitted into logs or events.
- Passwords and private keys must be redacted in diagnostics and API responses after save.
- The config file may still store these values in this iteration, but API serializers should not echo secrets back to the frontend in plain text after initial submission.
- Follow-up work can move credentials to a safer storage backend if needed.

## Testing Strategy

### Backend

Add tests for:
- Config validation for host and SSH modes
- SSH password and key configuration parsing
- Executor behavior with mocked command runners
- Tool command generation per selected tool
- Ping binding and HTTP binding command construction
- Runtime refresh after recovery
- API serialization of connection and tooling metadata
- Secret redaction in API responses

### Frontend

Add tests for:
- Global settings connection-mode form
- SSH auth mode switching
- Tool selectors and validation
- No-secret echo behavior after load/save
- Diagnostics rendering for selected transport and tools

## Rollout Plan

1. Add configuration model and API support for connection mode and tooling.
2. Introduce executors and refactor discovery/check/recovery code to use them.
3. Bind ping and HTTP to the configured WAN interface.
4. Add targeted runtime refresh after disruptive operations.
5. Add frontend settings and diagnostics views.
6. Verify host mode compatibility, then verify SSH mode end-to-end.

## Recommendation

Implement this as a focused extension of the current architecture rather than a full provider framework rewrite. A single executor abstraction plus per-operation tool selection is enough to solve the user's immediate issues while keeping the codebase understandable and testable.
