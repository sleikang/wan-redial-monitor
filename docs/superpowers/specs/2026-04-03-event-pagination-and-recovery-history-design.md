# Event Pagination, Recovery History, And Config Compatibility Design

## Goal

Add four operator-facing improvements and one upgrade-safety improvement without changing the existing event buffer retention model:

1. Each WAN monitoring card should show the total number of recovery attempts observed within the current event buffer window.
2. The logs page should stop loading the full event buffer in one request and instead load events incrementally with backend pagination and frontend infinite scroll.
3. Recovery events should carry the full command list used at execution time so operators can see exactly what the app attempted to run.
4. The logs summary should show "currently loaded count / total buffered count" instead of a misleading total that appears to grow while scrolling.
5. Existing config files should be auto-repaired on startup so upgrades remain compatible when new required global fields are introduced.

The recovery-attempt count must follow the user's clarified rule:

- count all recovery attempts
- count both manual and automatic recovery flows
- count both successful and failed attempts
- scope the count to the currently retained event buffer window

This means the metric is intentionally "historical within the current buffer", not an all-time persisted counter.

The config compatibility rule must follow the user's clarified requirement:

- detect old or malformed config structures during startup
- preserve valid existing values when possible
- replace missing or structurally invalid sections with current defaults
- immediately write the normalized config back to disk
- keep only one example YAML file in the repository and test it so future config changes cannot drift from the template

## Context

The current application stores recent events in an in-memory event bus whose size is controlled by `global.event_buffer_size`. The frontend currently calls `/api/events` and replaces the whole logs dataset with the full event snapshot. That creates two limitations:

1. WAN cards only expose `consecutive_failures`, which resets after a recovery attempt and does not help operators understand how often a WAN has historically flapped.
2. Large event buffers cause `/api/events` to return too much data at once, making log loading and filtering slower than necessary.

The recent remote-execution work also introduced new global config sections:

- `global.system_connection`
- `global.tooling`

Those fields exist in code and UI, but older config files and duplicate example YAMLs can now drift out of sync. That creates two more limitations:

1. startup or save flows can fail if the active config lacks the newly required nested object structure
2. maintaining multiple example config files increases the chance that future schema changes update code but forget to update the template users actually copy

The right boundary is to keep the event buffer as the single source of truth for recent history, then expose:

- paged event reads for the logs UI
- pre-aggregated recovery-attempt counts for the monitoring UI
- startup-time config normalization for upgrade safety

## Options Considered

### Option A: Frontend-only paging over full `/api/events`

Keep the backend unchanged, fetch the full event list once, and paginate or infinite-scroll only in the browser.

Pros:

- minimal backend change
- quick to prototype

Cons:

- does not solve the actual payload-size problem
- still loads the full buffer into browser memory
- keeps first-load latency high for large buffers

### Option B: Backend paginated `/api/events` plus frontend infinite scroll

Change `/api/events` to support `limit` and cursor-style paging, and let the logs UI append pages as the user scrolls.

Pros:

- directly addresses slow first-load and oversized payloads
- scales with larger event buffers
- creates a clean reusable API contract

Cons:

- requires store and API client reshaping
- needs careful handling of live stream inserts alongside paged history

### Option C: Persist events in a database

Move recent event history into durable storage and implement true historical analytics.

Pros:

- enables all-time metrics and richer reporting
- no dependency on in-memory buffer retention

Cons:

- significantly larger scope
- adds storage lifecycle, migration, and operational complexity
- not aligned with the current product model

## Recommendation

Use Option B for event history, and pair it with startup-time config normalization plus a single tested example config template.

This solves the performance problem at the correct layer, preserves the current event-buffer-based product model, gives the monitoring page a consistent "current retained history" metric, and keeps upgrades safe without introducing permanent storage or a second history system.

## Design

### 1. Event Buffer Remains The History Boundary

The in-memory event bus and `event_buffer_size` remain authoritative for recent history retention.

No persistent history is introduced in this change. When older events age out of the buffer, they also stop contributing to:

- logs pagination
- WAN recovery-attempt counts

This keeps operator expectations consistent: everything is derived from the same retained event window.

### 2. Recovery Attempt Metric

Add a derived runtime field per WAN:

- `recovery_attempts_in_window`

Definition:

- count events of type `recovery_started`
- require `wan_id` to match the WAN being summarized
- include manual recovery requests and automatic recoveries
- include attempts regardless of eventual success or failure

Why `recovery_started` instead of `recovery_finished`:

- it naturally counts attempts rather than outcomes
- it includes failures and interrupted flows
- it avoids undercounting attempts that fail before completion

Where it is exposed:

- extend `/api/status`
- each WAN status item includes `recovery_attempts_in_window`

Why `/api/status` is the right place:

- WAN cards already render from runtime status-oriented data
- it avoids duplicating event scans in the frontend
- it keeps the monitoring page fast even when logs are not loaded

### 3. `/api/events` Pagination Contract

Change `/api/events` from "always return full snapshot" to a paginated endpoint.

Request query params:

- `limit`: integer, optional, default server-chosen page size
- `cursor`: opaque cursor or numeric offset referencing the next page boundary

Response shape:

- `items`: current page of events
- `next_cursor`: cursor for older events, or `null` when exhausted
- `has_more`: boolean
- `total`: total number of currently buffered events

Ordering:

- newest first
- page 1 returns the newest events
- requesting `next_cursor` returns the next older slice

This ordering matches the logs page and makes infinite scroll natural.

Cursor strategy:

- use a simple offset cursor based on the current newest-first snapshot
- encode it as a string for API flexibility

This is acceptable because the buffer is bounded and ephemeral. We do not need durable cursor stability across process restarts.

### 4. Frontend Logs Data Model

The logs store should shift from "single full list" to "paged history plus live inserts".

State additions:

- `events`: currently loaded paged items
- `eventsNextCursor`
- `eventsHasMore`
- `eventsLoadingInitial`
- `eventsLoadingMore`
- `eventsTotal`

Load behavior:

- initial logs view load fetches first page only
- scrolling near the bottom requests the next page and appends it
- newly streamed events are inserted at the top

Deduplication:

- events inserted by streaming must not be duplicated if a subsequent page fetch contains the same event
- reuse the existing stable event-key logic to deduplicate by event fingerprint and assigned key

Refresh behavior:

- opening the logs page should not force loading the full retained buffer
- stream-driven updates continue to feel live
- if the buffer rolls over and drops old items, already loaded pages may drift from total history; that is acceptable because the history model itself is bounded and rolling

### 5. Infinite Scroll UI Behavior

`LogList` should own scroll detection because it already renders the scroll container.

Behavior:

- render only loaded events
- when the user scrolls near the bottom and `has_more` is true, request the next page
- show a lightweight loading row while older items are being fetched
- show an end-of-history message when no more pages remain
- show a summary based on "loaded count / total buffered count"

Performance expectations:

- first paint should improve because only the first page is rendered
- filtering should operate on the currently loaded set rather than the full retained buffer

Summary semantics:

- `loaded_count` is the number of events currently loaded into the browser list
- `total_buffered_count` is the current `/api/events` `total`
- real-time streamed events may change both values, but the UI should always describe them as "loaded vs currently buffered", not as a cumulative historical total

### 6. Monitoring Card UI

Add a new detail row to each WAN card:

- label: recovery attempts
- value: `recovery_attempts_in_window`

This should coexist with the existing consecutive-failure counter:

- `consecutive_failures` remains the current "live failure streak"
- `recovery_attempts_in_window` becomes the recent-history stability signal

This distinction is important because one is operationally immediate and the other is historical within the retained event window.

### 7. Recovery Events Must Include Executed Commands

Manual recovery events already know the concrete command sequence before execution. Automatic recovery should expose the same data.

Event contract:

- `recovery_started` includes `commands`
- `recovery_finished` includes the same `commands`
- `results` continues to hold per-command stdout/stderr/return-code data

This keeps list and detail views useful even when the recovery action later fails.

### 8. Startup-Time Config Normalization

The config store becomes responsible for upgrade compatibility.

Startup flow:

1. read raw YAML
2. normalize known top-level and nested structures into the current schema shape
3. validate through `AppConfig.from_dict`
4. if normalization changed the file content, write the normalized config back to disk before the app continues

Normalization rules:

- preserve valid scalar and enum values that still satisfy the current schema
- insert current defaults for missing fields
- if a section that must be a mapping is `null`, a list, or another scalar, replace it with the default mapping for that section
- cover at minimum `global`, `global.system_connection`, `global.system_connection.ssh`, and `global.tooling`

This is intentionally not a generic migration framework. It is a deterministic schema-shape repair pass for the current YAML model.

### 9. Single Example Config Template

The repository should keep exactly one `config.example.yaml`.

Implications:

- remove the duplicate example config file
- update Docker/bootstrap logic so runtime initialization only depends on the single template source or on code-generated defaults
- add tests that fail when the template goes out of sync with the current schema

## Components To Change

### Backend

- event bus snapshot readers or API route helpers
  - add newest-first page slicing logic
- config loading
  - normalize malformed or outdated config structure before validation
  - write repaired config back to disk when needed
- recovery event publishing
  - include concrete `commands` for automatic and manual recovery flows
- `backend/src/wan_monitor/api/routes.py`
  - accept `limit` and `cursor`
  - return paginated event payload
- `backend/src/wan_monitor/api/schemas.py`
  - serialize paginated events response
  - extend WAN status serialization with `recovery_attempts_in_window`
- `backend/src/wan_monitor/config/store.py`
  - normalize and persist repaired config data
- `backend/src/wan_monitor/config/models.py`
  - expose reusable default/global normalization helpers when needed
- `backend/config/config.example.yaml`
  - keep one canonical example file only

### Frontend

- `frontend/src/types.ts`
  - add paginated event response types
  - add `recovery_attempts_in_window` to WAN status/runtime shape
- API client
  - paginated `fetchEvents`
- app/logs store
  - page loading state
  - cursor management
  - deduplicated append/prepend behavior
  - accurate loaded-vs-buffered counters
- `frontend/src/components/WanCard.vue`
  - render the recovery-attempts metric
- `frontend/src/components/logs/LogList.vue`
  - infinite scroll trigger, loading/end states, and loaded-vs-buffered summary
- log detail rendering
  - show full recovery command sequences when present
- tests
  - WAN card renders historical recovery count
  - log list/store load pages incrementally
  - stream updates and page loads do not duplicate items
  - logs summary shows loaded vs buffered totals

## Error Handling

### Backend

- invalid `limit` or malformed `cursor` returns `400`
- requests beyond available history return an empty page with `has_more=false`
- malformed config sections are repaired when possible; if unrecoverable values still violate the schema after normalization, startup should fail loudly

### Frontend

- initial page load failure keeps current error behavior
- "load more" failure should preserve already loaded events and allow retry on the next scroll attempt
- recovery command display should degrade gracefully when older events do not contain command data

## Testing Strategy

### Backend

- verify `/api/events?limit=...` returns newest-first pages with `next_cursor`
- verify second page returns older events without overlap
- verify `/api/status` includes `recovery_attempts_in_window`
- verify counts only include events inside the current buffer snapshot
- verify startup config normalization repairs old or malformed config sections and writes them back
- verify the single example config file loads with the current schema
- verify example-config tests fail if required global sections are missing
- verify both automatic and manual recovery events include `commands`

### Frontend

- verify WAN card shows both live failure streak and historical recovery-attempt count
- verify logs first load requests only one page
- verify scrolling loads the next page and appends results
- verify streamed events appear at the top without duplicate entries after further pagination
- verify the logs summary shows loaded count and buffered total count
- verify recovery event details can render the full command list
- verify global settings save sends a valid full config object

## Non-Goals

- no durable all-time recovery counter
- no database-backed event history
- no server-side filtering/search in this change
- no change to the existing event-buffer retention semantics
- no support for preserving structurally invalid config sections beyond replacing them with current defaults

## Success Criteria

- operators can see, on each WAN card, how many recovery attempts occurred within the retained event window
- large event buffers no longer require the logs page to fetch and render the full buffer at once
- logs remain live while supporting incremental history browsing
- all history-derived metrics remain consistent with the configured event buffer size
- operators can inspect the exact command sequence used for each recovery attempt from the event log
- upgrades do not require manual edits for missing `system_connection` or `tooling` config sections
- the repository has a single tested example config file that stays aligned with the schema
