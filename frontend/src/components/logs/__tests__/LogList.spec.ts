import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, expect, test, vi } from "vitest";

import LogList from "../LogList.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";
import { useLogsStore } from "../../../stores/logs";
afterEach(() => {
  vi.restoreAllMocks();
});

test("requests the next event page when scrolled near the bottom", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-new" } as never];
  appStore.eventsHasNext = true;
  appStore.eventsLoadingMore = false;
  const loadMoreEvents = vi.spyOn(appStore, "loadMoreEvents").mockResolvedValue(undefined);

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  const container = wrapper.get(".log-list__items");
  Object.defineProperty(container.element, "scrollTop", { value: 500, configurable: true });
  Object.defineProperty(container.element, "clientHeight", { value: 200, configurable: true });
  Object.defineProperty(container.element, "scrollHeight", { value: 760, configurable: true });

  await container.trigger("scroll");

  expect(loadMoreEvents).toHaveBeenCalledTimes(1);
});

test("shows loaded and filtered event totals from backend metadata in the summary", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [
    { type: "event-1", timestamp: "2026-04-03T09:00:00Z", ok: true } as never,
    { type: "event-2", timestamp: "2026-04-03T09:01:00Z" } as never,
  ];
  appStore.eventsFilteredTotal = 400;

  const logsStore = useLogsStore();
  logsStore.cacheLimit = "500";
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.find(".log-list__header").text()).toContain("Event list");
  expect(wrapper.find(".log-list__header").text()).toContain("Loaded 2 / Filtered 400");
  expect(wrapper.find(".log-list__footer-slot").exists()).toBe(false);
  expect(wrapper.get("h2").attributes("style") ?? "").toContain("margin: 0");
});

test("resets the event list title margin so it aligns with the detail panel header", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-1" } as never];

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  const headingStyle = window.getComputedStyle(wrapper.get("h2").element);
  expect(headingStyle.marginTop).toBe("0px");
  expect(headingStyle.marginBottom).toBe("0px");
});

test("removes the reserved footer slot and shows a header status icon instead", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-1", timestamp: "2026-04-03T09:00:00Z" } as never];
  appStore.eventsFilteredTotal = 1;
  appStore.eventsHasNext = false;
  appStore.eventsHasPrevious = false;
  appStore.eventsLoadingMore = true;

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.find(".log-list--fixed-height").exists()).toBe(true);
  expect(wrapper.find(".log-list__footer-slot").exists()).toBe(false);
  expect(wrapper.find(".log-list__status-indicator").exists()).toBe(true);
  expect(wrapper.find(".log-list__status-indicator").attributes("data-status")).toBe("loading");
  expect(wrapper.find(".log-list").attributes("class")).toContain("log-list");
});

test("shows an edge status icon when the list is at the newest edge with no previous page", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.setEvents([{ type: "event-1", timestamp: "2026-04-03T09:00:00Z" } as never]);
  appStore.eventsHasPrevious = false;
  appStore.eventsHasNext = true;
  appStore.eventsWindowStart = 0;

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  const container = wrapper.get(".log-list__items");
  Object.defineProperty(container.element, "scrollTop", { value: 0, configurable: true, writable: true });
  Object.defineProperty(container.element, "clientHeight", { value: 200, configurable: true });
  Object.defineProperty(container.element, "scrollHeight", { value: 760, configurable: true });

  await container.trigger("scroll");

  expect(wrapper.find(".log-list__status-indicator").attributes("data-status")).toBe("edge-start");
});

test("requests the previous event page when scrolled near the top", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.setEvents([{ type: "event-2" } as never, { type: "event-1" } as never]);
  appStore.eventsHasPrevious = true;
  appStore.eventsLoadingPrevious = false;
  let anchorShifted = false;
  const loadPreviousEvents = vi.spyOn(appStore, "loadPreviousEvents").mockImplementation(async () => {
    anchorShifted = true;
    appStore.setEvents([
      { type: "event-4" } as never,
      { type: "event-3" } as never,
      ...appStore.events,
    ]);
  });

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);
  const anchorKey = logsStore.annotatedEvents[0]?.key ?? "";

  const anchorAdjust = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const element = this as HTMLElement;
    if (element.classList.contains("log-list__items")) {
      return { top: 100, bottom: 300, left: 0, right: 0, width: 0, height: 200, x: 0, y: 100, toJSON: () => ({}) } as DOMRect;
    }
    if (element instanceof HTMLButtonElement && element.dataset.eventKey) {
      const top = element.dataset.eventKey === anchorKey
        ? (anchorShifted ? 176 : 136)
        : (anchorShifted ? 96 : 196);
      return { top, bottom: top + 60, left: 0, right: 0, width: 0, height: 60, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
    }
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  const container = wrapper.get(".log-list__items");
  Object.defineProperty(container.element, "scrollTop", { value: 24, configurable: true, writable: true });
  Object.defineProperty(container.element, "clientHeight", { value: 200, configurable: true });
  Object.defineProperty(container.element, "scrollHeight", { value: 760, configurable: true, writable: true });

  await container.trigger("scroll");

  expect(loadPreviousEvents).toHaveBeenCalledTimes(1);
  expect((container.element as HTMLElement).scrollTop).toBe(64);
  anchorAdjust.mockRestore();
});
