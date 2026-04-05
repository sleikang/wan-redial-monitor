# Log Windowed Bidirectional Pagination Design

## Goal

Add a configurable log cache limit to the logs list and turn the current one-way infinite loading into a bidirectional windowed list. The list should keep only a bounded number of log rows in memory, drop overflow from the opposite edge when the user scrolls past the configured limit, and reload the discarded edge from the backend when the user scrolls back.

## Scope

This change affects the logs page only:

- The logs list toolbar in [`frontend/src/components/logs/LogList.vue`](D:/Data/Project/wan-redial-monitor/frontend/src/components/logs/LogList.vue)
- Log list state management in [`frontend/src/stores/logs.ts`](D:/Data/Project/wan-redial-monitor/frontend/src/stores/logs.ts) and [`frontend/src/stores/app.ts`](D:/Data/Project/wan-redial-monitor/frontend/src/stores/app.ts)
- The events API client in [`frontend/src/lib/api.ts`](D:/Data/Project/wan-redial-monitor/frontend/src/lib/api.ts)
- The backend `/events` pagination contract and handler so the client can fetch both older and newer slices inside the same filtered result set

The logs page must use the project’s `GlassSelect` component for the cache limit control. Native `<select>` is out of scope.

## User Experience

### Visible Control

The logs header currently shows the loaded and filtered counts. Extend that header to show a limit selector after the summary text:

- Summary stays in the same area as “loaded / filtered total”
- Add a compact `GlassSelect` beside it
- Options: `200`, `500`, `1000`
- Default: `500`

The selector represents the maximum number of log rows that may remain cached in the current visible window.

### Window Behavior

The log list becomes a sliding window over the filtered backend result set:

- Scrolling downward loads the next page after the current window tail
- If the appended page pushes the window above the selected limit, remove the same overflow count from the window head
- Scrolling upward near the top loads the previous page before the current window head
- If the prepended page pushes the window above the selected limit, remove the same overflow count from the window tail

This means the window always stays bounded while still allowing the user to move in both directions.

### Reset Conditions

Changing any of the following resets the window to the first page:

- Search text
- Outcome filter
- Event type filter
- Sort order
- Cache limit

Reset means:

- Clear the current bidirectional window state
- Load the first page for the new query
- Rebuild edge cursors from the new response

### Selected Event Behavior

If the selected event scrolls out of the bounded window and gets trimmed:

- Do not forcibly clear the selected event key
- The detail panel may continue showing the selected event if it remains available from the current store state
- If the selected item is no longer present in the current window, the list simply has no highlighted row until that event is loaded again

This avoids surprising selection resets during normal scrolling.

## Data Model

### Frontend Window State

The frontend needs explicit bidirectional window metadata instead of a single append-only event array.

Add window state in the app/log stores for:

- `logCacheLimit`
- `eventsWindow`
- `eventsWindowHeadCursor`
- `eventsWindowTailCursor`
- `eventsHasPrevious`
- `eventsHasNext`
- `eventsLoadingPrevious`
- `eventsLoadingNext`

The important distinction is that “loaded count” becomes the current window size, not “everything fetched since page open.”

### Backend Response Contract

The `/events` endpoint must return enough information to page in both directions inside one filtered query. The client needs:

- Items for the requested slice
- A cursor for the previous slice relative to the returned head
- A cursor for the next slice relative to the returned tail
- `has_previous`
- `has_next`
- `total`
- `filtered_total`

The exact cursor encoding can stay opaque, but it must support both directions for a stable filter/sort result set.

## Component Responsibilities

### `LogList.vue`

Responsibilities:

- Render the summary and `GlassSelect` limit control
- Detect proximity to both the top edge and bottom edge of the scroll container
- Trigger “load previous” or “load next” through store actions
- Preserve scroll stability when rows are prepended or trimmed from the head

Because prepending changes DOM height above the viewport, scroll restoration is required so the visible content does not jump when older rows are inserted.

### `logs.ts`

Responsibilities:

- Hold the selected limit value
- Expose it to the list UI
- Provide reset actions for the bidirectional query state when filters or limits change

This store should remain the source of truth for UI-oriented logs preferences.

### `app.ts`

Responsibilities:

- Hold the actual event window and cursor metadata
- Load initial / previous / next pages
- Trim the opposite edge when the configured limit is exceeded
- Keep event keys stable across trims and reloads

The existing event key assignment logic should remain the canonical identity mechanism so reloaded rows can re-highlight correctly.

### Backend `/events`

Responsibilities:

- Accept directional pagination inputs
- Return previous and next cursors for the same query
- Keep sort/filter behavior identical to the current API

This is an extension of the existing pagination behavior, not a new endpoint.

## Error Handling

If loading a previous or next slice fails:

- Keep the current window unchanged
- Leave the current scroll position untouched
- Surface the existing frontend error handling message path

If the chosen cache limit is lower than the current window size after a selector change:

- Treat it as a reset and refetch rather than trimming in place

This avoids mixed cursor state after a configuration change.

## Testing

### Frontend

Add tests for:

- Rendering the `GlassSelect` cache limit control in the log list header
- Resetting the window when the limit changes
- Appending next pages and trimming the head when over limit
- Prepending previous pages and trimming the tail when over limit
- Maintaining stable selection keys across trims and reloads

### Backend

Add tests for:

- Returning both previous and next cursors
- Moving backward and forward through the same filtered result set
- Preserving filtered totals and sort order in both directions

## Recommended Approach

Implement the backend cursor extension first, then adapt the frontend to the new response shape, then layer the bounded window trimming on top. This keeps the list behavior grounded in reliable bidirectional pagination instead of trying to fake “load previous” from an append-only API.
