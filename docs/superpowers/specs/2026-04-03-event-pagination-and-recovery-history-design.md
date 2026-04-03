# Event Pagination And Recovery History Design

## Goal

Add two operator-facing improvements without changing the existing event buffer retention model:

1. Each WAN monitoring card should show the total number of recovery attempts observed within the current event buffer window.
2. The logs page should stop loading the full event buffer in one request and instead load events incrementally with backend pagination and frontend infinite scroll.

The recovery-attempt count must follow the user's clarified rule:

- count all recovery attempts
- count both manual and automatic recovery flows
- count both successful and failed attempts
- scope the count to the currently retained event buffer window

This means the metric is intentionally "historical within the current buffer", not an all-time persisted counter.

## Context

The current application stores recent events in an in-memory event bus whose size is controlled by `global.event_buffer_size`. The frontend currently calls `/api/events` and replaces the whole logs dataset with the full event snapshot. That creates two limitations:

1. WAN cards only expose `consecutive_failures`, which resets after a recovery attempt and does not help operators understand how often a WAN has historically flapped.
2. Large event buffers cause `/api/events` to return too much data at once, making log loading and filtering slower than necessary.

The right boundary is to keep the event buffer as the single source of truth for recent history, then expose:

- paged event reads for the logs UI
- pre-aggregated recovery-attempt counts for the monitoring UI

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

Use Option B.

It solves the performance problem at the correct layer, preserves the current event-buffer-based product model, and gives the monitoring page a consistent "current retained history" metric without introducing permanent storage or a second history system.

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

Load behavior:

- initial logs view load fetches first page only
- scrolling near the bottom requests the next page and appends it
- newly streamed events are inserted at the top

Deduplication:

- events inserted by streaming must not be duplicated if a subsequent page fetch contains the same event
- reuse the existing stable event-key logic to deduplicate by event fingerprint / assigned key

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

Performance expectations:

- first paint should improve because only the first page is rendered
- filtering should operate on the currently loaded set rather than the full retained buffer

### 6. Monitoring Card UI

Add a new detail row to each WAN card:

- label: recovery attempts
- value: `recovery_attempts_in_window`

This should coexist with the existing consecutive-failure counter:

- `consecutive_failures` remains the current "live failure streak"
- `recovery_attempts_in_window` becomes the recent-history stability signal

This distinction is important because one is operationally immediate and the other is historical within the retained event window.

## Components To Change

### Backend

- event bus snapshot readers or API route helpers
  - add newest-first page slicing logic
- `backend/src/wan_monitor/api/routes.py`
  - accept `limit` and `cursor`
  - return paginated event payload
- `backend/src/wan_monitor/api/schemas.py`
  - serialize paginated events response
  - extend WAN status serialization with `recovery_attempts_in_window`
- runtime/status assembly
  - derive per-WAN recovery-attempt counts from the current event buffer snapshot
- backend tests
  - event pagination contract
  - recovery-attempt aggregation in status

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
- `frontend/src/components/WanCard.vue`
  - render the recovery-attempts metric
- `frontend/src/components/logs/LogList.vue`
  - infinite scroll trigger and loading/end states
- tests
  - WAN card renders historical recovery count
  - log list/store load pages incrementally
  - stream updates and page loads do not duplicate items

## Error Handling

### Backend

- invalid `limit` or malformed `cursor` returns `400`
- requests beyond available history return an empty page with `has_more=false`

### Frontend

- initial page load failure keeps current error behavior
- "load more" failure should preserve already loaded events and allow retry on the next scroll attempt

## Testing Strategy

### Backend

- verify `/api/events?limit=...` returns newest-first pages with `next_cursor`
- verify second page returns older events without overlap
- verify `/api/status` includes `recovery_attempts_in_window`
- verify counts only include events inside the current buffer snapshot

### Frontend

- verify WAN card shows both live failure streak and historical recovery-attempt count
- verify logs first load requests only one page
- verify scrolling loads the next page and appends results
- verify streamed events appear at the top without duplicate entries after further pagination

## Non-Goals

- no durable all-time recovery counter
- no database-backed event history
- no server-side filtering/search in this change
- no change to the existing event-buffer retention semantics

## Success Criteria

- operators can see, on each WAN card, how many recovery attempts occurred within the retained event window
- large event buffers no longer require the logs page to fetch and render the full buffer at once
- logs remain live while supporting incremental history browsing
- all history-derived metrics remain consistent with the configured event buffer size
