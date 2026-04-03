import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

import LogFilters from "../LogFilters.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";

test("does not render a duplicate event count summary", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.events = [
    { type: "event-1", timestamp: "2026-04-03T09:00:00Z" } as never,
    { type: "event-2", timestamp: "2026-04-03T09:01:00Z" } as never,
  ];

  const wrapper = mount(LogFilters, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.find(".log-filters__summary").exists()).toBe(false);
  expect(wrapper.text()).not.toContain("显示");
  expect(wrapper.text()).not.toContain("条事件");
});
