# Auto-Discovered WAN Management Design

## Goal

Shift WAN management from demo-first manual text entry to device-driven discovery:

- automatically load the device's current network interfaces into the monitor configuration
- keep existing user-configured WAN entries unchanged
- mark newly discovered interfaces as available but not monitored by default
- allow users to enable monitoring manually per WAN
- allow WAN creation and editing by choosing from all currently discovered device interfaces, including non-standard names

## Current Problems

- first-run configuration is not driven by the actual device interface inventory
- `interface_name` is free text, which makes typo-driven misconfiguration easy
- interface discovery only supports WAN-like names, which breaks devices with non-standard naming
- the UI treats configured WANs and discovered interfaces as loosely related data instead of a single operator workflow

## Confirmed Product Rules

- existing user WAN configuration must be preserved
- newly discovered but unconfigured interfaces should be added without overriding existing entries
- monitoring remains opt-in through the existing `enabled` flag
- users must be able to add WAN entries for any currently discovered device interface
- interface selection must support all discovered interfaces, not only names matching `wan*`

## Architecture

### 1. Device Interface Discovery

Add a backend discovery layer that returns all currently available network interfaces from the device runtime rather than filtering to WAN-like names.

Responsibilities:

- query device runtime for interface inventory
- normalize each interface into a stable shape suitable for API and UI use
- expose enough metadata for display and selection

Proposed normalized interface payload:

```json
{
  "interface_name": "eth1.2",
  "device": "eth1.2",
  "proto": "dhcp",
  "up": true,
  "ipv4": ["192.0.2.10"],
  "ipv6": [],
  "source": "runtime"
}
```

The exact runtime command can vary by environment, but the implementation should be isolated behind one provider so the rest of the app stays command-agnostic.

### 2. Config Auto-Reconciliation

When the app loads configuration, it should reconcile current config with discovered device interfaces.

Rules:

- keep all existing configured WANs as-is
- if a discovered interface is not present in config, append a new WAN entry for it
- auto-added WAN entries default to `enabled=false`
- auto-added WAN entries get safe default monitoring values and recovery settings
- configured WANs whose interfaces are no longer present remain in config and are flagged as missing in runtime metadata

This makes startup non-destructive and convergent:

- first run creates entries from actual device interfaces
- later runs add only newly discovered interfaces
- user edits are retained

### 3. WAN Defaults For Auto-Added Entries

Auto-added WAN entries should be valid immediately but inactive until enabled.

Recommended defaults:

- `id`: deterministic from interface name, with collision handling if needed
- `display_name`: interface name
- `interface_name`: discovered interface name
- `enabled`: `false`
- `check_interval_seconds`: current app default
- `failure_threshold`: current app default
- `cooldown_seconds`: current app default
- `checks`: a minimal default check set consistent with the current product
- `recovery`: default recovery strategy consistent with current product

Defaults should come from one backend helper so startup reconciliation and manual add both produce the same baseline config.

### 4. API Changes

#### `GET /api/system/interfaces`

Return all discovered interfaces, not just WAN-like names.

Add metadata to support UI selection and status:

- interface name
- operational state
- addresses
- optional protocol/device information
- whether the interface is already configured by a WAN entry

#### `GET /api/config`

Return reconciled config after missing interfaces have been auto-added.

#### Runtime/Status Metadata

Augment runtime data so the UI can distinguish:

- configured and present
- configured but missing on device
- discovered but not monitored

This can be done either by expanding status payloads or by enriching system interface payloads with config linkage.

## Frontend Design

### 1. Settings Experience

The settings view should show discovered interfaces and configured WANs as one management flow.

Expected behavior:

- auto-added interfaces appear in the WAN list immediately
- they are visibly disabled until the user turns on monitoring
- configured-but-missing interfaces are visually flagged

### 2. WAN Editor

Replace the free-text `interface_name` input with a device interface selector.

Behavior:

- options come from `GET /api/system/interfaces`
- all discovered interfaces are selectable
- current value remains visible even if the interface is now missing
- editing an existing WAN preserves all other fields when interface selection changes

### 3. Add WAN Flow

Support manual WAN creation for any discovered interface.

Recommended behavior:

- "Add WAN" opens the same editor drawer
- interface selection is required
- if the selected interface already has a WAN entry, prevent accidental duplicate creation with a clear validation error
- new WAN entries inherit the same backend defaults used by auto-reconciliation, then allow user edits before save

## Data Model Changes

Current `WanConfig` can keep `enabled` as the monitoring switch. No new persisted "monitoring mode" field is required.

Potential additions:

- transient runtime field for `interface_present`
- transient runtime field for `auto_discovered`

These should remain derived runtime/UI metadata unless there is a concrete need to persist them.

## Error Handling

- if runtime interface discovery fails, preserve existing WAN config and surface empty-or-stale discovery data with an error indicator
- reconciliation must never delete config due to transient runtime failures
- duplicate interface mapping should be blocked during manual creation
- missing interfaces should not block save unless the user selects an invalid interface for a new WAN

## Testing

### Backend

- discovery returns all interfaces, including non-standard names
- reconciliation preserves existing WANs
- reconciliation auto-adds newly discovered interfaces as `enabled=false`
- reconciliation does not delete configured WANs when interfaces disappear
- manual add validates duplicate interface selection

### Frontend

- WAN editor uses discovered interface options instead of free text
- add flow supports all discovered interface names
- disabled auto-added WANs render correctly
- missing configured interfaces are flagged without breaking editing

## Recommended Implementation Approach

1. add backend interface discovery abstraction and expand `/api/system/interfaces`
2. add config reconciliation helper that appends missing discovered interfaces
3. surface runtime linkage metadata for configured/present/missing states
4. replace frontend free-text interface input with a selector backed by discovered interfaces
5. add manual WAN creation flow with duplicate protection
6. update tests and docs

## Tradeoffs

### Why preserve existing config

This avoids destructive upgrades and respects operator intent. It also matches the confirmed requirement to supplement, not replace, configured WAN entries.

### Why keep `enabled` as the opt-in switch

This avoids a new persistence concept and fits the user's requested behavior directly.

### Why use all discovered interfaces instead of WAN-name heuristics

The requirement explicitly allows non-standard naming. Device truth is more reliable than regex naming guesses.
