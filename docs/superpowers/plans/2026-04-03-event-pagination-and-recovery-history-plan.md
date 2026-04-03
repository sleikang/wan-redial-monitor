# Event Pagination And Recovery History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add buffered recovery-attempt history to WAN cards and replace full-buffer event loading with paginated `/api/events` plus frontend infinite scroll.

**Architecture:** Keep the in-memory event buffer as the single recent-history source, derive per-WAN recovery-attempt counts from buffered `recovery_started` events, and expose them through `/api/status`. Change `/api/events` to newest-first cursor pagination, then reshape the frontend logs flow to load and append pages while still prepending live stream events without duplication.

**Tech Stack:** Python 3.12, Sanic, Pinia, Vue 3, TypeScript, Vitest, pytest.

---

## File Map

### Backend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
  Add `limit` / `cursor` handling on `/api/events`.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
  Add paginated event serialization and recovery-attempt aggregation into WAN status payloads.

### Backend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`
  Cover paginated event reads and status-level recovery-attempt counts.

### Frontend files to modify
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
  Add paginated event response types and `recovery_attempts_in_window`.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
  Add paginated `fetchEvents`.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
  Store paged history state, cursor state, append/prepend logic, and status-derived recovery counts.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/logs.ts`
  Point log views at paged event state and keep filters working.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/WanCard.vue`
  Render `recovery_attempts_in_window`.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
  Add infinite scroll and load-more states.
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`

### Frontend tests
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`
- Create or Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/__tests__/LogList.spec.ts`

---

### Task 1: Add Backend Event Pagination

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/routes.py`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`

- [ ] **Step 1: Write the failing pagination tests**

```python
def test_events_endpoint_returns_paginated_slice(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "event-1"},
        {"type": "event-2"},
        {"type": "event-3"},
    ]

    request, response = SanicTestClient(app).get("/api/events?limit=2")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "event-3"}, {"type": "event-2"}]
    assert response.json["has_more"] is True
    assert response.json["next_cursor"] == "2"
    assert response.json["total"] == 3


def test_events_endpoint_returns_next_page_with_cursor(tmp_path: Path):
    app = _create_empty_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "event-1"},
        {"type": "event-2"},
        {"type": "event-3"},
    ]

    request, response = SanicTestClient(app).get("/api/events?limit=2&cursor=2")

    assert response.status_code == 200
    assert response.json["items"] == [{"type": "event-1"}]
    assert response.json["has_more"] is False
    assert response.json["next_cursor"] is None
    assert response.json["total"] == 3
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "paginated_slice or next_page_with_cursor" -q`
Expected: FAIL because `/api/events` still returns only `{"items": ...}` without pagination.

- [ ] **Step 3: Implement paginated event serialization and route parsing**

```python
def serialize_paginated_events(
    events: Iterable[Mapping[str, Any]],
    *,
    cursor: int,
    limit: int,
) -> dict[str, Any]:
    ordered = [dict(event) for event in events][::-1]
    page = ordered[cursor:cursor + limit]
    next_cursor = cursor + limit
    has_more = next_cursor < len(ordered)
    return {
        "items": page,
        "next_cursor": str(next_cursor) if has_more else None,
        "has_more": has_more,
        "total": len(ordered),
    }
```

```python
@blueprint.get("/events")
async def get_events(request: Request):
    event_bus = request.app.ctx.event_bus
    raw_limit = request.args.get("limit")
    raw_cursor = request.args.get("cursor")
    try:
        limit = int(raw_limit) if raw_limit is not None else 50
        cursor = int(raw_cursor) if raw_cursor is not None else 0
    except ValueError:
        return error_response(request, status=400, code="request.invalid_query")
    if limit <= 0 or cursor < 0:
        return error_response(request, status=400, code="request.invalid_query")
    return json(serialize_paginated_events(event_bus.snapshot(), cursor=cursor, limit=limit))
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "paginated_slice or next_page_with_cursor" -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py backend/tests/test_api.py
git commit -m "feat: paginate buffered event history"
```

### Task 2: Add Recovery Attempt Counts To Status

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/backend/src/wan_monitor/api/schemas.py`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/backend/tests/test_api.py`

- [ ] **Step 1: Write the failing recovery-count status test**

```python
def test_status_includes_recovery_attempts_in_window(tmp_path: Path):
    app = _create_sample_config_app(tmp_path)
    app.ctx.event_bus.events = [
        {"type": "recovery_started", "wan_id": "wan-main", "ok": True},
        {"type": "recovery_started", "wan_id": "wan-main", "ok": False},
        {"type": "recovery_started", "wan_id": "wan-backup", "ok": True},
    ]

    request, response = SanicTestClient(app).get("/api/status")

    assert response.status_code == 200
    assert response.json["wans"][0]["recovery_attempts_in_window"] == 2
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "recovery_attempts_in_window" -q`
Expected: FAIL because WAN status payload does not include the new field.

- [ ] **Step 3: Implement recovery-attempt aggregation from the current buffer**

```python
def build_recovery_attempt_counts(events: Iterable[Mapping[str, Any]]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for event in events:
        if event.get("type") != "recovery_started":
            continue
        wan_id = event.get("wan_id")
        if not isinstance(wan_id, str):
            continue
        counts[wan_id] = counts.get(wan_id, 0) + 1
    return counts
```

```python
def serialize_status(..., buffered_events: Iterable[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    recovery_attempt_counts = build_recovery_attempt_counts(buffered_events or [])
    return {
        "running_wan_ids": sorted(running_wan_ids),
        "wans": [
            serialize_wan_status(
                wan,
                ...,
                recovery_attempts_in_window=recovery_attempt_counts.get(wan.id, 0),
            )
            for wan in config.wans
        ],
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest tests/test_api.py -k "recovery_attempts_in_window" -q`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/wan_monitor/api/schemas.py backend/src/wan_monitor/api/routes.py backend/tests/test_api.py
git commit -m "feat: expose buffered recovery attempt counts"
```

### Task 3: Add Frontend Types And API Paging Contract

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/lib/api.ts`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing typed API test**

```typescript
test("loadEventsPage requests paginated events", async () => {
  const store = useAppStore();
  api.fetchEvents.mockResolvedValue({
    items: [{ type: "recovery_started", wan_id: "wan-main" }],
    next_cursor: "1",
    has_more: true,
    total: 3,
  });

  await store.loadEventsPage();

  expect(api.fetchEvents).toHaveBeenCalledWith({ limit: 50, cursor: null });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: FAIL because `fetchEvents` does not accept paging args and the store has no paged load action.

- [ ] **Step 3: Implement paginated event types and API client**

```typescript
export interface PaginatedEventsResponse {
  items: WanEvent[];
  next_cursor: string | null;
  has_more: boolean;
  total: number;
}
```

```typescript
export function fetchEvents(params: { limit?: number; cursor?: string | null } = {}) {
  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.cursor) search.set("cursor", params.cursor);
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  return requestJson<PaginatedEventsResponse>(`/events${suffix}`);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: PASS for the new paged-event contract once the store action exists in later tasks.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/types.ts frontend/src/lib/api.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: add paginated events api contract"
```

### Task 4: Reshape App Store Event Loading

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/app.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/logs.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/stores/__tests__/app.spec.ts`

- [ ] **Step 1: Write the failing app-store paging tests**

```typescript
test("loadEventsPage stores cursor and appends older events", async () => {
  const store = useAppStore();
  api.fetchEvents
    .mockResolvedValueOnce({
      items: [{ type: "event-new" }, { type: "event-middle" }],
      next_cursor: "2",
      has_more: true,
      total: 3,
    })
    .mockResolvedValueOnce({
      items: [{ type: "event-old" }],
      next_cursor: null,
      has_more: false,
      total: 3,
    });

  await store.loadEventsPage();
  await store.loadMoreEvents();

  expect(store.events.map((event) => event.type)).toEqual(["event-new", "event-middle", "event-old"]);
  expect(store.eventsHasMore).toBe(false);
});


test("receiveStreamEvent prepends a live event without duplicating later pages", async () => {
  const store = useAppStore();
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-middle" }],
    next_cursor: "1",
    has_more: true,
    total: 2,
  });

  await store.loadEventsPage();
  store.receiveStreamEvent({ type: "recovery_started", wan_id: "wan-main" });

  expect(store.events[0]?.type).toBe("recovery_started");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: FAIL because the store still assumes one-shot full event replacement.

- [ ] **Step 3: Implement paged event state and deduplicated append/prepend logic**

```typescript
state: () => ({
  ...,
  events: [] as WanEvent[],
  eventsNextCursor: null as string | null,
  eventsHasMore: false,
  eventsLoadingInitial: false,
  eventsLoadingMore: false,
})
```

```typescript
async loadEventsPage(cursor: string | null = null) {
  const response = await fetchEvents({ limit: 50, cursor });
  const nextEvents = cursor
    ? mergePagedEvents(this.events, response.items)
    : assignEventKeys([], response.items);
  this.events = nextEvents;
  this.eventsNextCursor = response.next_cursor;
  this.eventsHasMore = response.has_more;
}
```

```typescript
receiveStreamEvent(event: WanEvent) {
  const nextEvent = assignEventKeys(this.events, [event])[0];
  this.events = dedupeNewestFirst([nextEvent, ...this.events]).slice(0, this.global.event_buffer_size);
  ...
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/stores/__tests__/app.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/stores/app.ts frontend/src/stores/logs.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: load event history incrementally in the app store"
```

### Task 5: Show Recovery Attempt Count On WAN Cards

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/WanCard.vue`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/types.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/en-US.ts`
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/i18n/messages/zh-CN.ts`
- Test: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/__tests__/WanCard.spec.ts`

- [ ] **Step 1: Write the failing WAN card test**

```typescript
test("shows recovery attempts in the current buffer window", () => {
  const wrapper = mount(WanCard, {
    props: {
      wan: {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [],
        recovery: { type: "redial", delay_seconds: 3 },
        consecutive_failures: 0,
        recovery_attempts_in_window: 12,
        running: true,
      },
    },
  });

  expect(wrapper.text()).toContain("12");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/components/__tests__/WanCard.spec.ts`
Expected: FAIL because the card does not render the new field.

- [ ] **Step 3: Render the new metric and add localized labels**

```vue
<div>
  <dt>{{ t(resolvedLocale, "wan.card.recoveryAttempts") }}</dt>
  <dd>{{ wan.recovery_attempts_in_window ?? 0 }}</dd>
</div>
```

```typescript
export interface WanRuntimeState {
  ...
  recovery_attempts_in_window?: number;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/components/__tests__/WanCard.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/WanCard.vue frontend/src/types.ts frontend/src/i18n/messages/en-US.ts frontend/src/i18n/messages/zh-CN.ts frontend/src/components/__tests__/WanCard.spec.ts
git commit -m "feat: show buffered recovery attempts on wan cards"
```

### Task 6: Add Infinite Scroll To Log List

**Files:**
- Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/LogList.vue`
- Create or Modify: `C:/Users/sleik/Documents/wan-redial-monitor/frontend/src/components/logs/__tests__/LogList.spec.ts`

- [ ] **Step 1: Write the failing infinite-scroll test**

```typescript
test("requests the next event page when the list is scrolled near the bottom", async () => {
  const appStore = useAppStore();
  appStore.eventsHasMore = true;
  appStore.eventsLoadingMore = false;
  appStore.loadMoreEvents = vi.fn().mockResolvedValue(undefined);

  const wrapper = mount(LogList, { global: { plugins: [createPinia()] } });
  const container = wrapper.get(".log-list__items").element as HTMLElement;
  Object.defineProperties(container, {
    scrollTop: { value: 400, configurable: true },
    clientHeight: { value: 200, configurable: true },
    scrollHeight: { value: 620, configurable: true },
  });

  await wrapper.get(".log-list__items").trigger("scroll");

  expect(appStore.loadMoreEvents).toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend; npm test -- src/components/logs/__tests__/LogList.spec.ts`
Expected: FAIL because the list does not observe scroll position or load more pages.

- [ ] **Step 3: Implement scroll threshold loading and footer states**

```vue
<ul v-else class="log-list__items" @scroll="onScroll">
  ...
</ul>
<p v-if="eventsLoadingMore" class="log-list__footer">{{ t(resolvedLocale, "logs.list.loadingMore") }}</p>
<p v-else-if="!eventsHasMore && filteredEvents.length > 0" class="log-list__footer">{{ t(resolvedLocale, "logs.list.end") }}</p>
```

```typescript
function onScroll(event: Event) {
  const element = event.target as HTMLElement;
  const distanceToBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
  if (distanceToBottom < 96 && appStore.eventsHasMore && !appStore.eventsLoadingMore) {
    void appStore.loadMoreEvents();
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend; npm test -- src/components/logs/__tests__/LogList.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/logs/LogList.vue frontend/src/components/logs/__tests__/LogList.spec.ts frontend/src/i18n/messages/en-US.ts frontend/src/i18n/messages/zh-CN.ts
git commit -m "feat: add infinite scroll for paged event history"
```

### Task 7: Full Verification

**Files:**
- Modify as needed from previous tasks only.

- [ ] **Step 1: Run backend full test suite**

Run: `cd backend; $env:PYTHONPATH='src'; python -m pytest -q`
Expected: PASS.

- [ ] **Step 2: Run frontend full test suite**

Run: `cd frontend; npm test`
Expected: PASS.

- [ ] **Step 3: Run frontend production build**

Run: `cd frontend; npm run build`
Expected: PASS and assets written into `C:/Users/sleik/Documents/wan-redial-monitor/backend/dist`.

- [ ] **Step 4: Review the API and UI diff**

Run: `git diff -- backend/src/wan_monitor/api/routes.py backend/src/wan_monitor/api/schemas.py frontend/src/stores/app.ts frontend/src/components/WanCard.vue frontend/src/components/logs/LogList.vue`
Expected: pagination contract, buffered recovery counts, and infinite scroll wiring all present without unrelated changes.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add paged event history and wan recovery totals"
```
