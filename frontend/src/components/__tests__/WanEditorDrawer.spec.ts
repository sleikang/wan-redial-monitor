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

function createGlobalConfig() {
  return {
    event_buffer_size: 200,
    command_timeout_seconds: 20,
    default_cooldown_seconds: 60,
    locale_mode: "auto" as const,
    system_connection: {
      mode: "host" as const,
      ssh: {
        host: "",
        port: 22,
        username: "",
        auth_type: "password" as const,
        password: null,
        private_key: null,
        passphrase: null,
      },
    },
    tooling: {
      interface_discovery: "ubus" as const,
      ping: "ping" as const,
      http: "curl" as const,
      restart_interface: "ubus" as const,
      redial: "ifup" as const,
    },
  };
}

const availableInterfaces = [
  {
    interface_name: "wan",
    device_name: "eth0.2",
    runtime_interface_name: "pppoe-wan",
    is_up: true,
    ipv4: ["198.51.100.10"],
    configured: true,
    configured_wan_id: "wan-main",
  },
  {
    interface_name: "fiber_primary",
    device_name: "eth1.20",
    runtime_interface_name: "eth1.20",
    is_up: true,
    ipv4: [],
    configured: false,
    configured_wan_id: null,
  },
];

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
      availableInterfaces,
    },
  });

  await wrapper.get('[name="display_name"]').setValue("Primary WAN");
  await wrapper.get("form").trigger("submit");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    display_name: "Primary WAN",
    device_name: "eth0.2",
    runtime_interface_name: "pppoe-wan",
  });
  expect(wrapper.html()).toContain('aria-label="接口名称"');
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
      availableInterfaces,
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
      availableInterfaces,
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
      availableInterfaces,
    },
  });

  await wrapper.get(".secondary-button").trigger("click");

  expect(wrapper.emitted("close")).toHaveLength(1);
});

test("emits remove for an existing WAN when requested", async () => {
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
      availableInterfaces,
      allowRemove: true,
    },
  });

  await wrapper.get(".danger-button").trigger("click");

  expect(wrapper.emitted("remove")?.[0]?.[0]).toMatchObject({
    id: "wan-main",
  });
});

test("hides the remove button while creating a new wan draft", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
      stubs: {
        teleport: true,
      },
    },
    props: {
      open: true,
      wan: createWan({ id: "wan-draft", display_name: "Draft WAN" }),
      availableInterfaces,
      allowRemove: false,
    },
  });

  expect(wrapper.find(".danger-button").exists()).toBe(false);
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
      availableInterfaces,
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
  appStore.global = createGlobalConfig();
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
  appStore.discoveredInterfaceItems = availableInterfaces;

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

test("opens a draft WAN when the add button is clicked", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

const appStore = useAppStore();
  appStore.global = createGlobalConfig();
  appStore.wans = [createWan()];
  appStore.discoveredInterfaceItems = availableInterfaces;

  const wrapper = mount(WanSettingsWorkspace, {
    global: {
      plugins: [pinia],
    },
  });

  await wrapper.get('[data-settings-tab="create"]').trigger("click");
  await nextTick();

  expect(wrapper.text()).toContain(t("zh-CN", "settings.workspace.addWan"));
  expect(wrapper.html()).toContain('aria-label="接口名称"');
});

test("new wan tab becomes active while creating a draft", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

const appStore = useAppStore();
  appStore.global = createGlobalConfig();
  appStore.wans = [createWan()];
  appStore.discoveredInterfaceItems = availableInterfaces;

  const wrapper = mount(WanSettingsWorkspace, {
    global: {
      plugins: [pinia],
    },
  });

  await wrapper.get('[data-settings-tab="create"]').trigger("click");
  await nextTick();

  expect(wrapper.findAll(".wan-settings-workspace__tab")[1]?.classes()).not.toContain(
    "wan-settings-workspace__tab--active",
  );
  expect(wrapper.findAll(".wan-settings-workspace__tab")[2]?.classes()).toContain(
    "wan-settings-workspace__tab--active",
  );
});

test("opens the wan selector on a second wan-tab click and closes it when returning to global", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.global = createGlobalConfig();
  appStore.wans = [
    createWan(),
    createWan({
      id: "wan-backup",
      display_name: "Backup WAN",
      interface_name: "wan1",
    }),
  ];
  appStore.discoveredInterfaceItems = availableInterfaces;

  const wrapper = mount(WanSettingsWorkspace, {
    global: {
      plugins: [pinia],
    },
  });

  await wrapper.get('[data-settings-tab="wan"]').trigger("click");
  await nextTick();
  await wrapper.get('[data-settings-tab="wan"]').trigger("click");
  await nextTick();

  expect(wrapper.find(".wan-settings-workspace__tab-menu").exists()).toBe(true);

  await wrapper.get('[data-settings-tab="global"]').trigger("click");
  await nextTick();

  expect(wrapper.find(".wan-settings-workspace__tab-menu").exists()).toBe(false);
});

test("updates saved device_name when the selected interface changes", async () => {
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
      availableInterfaces,
    },
  });

  const interfaceSelect = wrapper.findAllComponents({ name: "GlassSelect" })[0];
  await interfaceSelect.vm.$emit("update:modelValue", "fiber_primary");
  await nextTick();
  await wrapper.get("form").trigger("submit");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    interface_name: "fiber_primary",
    device_name: "eth1.20",
    runtime_interface_name: "eth1.20",
  });
});

test("renders runtime interface name as a read-only field", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
      stubs: {
        teleport: true,
      },
    },
    props: {
      open: true,
      wan: createWan({ device_name: "eth0.2" }),
      availableInterfaces,
    },
  });

  expect(wrapper.text()).toContain("运行接口名称");
  expect(wrapper.html()).toContain('value="pppoe-wan"');
});

test("creates a unique id for each new wan draft", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.global = createGlobalConfig();
  appStore.wans = [createWan()];
  appStore.discoveredInterfaceItems = availableInterfaces;

  const wrapper = mount(WanSettingsWorkspace, {
    global: {
      plugins: [pinia],
    },
  });

  await wrapper.get('[data-settings-tab="create"]').trigger("click");
  await nextTick();

  const firstDraft = wrapper.findComponent(WanEditorDrawer).props("wan") as WanConfig;
  const firstId = firstDraft.id;

  await wrapper.get('[data-settings-tab="global"]').trigger("click");
  await nextTick();
  await wrapper.get('[data-settings-tab="create"]').trigger("click");
  await nextTick();

  const secondDraft = wrapper.findComponent(WanEditorDrawer).props("wan") as WanConfig;
  expect(secondDraft.id).not.toBe(firstId);
  expect(firstId.startsWith("wan-")).toBe(true);
  expect(firstId).not.toContain("fiber-primary");
  expect(secondDraft.id).not.toContain("fiber-primary");
});

test("renders interface selector options instead of a free-text interface input", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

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
      availableInterfaces,
    },
  });

  const interfaceSelect = wrapper.findAllComponents({ name: "GlassSelect" })[0];
  const options = interfaceSelect.props("options").map((option: { label: string }) => option.label);

  expect(options).toEqual(["wan", "fiber_primary"]);
  expect(wrapper.find('input[type="text"][name="interface_name"]').exists()).toBe(false);
});

test("keeps unsaved draft edits when the same wan receives runtime-only refreshes", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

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
      availableInterfaces,
    },
  });

  await wrapper.get('[name="display_name"]').setValue("Edited WAN");

  await wrapper.setProps({
    wan: createWan({
      current_ip: "198.51.100.10",
      running: true,
      display_name: "Main WAN",
    }),
  });
  await nextTick();

  expect((wrapper.get('[name="display_name"]').element as HTMLInputElement).value).toBe("Edited WAN");
});

test("host mode hides redial and reboot-device recovery while ssh mode allows both", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const wrapper = mount(WanEditorDrawer, {
    global: {
      plugins: [pinia],
      stubs: {
        teleport: true,
      },
    },
    props: {
      open: true,
      wan: createWan({ recovery: { type: "redial", delay_seconds: 3 } }),
      availableInterfaces,
      connectionMode: "host",
    },
  });

  const recoverySelect = wrapper.findComponent({ name: "RecoveryEditor" }).findComponent({ name: "GlassSelect" });
  const hostOptions = recoverySelect.props("options").map((option: { value: string }) => option.value);
  expect(hostOptions).not.toContain("redial");
  expect(hostOptions).not.toContain("reboot_device");

  await wrapper.setProps({ connectionMode: "ssh" });
  await nextTick();

  const sshOptions = wrapper.findComponent({ name: "RecoveryEditor" }).findComponent({ name: "GlassSelect" }).props("options").map(
    (option: { value: string }) => option.value,
  );
  expect(sshOptions).toContain("redial");
  expect(sshOptions).toContain("reboot_device");
});
