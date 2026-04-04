import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { nextTick } from "vue";
import { expect, test, vi } from "vitest";

import MonitorOverview from "../monitor/MonitorOverview.vue";
import { useAppStore } from "../../stores/app";
import type { WanConfig } from "../../types";

function createWan(id: string): WanConfig {
  return {
    id,
    enabled: true,
    display_name: id,
    interface_name: id,
    check_interval_seconds: 10,
    failure_threshold: 3,
    cooldown_seconds: 60,
    checks: [],
    recovery: {
      type: "redial",
      delay_seconds: 3,
    },
  } as WanConfig;
}

test("shows the latest four events in monitor overview and computes the remaining count from four", () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(max-width: 1180px)" ? false : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });

  const pinia = createPinia();
  setActivePinia(pinia);

  const appStore = useAppStore();
  appStore.wans = [createWan("wan1"), createWan("wan2"), createWan("wan3"), createWan("wan4")];
  appStore.events = [
    { type: "event_1", message: "latest 1" },
    { type: "event_2", message: "latest 2" },
    { type: "event_3", message: "latest 3" },
    { type: "event_4", message: "latest 4" },
    { type: "event_5", message: "older 5" },
  ];
  appStore.eventsTotal = 10;

  const wrapper = mount(MonitorOverview, {
    global: {
      plugins: [pinia],
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :href="to"><slot /></a>',
        },
      },
    },
  });

  expect(wrapper.text()).toContain("event_1");
  expect(wrapper.text()).toContain("event_4");
  expect(wrapper.text()).not.toContain("event_5");
  expect(wrapper.text()).toContain("+6 more in logs");
  expect(wrapper.findAll(".event-stream__item")).toHaveLength(4);
});

test("shows the latest two events in monitor overview on mobile and computes the remaining count from two", async () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(max-width: 1180px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });

  const pinia = createPinia();
  setActivePinia(pinia);

  const appStore = useAppStore();
  appStore.wans = [createWan("wan1"), createWan("wan2")];
  appStore.events = [
    { type: "event_1", message: "latest 1" },
    { type: "event_2", message: "latest 2" },
    { type: "event_3", message: "older 3" },
  ];
  appStore.eventsTotal = 10;

  const wrapper = mount(MonitorOverview, {
    global: {
      plugins: [pinia],
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :href="to"><slot /></a>',
        },
      },
    },
  });

  await nextTick();

  expect(wrapper.text()).toContain("event_1");
  expect(wrapper.text()).toContain("event_2");
  expect(wrapper.text()).not.toContain("event_3");
  expect(wrapper.text()).toContain("+8 more in logs");
  expect(wrapper.findAll(".event-stream__item")).toHaveLength(2);
});

test("keeps the WAN cards in a dedicated scroll region while anchoring the event stream at the bottom", () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(max-width: 1180px)" ? false : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });

  const pinia = createPinia();
  setActivePinia(pinia);

  const appStore = useAppStore();
  appStore.wans = Array.from({ length: 10 }, (_, index) => createWan(`wan${index + 1}`));
  appStore.events = [{ type: "status", message: "anchored event" }];
  appStore.eventsTotal = 1;

  const wrapper = mount(MonitorOverview, {
    global: {
      plugins: [pinia],
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :href="to"><slot /></a>',
        },
      },
    },
  });

  expect(wrapper.find(".monitor-overview__wan-region").exists()).toBe(true);
  expect(wrapper.find(".monitor-overview__wan-region.panel-scroll-y").exists()).toBe(true);
  expect(wrapper.find(".monitor-overview__event-region").exists()).toBe(true);
  expect(wrapper.find(".monitor-overview__event-region .event-stream--compact").exists()).toBe(true);
});

test("does not use a three-row grid layout that can squeeze the WAN region into the event stream", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/monitor/MonitorOverview.vue"), "utf8");

  expect(source).not.toMatch(/grid-template-rows:\s*auto\s+minmax\(0,\s*1fr\)\s+auto;/);
  expect(source).toMatch(
    /\.monitor-overview\s*\{[\s\S]*overflow:\s*visible;/,
  );
  expect(source).toMatch(
    /\.monitor-overview__wan-region\s*\{[\s\S]*padding-top:\s*6px;/,
  );
  expect(source).not.toMatch(/\.monitor-overview__wan-region\s*\{[\s\S]*margin-top:\s*-\d+px;/);
});
