import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { beforeEach, expect, test } from "vitest";

import WanCard from "../WanCard.vue";
import { useLocaleStore } from "../../stores/locale";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("renders localized labels in Chinese", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      wan: {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
        current_ip: null,
        consecutive_failures: 2,
        running: false,
      },
    },
  });

  expect(wrapper.text()).toContain("编辑");
  expect(wrapper.text()).toContain("接口");
  expect(wrapper.text()).toContain("不可用");
  expect(wrapper.text()).toContain("失败次数");
  expect(wrapper.text()).toContain("恢复动作");
  expect(wrapper.text()).toContain("监控中");
});
