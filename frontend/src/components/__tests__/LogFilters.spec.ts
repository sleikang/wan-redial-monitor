import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import LogFilters from "../logs/LogFilters.vue";
import * as api from "../../lib/api";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import { useLogsStore } from "../../stores/logs";

vi.mock("../../lib/api", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api")>("../../lib/api");
  return {
    ...actual,
    fetchEvents: vi.fn(),
  };
});

beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(api.fetchEvents).mockReset();
  vi.mocked(api.fetchEvents).mockResolvedValue({
    items: [],
    next_cursor: null,
    previous_cursor: null,
    has_more: false,
    has_next: false,
    has_previous: false,
    total: 0,
    filtered_total: 0,
  });
});

test("keeps the selected event stable when new events arrive in chronological order", () => {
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

  expect(logsStore.selectedEvent?.timestamp).toBe("2026-04-01T08:00:00Z");
});

test("mirrors the loaded event order from the backend", () => {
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

  expect(logsStore.filteredEvents.map((event) => event.type)).toEqual(["first", "second"]);
});

test("updates filters through the controls and reloads the filtered event page from the backend", async () => {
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
  const appStoreLoadEventsPage = vi.spyOn(appStore, "loadEventsPage").mockResolvedValue(undefined);

  const wrapper = mount(LogFilters, {
    attachTo: document.body,
    global: {
      plugins: [pinia],
    },
  });

  const triggers = wrapper.findAll('[data-glass-select-trigger]');
  expect(triggers).toHaveLength(4);

  await triggers[0].trigger("click");
  (document.body.querySelector('[data-glass-select-option="error"]') as HTMLButtonElement)?.click();
  expect(logsStore.outcomeFilter).toBe("error");

  await triggers[1].trigger("click");
  (document.body.querySelector('[data-glass-select-option="recovery_failed"]') as HTMLButtonElement)?.click();
  expect(logsStore.typeFilter).toBe("recovery_failed");

  await triggers[2].trigger("click");
  (document.body.querySelector('[data-glass-select-option="asc"]') as HTMLButtonElement)?.click();
  await nextTick();
  expect(logsStore.sortOrder).toBe("asc");
  expect(appStoreLoadEventsPage).toHaveBeenLastCalledWith(null, {
    search: "",
    outcome: "error",
    type: "recovery_failed",
    sort: "asc",
  });

  await triggers[3].trigger("click");
  (document.body.querySelector('[data-glass-select-option="1000"]') as HTMLButtonElement)?.click();
  await nextTick();
  expect(logsStore.cacheLimit).toBe("1000");
  expect(appStore.eventsWindowLimit).toBe(1000);
  wrapper.unmount();
});

test("uses the desktop filter layout with the header spanning two control rows", () => {
  const source = readFileSync(resolve(__dirname, "../logs/LogFilters.vue"), "utf8");

  expect(source).toContain('class="log-filters__desktop-layout"');
  expect(source).toContain('class="log-filters__top-controls"');
  expect(source).toContain('class="log-filters__bottom-controls"');
  expect(source).toMatch(/@media\s*\(min-width:\s*1261px\)\s*\{[\s\S]*\.log-filters__desktop-layout\s*\{[\s\S]*grid-template-columns:\s*max-content\s*minmax\(0,\s*1fr\);[\s\S]*grid-template-areas:[\s\S]*"header top"[\s\S]*"header bottom"[\s\S]*align-items:\s*start;[\s\S]*column-gap:\s*14px;/);
  expect(source).toMatch(/@media\s*\(min-width:\s*1261px\)\s*\{[\s\S]*\.log-filters__header\s*\{[\s\S]*grid-area:\s*header;[\s\S]*align-self:\s*start;[\s\S]*justify-self:\s*start;/);
  expect(source).toMatch(/@media\s*\(min-width:\s*1261px\)\s*\{[\s\S]*\.log-filters__top-controls\s*\{[\s\S]*grid-area:\s*top;/);
  expect(source).toMatch(/@media\s*\(min-width:\s*1261px\)\s*\{[\s\S]*\.log-filters__bottom-controls\s*\{[\s\S]*grid-area:\s*bottom;/);
});

test("uses a single-column mobile filter layout below the logs mobile breakpoint", () => {
  const source = readFileSync(resolve(__dirname, "../logs/LogFilters.vue"), "utf8");

  expect(source).toMatch(/@media\s*\(max-width:\s*1260px\)\s*\{[\s\S]*\.log-filters__top-controls,\s*[\s\S]*\.log-filters__bottom-controls\s*\{[\s\S]*grid-template-columns:\s*1fr;/);
  expect(source).not.toMatch(/@media\s*\(max-width:\s*1260px\)\s*\{[\s\S]*\.log-filters__top-controls,\s*[\s\S]*\.log-filters__bottom-controls\s*\{[\s\S]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
});
