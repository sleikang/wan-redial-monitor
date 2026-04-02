import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";

import LogFilters from "../logs/LogFilters.vue";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import { useLogsStore } from "../../stores/logs";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("keeps the selected event stable when filters change and new events arrive in chronological order", () => {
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

test("supports toggling between newest-first and oldest-first order", () => {
  const appStore = useAppStore();
  appStore.setEvents([
    {
      type: "first",
      wan_id: "wan-main",
      timestamp: "2026-04-01T08:00:00Z",
    },
    {
      type: "second",
      wan_id: "wan-main",
      timestamp: "2026-04-01T08:01:00Z",
    },
  ]);

  const logsStore = useLogsStore();

  expect(logsStore.filteredEvents.map((event) => event.type)).toEqual(["second", "first"]);

  logsStore.setSortOrder("asc");

  expect(logsStore.filteredEvents.map((event) => event.type)).toEqual(["first", "second"]);
});

test("updates outcome and type filters through the glass select controls", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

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
      type: "recovery_failed",
      wan_id: "wan-main",
      message: "redial failed",
      ok: false,
      timestamp: "2026-04-01T08:01:00Z",
    },
  ]);

  const logsStore = useLogsStore();

  const wrapper = mount(LogFilters, {
    attachTo: document.body,
    global: {
      plugins: [pinia],
    },
  });

  const triggers = wrapper.findAll('[data-glass-select-trigger]');
  expect(triggers).toHaveLength(3);

  await triggers[0].trigger("click");
  (document.body.querySelector('[data-glass-select-option="error"]') as HTMLButtonElement)?.click();
  expect(logsStore.outcomeFilter).toBe("error");

  await triggers[1].trigger("click");
  (document.body.querySelector('[data-glass-select-option="recovery_failed"]') as HTMLButtonElement)?.click();
  expect(logsStore.typeFilter).toBe("recovery_failed");

  await triggers[2].trigger("click");
  (document.body.querySelector('[data-glass-select-option="asc"]') as HTMLButtonElement)?.click();
  expect(logsStore.sortOrder).toBe("asc");
  wrapper.unmount();
});
