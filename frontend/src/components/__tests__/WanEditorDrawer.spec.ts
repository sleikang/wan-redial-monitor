import { mount } from "@vue/test-utils";

import WanEditorDrawer from "../WanEditorDrawer.vue";

test("emits a saved patch for the WAN name", async () => {
  const wrapper = mount(WanEditorDrawer, {
    global: {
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
});

test("does not show a timeout field for ip regex checks", () => {
  const wrapper = mount(WanEditorDrawer, {
    global: {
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
  expect(wrapper.text()).toContain("Mode");
  expect(wrapper.text()).toContain("Patterns");
});
