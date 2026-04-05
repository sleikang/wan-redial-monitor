import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, expect, test, vi } from "vitest";

import LogList from "../LogList.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";
import { useLogsStore } from "../../../stores/logs";
import GlassSelect from "../../ui/GlassSelect.vue";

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

  expect(wrapper.text()).toContain("2 loaded / 400 filtered");
  expect(wrapper.text()).toContain("Cache limit");
});

test("keeps a reserved footer slot so list height stays aligned with the detail panel", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-1", timestamp: "2026-04-03T09:00:00Z" } as never];
  appStore.eventsFilteredTotal = 1;
  appStore.eventsHasNext = false;

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.find(".log-list--fixed-height").exists()).toBe(true);
  expect(wrapper.find(".log-list__footer-slot").exists()).toBe(true);
  expect(wrapper.find(".log-list").attributes("class")).toContain("log-list");
});

test("uses the project GlassSelect for cache limit changes and reloads the first page", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-1" } as never];
  appStore.eventsFilteredTotal = 1;
  const reloadEvents = vi.spyOn(appStore, "loadEventsPage").mockResolvedValue(undefined);

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogList, {
    global: {
      plugins: [pinia],
    },
  });

  const select = wrapper.getComponent(GlassSelect);
  await select.vm.$emit("update:modelValue", "1000");

  expect(logsStore.cacheLimit).toBe("1000");
  expect(appStore.eventsWindowLimit).toBe(1000);
  expect(reloadEvents).toHaveBeenCalledWith(null, appStore.eventFilters);
});

test("requests the previous event page when scrolled near the top", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  appStore.events = [{ type: "event-2" } as never, { type: "event-1" } as never];
  appStore.eventsHasPrevious = true;
  appStore.eventsLoadingPrevious = false;
  const loadPreviousEvents = vi.spyOn(appStore, "loadPreviousEvents").mockResolvedValue(undefined);

  const logsStore = useLogsStore();
  logsStore.selectEvent(appStore.events[0]);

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
});
