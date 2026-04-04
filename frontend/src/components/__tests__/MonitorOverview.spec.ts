import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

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
