import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, expect, test, vi } from "vitest";

import MaintenancePanel from "../MaintenancePanel.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";

afterEach(() => {
  vi.restoreAllMocks();
});

test("renders supported maintenance actions as clickable buttons", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.maintenanceActions = [
    { id: "reload-runtime", supported: true, running: false },
    { id: "restart-monitoring", supported: true, running: false },
  ];

  const runMaintenanceAction = vi.spyOn(appStore, "runMaintenanceAction").mockResolvedValue(undefined);

  const wrapper = mount(MaintenancePanel, {
    global: {
      plugins: [pinia],
    },
  });

  const buttons = wrapper.findAll("button.maintenance-button");
  expect(buttons).toHaveLength(2);
  expect(buttons[0]?.attributes("disabled")).toBeUndefined();
  expect(buttons[0]?.classes()).toContain("maintenance-button--supported");

  await buttons[0]!.trigger("click");
  expect(runMaintenanceAction).toHaveBeenCalledWith("reload-runtime");
  expect(wrapper.text()).toContain("可用");
});
