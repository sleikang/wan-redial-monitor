import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";

import { useAppStore } from "../../stores/app";
import { useLogsStore } from "../../stores/logs";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("keeps the selected event stable when filters change and new events arrive ahead of it", () => {
  const appStore = useAppStore();
  appStore.setEvents([
    {
      type: "wan_checked",
      wan_id: "wan-main",
      message: "wan-main is healthy",
      ok: true,
      timestamp: "2026-04-01T08:00:00Z",
    },
    {
      type: "wan_checked",
      wan_id: "wan-main",
      message: "wan-main is healthy",
      ok: true,
      timestamp: "2026-04-01T08:00:00Z",
    },
    {
      type: "recovery_failed",
      wan_id: "wan-main",
      message: "redial failed",
      ok: false,
      timestamp: "2026-04-01T08:01:00Z",
    },
  ]);

  const logsStore = useLogsStore();

  expect(logsStore.filteredEvents).toHaveLength(3);
  expect(new Set(logsStore.annotatedEvents.map((item) => item.key)).size).toBe(3);

  const selectedEvent = appStore.events[1];
  logsStore.selectEvent(selectedEvent);

  expect(logsStore.selectedEvent?.type).toBe("wan_checked");
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");

  const selectedEventKey = logsStore.selectedEventKey;

  appStore.appendEvent({
    type: "wan_checked",
    wan_id: "wan-main",
    message: "wan-main is healthy",
    ok: true,
    timestamp: "2026-04-01T08:03:00Z",
  });

  expect(logsStore.filteredEvents[0]?.timestamp).toBe("2026-04-01T08:03:00Z");
  expect(logsStore.selectedEventKey).toBe(selectedEventKey);
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");

  appStore.setEvents(
    appStore.events.map((event) => ({
      type: event.type,
      wan_id: event.wan_id,
      message: event.message,
      ok: event.ok,
      timestamp: event.timestamp,
    })),
  );

  expect(logsStore.selectedEventKey).toBe(selectedEventKey);
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");
  expect(new Set(logsStore.annotatedEvents.map((item) => item.key)).size).toBe(4);

  logsStore.search = "2026-04-01T08:00:00Z";
  expect(logsStore.filteredEvents).toHaveLength(2);
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");

  logsStore.search = "healthy";
  expect(logsStore.filteredEvents).toHaveLength(3);
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");

  logsStore.typeFilter = "recovery_failed";
  expect(logsStore.filteredEvents).toHaveLength(0);
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");

  logsStore.typeFilter = "all";
  logsStore.search = "";
  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");
});
