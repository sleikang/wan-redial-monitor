# Log Windowed Bidirectional Pagination Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `GlassSelect`-based log cache limit and upgrade the logs list to bidirectional, windowed pagination with bounded in-memory rows.

**Architecture:** Extend the backend `/events` contract so one filtered query can page in both directions with opaque cursors. Then update the frontend stores to hold a bounded event window and edge cursors, and finally wire `LogList.vue` to load previous and next slices while trimming the opposite edge when the chosen cache limit is exceeded.

**Tech Stack:** Vue 3, Pinia, TypeScript, Vitest, FastAPI-style backend tests with pytest

---

## File Structure

- Modify: `backend/src/wan_monitor/events/store.py`
  Purpose: extend event store pagination so one query can return previous/next cursors and directional slices.
- Modify: `backend/src/wan_monitor/api/schemas.py`
  Purpose: expand the events response schema with bidirectional cursor metadata.
- Modify: `backend/src/wan_monitor/api/routes.py`
  Purpose: accept directional pagination inputs and return the expanded response payload.
- Modify: `backend/tests/test_api.py`
  Purpose: verify backend bidirectional events pagination and filtered totals.
- Modify: `frontend/src/lib/api.ts`
  Purpose: send directional pagination params and decode the new response shape.
- Modify: `frontend/src/stores/app.ts`
  Purpose: replace append-only events state with bounded window state and directional loading actions.
- Modify: `frontend/src/stores/logs.ts`
  Purpose: hold the cache limit preference and reset bidirectional window queries when filters/limit change.
- Modify: `frontend/src/components/logs/LogList.vue`
  Purpose: render the summary + `GlassSelect`, detect top/bottom loading thresholds, preserve scroll position, and display the bounded window.
- Modify: `frontend/src/components/logs/__tests__/LogList.spec.ts`
  Purpose: verify the cache limit control, next/previous loading triggers, and bounded window behavior.
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
  Purpose: verify trimming logic, cursor state, and stable event keys in the app store.
- Modify: `frontend/src/stores/__tests__/locale.spec.ts` only if message additions require test updates.
- Modify: `frontend/src/i18n/messages/en-US.ts`
  Purpose: add copy for the cache limit label/options if needed.
- Modify: `frontend/src/i18n/messages/zh-CN.ts`
  Purpose: add matching Chinese copy for the cache limit label/options if needed.

### Task 1: Backend response contract for bidirectional event windows

**Files:**
- Modify: `backend/tests/test_api.py`
- Modify: `backend/src/wan_monitor/api/schemas.py`
- Modify: `backend/src/wan_monitor/events/store.py`
- Modify: `backend/src/wan_monitor/api/routes.py`

- [ ] **Step 1: Write the failing backend pagination tests**

```python
def test_events_endpoint_returns_previous_and_next_cursors(client, runtime_store):
    seed_events(runtime_store, count=8)

    first = client.get("/api/events?limit=3")
    payload = first.json()

    assert first.status_code == 200
    assert "previous_cursor" in payload
    assert "next_cursor" in payload
    assert payload["has_previous"] is False
    assert payload["has_next"] is True
    assert len(payload["items"]) == 3


def test_events_endpoint_can_page_backward_from_window_head(client, runtime_store):
    seed_events(runtime_store, count=8)

    first = client.get("/api/events?limit=3").json()
    second = client.get(f"/api/events?limit=3&cursor={first['next_cursor']}&direction=next").json()
    backward = client.get(
        f"/api/events?limit=3&cursor={second['previous_cursor']}&direction=previous"
    ).json()

    assert [item["type"] for item in backward["items"]] == [item["type"] for item in first["items"]]
    assert backward["has_next"] is True
```

- [ ] **Step 2: Run backend tests to verify the API contract fails first**

Run: `python -m pytest backend/tests/test_api.py -k events`
Expected: FAIL because `previous_cursor`, `has_previous`, or `direction` handling does not exist yet.

- [ ] **Step 3: Add the response schema fields**

```python
class PaginatedEventsResponse(BaseModel):
    items: list[WanEvent]
    next_cursor: str | None = None
    previous_cursor: str | None = None
    has_more: bool = False
    has_next: bool = False
    has_previous: bool = False
    total: int = 0
    filtered_total: int = 0
```

- [ ] **Step 4: Add directional pagination support in the event store and route**

```python
def list_events(
    self,
    *,
    limit: int,
    cursor: str | None,
    direction: Literal["next", "previous"] = "next",
    filters: EventFilters,
) -> PaginatedEventsResult:
    filtered = self._apply_filters(filters)
    window = self._slice_from_cursor(filtered, cursor=cursor, limit=limit, direction=direction)
    return PaginatedEventsResult(
        items=window.items,
        next_cursor=window.next_cursor,
        previous_cursor=window.previous_cursor,
        has_next=window.has_next,
        has_previous=window.has_previous,
        total=len(self._events),
        filtered_total=len(filtered),
    )
```

- [ ] **Step 5: Run backend tests to verify the new contract passes**

Run: `python -m pytest backend/tests/test_api.py -k events`
Expected: PASS for the new bidirectional pagination assertions.

- [ ] **Step 6: Commit**

```bash
git add backend/tests/test_api.py backend/src/wan_monitor/api/schemas.py backend/src/wan_monitor/events/store.py backend/src/wan_monitor/api/routes.py
git commit -m "feat: add bidirectional events pagination"
```

### Task 2: Frontend API client and store window state

**Files:**
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/stores/app.ts`
- Modify: `frontend/src/stores/logs.ts`

- [ ] **Step 1: Write the failing frontend store tests for bounded bidirectional windows**

```typescript
test("trimNextPage drops head overflow when window exceeds cache limit", () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const app = useAppStore();

  app.setLogCacheLimit(5);
  app.setEventsWindow({
    items: makeEvents(["e1", "e2", "e3", "e4"]),
    next_cursor: "next-1",
    previous_cursor: null,
    has_next: true,
    has_previous: false,
    total: 10,
    filtered_total: 10,
  }, "reset");

  app.setEventsWindow({
    items: makeEvents(["e5", "e6"]),
    next_cursor: "next-2",
    previous_cursor: "prev-2",
    has_next: true,
    has_previous: true,
    total: 10,
    filtered_total: 10,
  }, "append");

  expect(app.events.map((event) => event.type)).toEqual(["e2", "e3", "e4", "e5", "e6"]);
});

test("trimPreviousPage drops tail overflow when prepending above cache limit", () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const app = useAppStore();

  app.setLogCacheLimit(5);
  app.setEventsWindow({
    items: makeEvents(["e3", "e4", "e5", "e6"]),
    next_cursor: "next-2",
    previous_cursor: "prev-2",
    has_next: true,
    has_previous: true,
    total: 10,
    filtered_total: 10,
  }, "reset");

  app.setEventsWindow({
    items: makeEvents(["e1", "e2"]),
    next_cursor: "next-1",
    previous_cursor: null,
    has_next: true,
    has_previous: false,
    total: 10,
    filtered_total: 10,
  }, "prepend");

  expect(app.events.map((event) => event.type)).toEqual(["e1", "e2", "e3", "e4", "e5"]);
});
```

- [ ] **Step 2: Run the frontend store tests to verify they fail**

Run: `npm test -- src/stores/__tests__/app.spec.ts`
Expected: FAIL because log cache limit state, directional merge modes, and bounded trimming do not exist.

- [ ] **Step 3: Extend the API client for directional event loading**

```typescript
export function fetchEvents(
  params: {
    limit?: number;
    cursor?: string | null;
    direction?: "next" | "previous";
  } & Partial<EventFilters> = {},
) {
  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.cursor) search.set("cursor", params.cursor);
  if (params.direction && params.direction !== "next") search.set("direction", params.direction);
  // keep existing filter params
  return requestJson<PaginatedEventsResponse>(`/events?${search.toString()}`);
}
```

- [ ] **Step 4: Add bounded event-window state and merge modes in the app store**

```typescript
state: () => ({
  events: [] as WanEvent[],
  logCacheLimit: 500,
  eventsNextCursor: null as string | null,
  eventsPreviousCursor: null as string | null,
  eventsHasNext: false,
  eventsHasPrevious: false,
  eventsLoadingInitial: false,
  eventsLoadingNext: false,
  eventsLoadingPrevious: false,
})

setEventsWindow(page: PaginatedEventsResponse, mode: "reset" | "append" | "prepend") {
  const annotated = mode === "reset"
    ? assignEventKeys([], page.items)
    : mode === "append"
      ? appendOlderEvents(this.events, page.items)
      : prependNewerEvents(this.events, page.items);

  this.events = trimWindowToLimit(annotated, this.logCacheLimit, mode);
  this.eventsNextCursor = page.next_cursor;
  this.eventsPreviousCursor = page.previous_cursor;
  this.eventsHasNext = page.has_next;
  this.eventsHasPrevious = page.has_previous;
  this.eventsTotal = page.total;
  this.eventsFilteredTotal = page.filtered_total;
}
```

- [ ] **Step 5: Add log cache limit preference and reset logic in the logs store**

```typescript
state: () => ({
  search: "",
  outcomeFilter: "all" as LogOutcomeFilter,
  typeFilter: "all" as LogTypeFilter,
  sortOrder: "desc" as LogSortOrder,
  selectedEventKey: null as string | null,
  cacheLimit: 500 as 200 | 500 | 1000,
})

actions: {
  setCacheLimit(cacheLimit: 200 | 500 | 1000) {
    this.cacheLimit = cacheLimit;
    useAppStore().setLogCacheLimit(cacheLimit);
  },
}
```

- [ ] **Step 6: Run the frontend store tests to verify they pass**

Run: `npm test -- src/stores/__tests__/app.spec.ts`
Expected: PASS for bounded append/prepend window behavior.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/lib/api.ts frontend/src/stores/app.ts frontend/src/stores/logs.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: add bounded log window state"
```

### Task 3: Log list UI with `GlassSelect` and bidirectional scrolling

**Files:**
- Modify: `frontend/src/components/logs/__tests__/LogList.spec.ts`
- Modify: `frontend/src/components/logs/LogList.vue`
- Modify: `frontend/src/i18n/messages/en-US.ts`
- Modify: `frontend/src/i18n/messages/zh-CN.ts`

- [ ] **Step 1: Write the failing log list UI tests**

```typescript
test("renders the GlassSelect log cache limit control next to the summary", () => {
  const wrapper = mount(LogList, { global: buildLogListGlobals() });

  expect(wrapper.findComponent({ name: "GlassSelect" }).exists()).toBe(true);
  expect(wrapper.text()).toContain("Loaded");
});

test("changing the cache limit resets the list query through the stores", async () => {
  const { wrapper, logsStore, appStore } = mountLogListWithStores();
  const select = wrapper.findComponent({ name: "GlassSelect" });

  await select.vm.$emit("update:model-value", "1000");

  expect(logsStore.cacheLimit).toBe(1000);
  expect(appStore.eventsLoadingInitial).toBe(true);
});
```

- [ ] **Step 2: Run the focused log list tests to verify they fail**

Run: `npm test -- src/components/logs/__tests__/LogList.spec.ts`
Expected: FAIL because the list header has no `GlassSelect`, no cache-limit state, and no reset-on-limit-change behavior.

- [ ] **Step 3: Add messages for the cache limit label**

```typescript
"logs.list.cacheLimit": "Cache limit",
"logs.list.cacheLimitOption": "{count} rows",
```

- [ ] **Step 4: Render the summary and `GlassSelect` control in `LogList.vue`**

```vue
<div class="log-list__header-meta">
  <p class="log-list__summary">
    {{ t(resolvedLocale, "logs.list.summary", { loaded: events.length, total: eventsFilteredTotal }) }}
  </p>
  <GlassSelect
    class="log-list__limit-select"
    :label="t(resolvedLocale, 'logs.list.cacheLimit')"
    :model-value="String(cacheLimit)"
    :options="cacheLimitOptions"
    @update:model-value="onCacheLimitChange"
  />
</div>
```

- [ ] **Step 5: Wire top and bottom threshold loading with scroll stabilization**

```typescript
async function onScroll(event: Event) {
  const element = event.target as HTMLElement;
  const distanceToBottom = element.scrollHeight - element.scrollTop - element.clientHeight;

  if (element.scrollTop < 96 && eventsHasPrevious.value && !eventsLoadingPrevious.value) {
    const beforeHeight = element.scrollHeight;
    await appStore.loadPreviousEvents();
    await nextTick();
    element.scrollTop += element.scrollHeight - beforeHeight;
    return;
  }

  if (distanceToBottom < 96 && eventsHasNext.value && !eventsLoadingNext.value) {
    await appStore.loadNextEvents();
  }
}
```

- [ ] **Step 6: Run the focused log list tests to verify they pass**

Run: `npm test -- src/components/logs/__tests__/LogList.spec.ts`
Expected: PASS for the cache limit control and limit-change reset behavior.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/components/logs/LogList.vue frontend/src/components/logs/__tests__/LogList.spec.ts frontend/src/i18n/messages/en-US.ts frontend/src/i18n/messages/zh-CN.ts
git commit -m "feat: add log cache limit control"
```

### Task 4: Integration verification for bidirectional trimming and selection stability

**Files:**
- Modify: `frontend/src/components/logs/__tests__/LogList.spec.ts`
- Modify: `frontend/src/stores/__tests__/app.spec.ts`
- Modify: `backend/tests/test_api.py`

- [ ] **Step 1: Add failing integration-style tests for selection stability and directional reloads**

```typescript
test("selected event key survives trimming and can re-highlight after reload", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const app = useAppStore();
  const logs = useLogsStore();

  app.setLogCacheLimit(3);
  app.setEventsWindow(makePage(["e1", "e2", "e3"]), "reset");
  logs.selectEvent(app.events[0]);

  app.setEventsWindow(makePage(["e4", "e5"]), "append");
  expect(logs.selectedEventKey).not.toBeNull();
});
```

- [ ] **Step 2: Run the targeted frontend/backend tests**

Run: `npm test -- src/components/logs/__tests__/LogList.spec.ts src/stores/__tests__/app.spec.ts`
Expected: FAIL until trimming, selection, and directional API flows all match the design.

- [ ] **Step 3: Finish missing glue code until the targeted tests pass**

```typescript
async loadPreviousEvents() {
  if (!this.eventsHasPrevious || this.eventsLoadingPrevious || this.eventsPreviousCursor === null) return;
  const page = await fetchEvents({ limit: 50, cursor: this.eventsPreviousCursor, direction: "previous", ...this.eventFilters });
  this.setEventsWindow(page, "prepend");
}

async loadNextEvents() {
  if (!this.eventsHasNext || this.eventsLoadingNext || this.eventsNextCursor === null) return;
  const page = await fetchEvents({ limit: 50, cursor: this.eventsNextCursor, direction: "next", ...this.eventFilters });
  this.setEventsWindow(page, "append");
}
```

- [ ] **Step 4: Run the full relevant verification set**

Run: `python -m pytest backend/tests/test_api.py -k events`
Expected: PASS

Run: `npm test -- src/components/logs/__tests__/LogList.spec.ts src/stores/__tests__/app.spec.ts`
Expected: PASS

Run: `npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/tests/test_api.py frontend/src/components/logs/__tests__/LogList.spec.ts frontend/src/stores/__tests__/app.spec.ts frontend/src/stores/app.ts frontend/src/stores/logs.ts frontend/src/lib/api.ts
git commit -m "feat: add windowed bidirectional log paging"
```
