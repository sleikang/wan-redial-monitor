import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";

import WanEditorDrawer from "../WanEditorDrawer.vue";
import { useLocaleStore } from "../../stores/locale";

test("emits a saved patch for the WAN name", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
      stubs: {
        teleport: true,
      },
    },
    props: {
      open: true,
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
      },
    },
  });

  await wrapper.get('[name="display_name"]').setValue("Primary WAN");
  await wrapper.get("form").trigger("submit");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    display_name: "Primary WAN",
  });
  expect(wrapper.text()).toContain("显示名称");
  expect(wrapper.text()).toContain("必填");
  expect(wrapper.text()).toContain("关闭");
  expect(wrapper.text()).toContain("保存更改");
});

test("does not show a timeout field for ip regex checks", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
      stubs: {
        teleport: true,
      },
    },
    props: {
      open: true,
      wan: {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [
          {
            type: "ip_regex",
            enabled: true,
            mode: "deny",
            patterns: ["^10\\."],
            ipv4_only: true,
          },
        ],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
      },
    },
  });

  expect(wrapper.findAll(".check-card input[type='number']")).toHaveLength(0);
  expect(wrapper.text()).toContain("模式");
  expect(wrapper.text()).toContain("正则规则");
  expect(wrapper.text()).toContain("健康检测");
  expect(wrapper.text()).toContain("恢复动作");
});
