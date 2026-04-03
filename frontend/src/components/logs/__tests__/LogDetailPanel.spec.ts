import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

import LogDetailPanel from "../LogDetailPanel.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";
import { useLogsStore } from "../../../stores/logs";

test("shows interface binding and executed commands for a selected event", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  const logsStore = useLogsStore();
  const event = {
    type: "check_result",
    wan_id: "wan-main",
    wan_display_name: "Main WAN",
    ok: true,
    timestamp: "2026-04-03 09:18:32.924",
    interface_name: "wan",
    command: ["ping", "-I", "wan", "-c", "1", "-W", "3", "223.5.5.5"],
    reason_params: {
      target: "223.5.5.5",
      interface_name: "wan",
    },
  } as const;

  appStore.setEvents([event]);
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogDetailPanel, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.text()).toContain("wan");
  expect(wrapper.text()).toContain("ping");
  expect(wrapper.text()).toContain("-I");
  expect(wrapper.text()).toContain("223.5.5.5");
});

test("uses a fixed-height scroll body for long event details", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const appStore = useAppStore();
  const logsStore = useLogsStore();
  const event = {
    type: "check_result",
    wan_id: "wan-main",
    wan_display_name: "Main WAN",
    ok: false,
    timestamp: "2026-04-03 09:18:32.924",
    reason: "ping failed",
    reason_params: {
      target: "223.5.5.5",
      details: "x".repeat(400),
    },
  } as const;

  appStore.setEvents([event]);
  logsStore.selectEvent(appStore.events[0]);

  const wrapper = mount(LogDetailPanel, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.find(".log-detail-panel--fixed-height").exists()).toBe(true);
  expect(wrapper.find(".log-detail-panel__body").exists()).toBe(true);
});
