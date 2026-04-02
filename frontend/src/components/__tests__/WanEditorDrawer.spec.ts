import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import { expect, test } from "vitest";

import { t } from "../../i18n";
import WanEditorDrawer from "../WanEditorDrawer.vue";
import WanSettingsWorkspace from "../settings/WanSettingsWorkspace.vue";
import { useAppStore } from "../../stores/app";
import { useLocaleStore } from "../../stores/locale";
import type { WanConfig } from "../../types";

function createWan(overrides: Partial<WanConfig> = {}): WanConfig {
  return {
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
    ...overrides,
  } as WanConfig;
}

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
      wan: createWan(),
    },
  });

  await wrapper.get('[name="display_name"]').setValue("Primary WAN");
  await wrapper.get("form").trigger("submit");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    display_name: "Primary WAN",
  });
  expect(wrapper.text()).toContain(t("zh-CN", "form.displayName"));
  expect(wrapper.text()).toContain(t("zh-CN", "field.required"));
  expect(wrapper.find(".drawer-panel__close").exists()).toBe(false);
  expect(wrapper.find(".drawer-panel__footer").exists()).toBe(true);
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.cancel"));
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.save"));
});

test("renders inline without a teleport backdrop when embedded in settings", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
    },
    props: {
      inline: true,
      open: true,
      wan: createWan(),
    },
  });

  expect(wrapper.find(".drawer-backdrop").exists()).toBe(false);
  expect(wrapper.find(".drawer-panel").exists()).toBe(true);
  expect(wrapper.text()).toContain("Main WAN");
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
      wan: createWan({
        checks: [
          {
            type: "ip_regex",
            enabled: true,
            mode: "deny",
            patterns: ["^10\\."],
            ipv4_only: true,
          },
        ],
      }),
    },
  });

  expect(wrapper.findAll(".check-card input[type='number']")).toHaveLength(0);
  expect(wrapper.findComponent({ name: "ChecksEditor" }).exists()).toBe(true);
  expect(wrapper.text()).toContain(t("zh-CN", "checks.mode"));
  expect(wrapper.text()).toContain(t("zh-CN", "checks.type.ip_regex"));
  expect(wrapper.text()).toContain(t("zh-CN", "checks.eyebrow"));
  expect(wrapper.text()).toContain(t("zh-CN", "recovery.title"));
});

test("emits close when the footer cancel button is clicked", async () => {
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
      wan: createWan(),
    },
  });

  await wrapper.get(".secondary-button").trigger("click");

  expect(wrapper.emitted("close")).toHaveLength(1);
});

test("emits close when the backdrop itself is clicked in overlay mode", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanEditorDrawer, {
    attachTo: document.body,
    global: {
      plugins: [pinia],
    },
    props: {
      open: true,
      wan: createWan(),
    },
  });

  const backdrop = document.body.querySelector(".drawer-backdrop");
  expect(backdrop).not.toBeNull();
  backdrop?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await nextTick();

  expect(wrapper.emitted("close")).toHaveLength(1);
  wrapper.unmount();
});

test("switches between the global tab and a WAN editor in the settings workspace", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.global = {
    event_buffer_size: 200,
    command_timeout_seconds: 20,
    default_cooldown_seconds: 60,
  };
  appStore.wans = [
    createWan(),
    createWan({
      id: "wan-backup",
      enabled: false,
      display_name: "Backup WAN",
      interface_name: "wan1",
      check_interval_seconds: 15,
      failure_threshold: 4,
      cooldown_seconds: 90,
    }),
  ];

  const wrapper = mount(WanSettingsWorkspace, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.get('[data-settings-tab="global"]').attributes("aria-pressed")).toBe("true");
  expect(wrapper.text()).toContain("Main WAN");
  expect(wrapper.text()).toContain("Backup WAN");
  expect(wrapper.text()).toContain(t("zh-CN", "settings.workspace.globalTab"));

  await wrapper.get('[data-settings-wan="wan-main"]').trigger("click");
  await nextTick();

  expect(appStore.selectedWanId).toBe("wan-main");
  expect(wrapper.get('[data-settings-tab="wan"]').attributes("aria-pressed")).toBe("true");
  expect(wrapper.text()).toContain("Main WAN");
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.eyebrow"));

  await wrapper.get('[data-settings-tab="global"]').trigger("click");
  await nextTick();

  expect(appStore.selectedWanId).toBe("wan-main");
  expect(wrapper.get('[data-settings-tab="global"]').attributes("aria-pressed")).toBe("true");
  expect(wrapper.text()).toContain(t("zh-CN", "settings.workspace.globalTab"));

  await wrapper.get('[data-settings-tab="wan"]').trigger("click");
  await nextTick();

  expect(appStore.selectedWanId).toBe("wan-main");
  expect(wrapper.get('[data-settings-tab="wan"]').attributes("aria-pressed")).toBe("true");
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.eyebrow"));
});
