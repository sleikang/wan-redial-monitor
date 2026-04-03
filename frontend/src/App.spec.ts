import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";

import { t } from "./i18n";
import App from "./App.vue";
import { router } from "./router";
import { useAppStore } from "./stores/app";
import { useLocaleStore } from "./stores/locale";

const api = vi.hoisted(() => ({
  fetchConfig: vi.fn(),
  fetchSystemInterfaces: vi.fn(),
  fetchEvents: vi.fn(),
  fetchStatus: vi.fn(),
  fetchSystemRuntime: vi.fn(),
  fetchSystemConfigFile: vi.fn(),
  fetchSystemMaintenance: vi.fn(),
  runSystemMaintenance: vi.fn(),
}));

const stream = vi.hoisted(() => ({
  connectEventStream: vi.fn(() => () => {}),
}));

vi.mock("./lib/api", () => api);
vi.mock("./lib/stream", () => stream);

function createGlobalConfig(overrides: Record<string, unknown> = {}) {
  return {
    event_buffer_size: 200,
    command_timeout_seconds: 20,
    default_cooldown_seconds: 60,
    locale_mode: "en-US",
    system_connection: {
      mode: "host",
      ssh: {
        host: "",
        port: 22,
        username: "",
        auth_type: "password",
        password: null,
        private_key: null,
        passphrase: null,
      },
    },
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
    ...overrides,
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
  api.fetchConfig.mockResolvedValue({
    global: createGlobalConfig(),
    wans: [],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [],
    source: "none",
    errors: [],
    connection_mode: "host",
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });
  api.fetchSystemRuntime.mockResolvedValue({
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  });
  api.fetchSystemConfigFile.mockResolvedValue({
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 24,
    modified_at: "2026-04-02T08:00:00+00:00",
    sha256: "abc123",
  });
  api.fetchSystemMaintenance.mockResolvedValue({
    actions: [
      { id: "reload-runtime", supported: true, running: false },
      { id: "restart-monitoring", supported: true, running: false },
      { id: "create-backup", supported: true, running: false },
    ],
  });
  api.runSystemMaintenance.mockResolvedValue({ action: "reload-runtime", ok: true });
});

test("renders the shell in Chinese when the locale is zh-CN", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  router.push("/monitor");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
    },
  });

  expect(wrapper.text()).toContain(t("zh-CN", "nav.monitor"));
  expect(wrapper.text()).toContain(t("zh-CN", "app.title"));
  expect(wrapper.text()).toContain(t("zh-CN", "app.subtitle"));
});

test("renders the monitor overview without monitor-page editing UI", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: createGlobalConfig({ locale_mode: "zh-CN" }),
    wans: [
      {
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
    ],
  });
  api.fetchEvents.mockResolvedValue({
    items: [
      {
        type: "recovered",
        wan_id: "wan-main",
        message: "Recovered after redial",
        ok: true,
        timestamp: "2026-04-01T08:00:00Z",
      },
    ],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: ["192.0.2.1"],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
    source: "ubus",
    errors: [],
    connection_mode: "ssh",
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
  });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      {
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
        current_ip: "192.0.2.1",
        consecutive_failures: 0,
        last_result: "ok",
        running: true,
      },
    ],
  });

  router.push("/monitor");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  expect(wrapper.text()).toContain("Main WAN");
  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.interface"));
  expect(wrapper.text()).toContain(t("zh-CN", "events.title"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "wan.card.edit"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "drawer.eyebrow"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "drawer.close"));
});

test("preserves settings editing context when navigating through the monitor route", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: createGlobalConfig({
      system_connection: {
        mode: "ssh",
        ssh: {
          host: "192.168.1.1",
          port: 22,
          username: "root",
          auth_type: "password",
          password: null,
          private_key: null,
          passphrase: null,
        },
      },
      tooling: {
        interface_discovery: "ubus",
        ping: "ping",
        http: "curl",
        restart_interface: "ubus",
        redial: "ifup",
      },
      locale_mode: "zh-CN",
    }),
    wans: [
      {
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
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: [],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
    source: "ubus",
    errors: [],
    connection_mode: "ssh",
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
  });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [],
  });

  router.push("/settings");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  const appStore = useAppStore();
  appStore.openWanEditor("wan-main");
  await flushPromises();

  expect(wrapper.text()).toContain(t("zh-CN", "drawer.eyebrow"));
  expect(appStore.selectedWanId).toBe("wan-main");
  expect(appStore.selectedSettingsTab).toBe("wan");

  router.push("/monitor");
  await flushPromises();

  expect(wrapper.text()).not.toContain(t("zh-CN", "wan.card.edit"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "drawer.eyebrow"));
  expect(wrapper.text()).not.toContain(t("zh-CN", "drawer.close"));

  router.push("/settings");
  await flushPromises();

  expect(appStore.selectedWanId).toBe("wan-main");
  expect(appStore.selectedSettingsTab).toBe("wan");
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.eyebrow"));
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.cancel"));
});

test("loads data when the settings route is opened directly", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
      locale_mode: "zh-CN",
    },
    wans: [
      {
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
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: [],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
  });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: ["wan-main"], wans: [] });

  router.push("/settings");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  expect(api.fetchConfig).toHaveBeenCalled();
  expect(wrapper.text()).toContain("Main WAN");
  expect(wrapper.text()).toContain(t("zh-CN", "settings.workspace.globalTab"));
  expect(wrapper.text()).toContain(t("zh-CN", "settings.global.title"));
});

test("renders the system workspace instead of a placeholder when /system is opened", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: createGlobalConfig({
      system_connection: {
        mode: "ssh",
        ssh: {
          host: "192.168.1.1",
          port: 22,
          username: "root",
          auth_type: "password",
          password: null,
          private_key: null,
          passphrase: null,
        },
      },
      tooling: {
        interface_discovery: "ubus",
        ping: "ping",
        http: "curl",
        restart_interface: "ubus",
        redial: "ifup",
      },
      locale_mode: "zh-CN",
    }),
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [
          {
            type: "ping",
            enabled: true,
            targets: ["1.1.1.1"],
            timeout_seconds: 3,
          },
        ],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
      },
    ],
  });
  api.fetchEvents.mockResolvedValue({
    items: [
      {
        type: "status",
        wan_id: "wan-main",
        message: "Main WAN healthy",
        ok: true,
        timestamp: "2026-04-01T08:00:00Z",
      },
    ],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: ["192.0.2.10"],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
    source: "ubus",
    errors: [],
    connection_mode: "ssh",
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
  });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [
          {
            type: "ping",
            enabled: true,
            targets: ["1.1.1.1"],
            timeout_seconds: 3,
          },
        ],
        recovery: {
          type: "redial",
          delay_seconds: 3,
        },
        current_ip: "192.0.2.10",
        consecutive_failures: 0,
        last_result: "ok",
        running: true,
      },
    ],
  });

  router.push("/system");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  expect(api.fetchConfig).toHaveBeenCalled();
  expect(wrapper.text()).toContain(t("zh-CN", "system.interfaces.title"));
  expect(wrapper.text()).toContain(t("zh-CN", "system.runtime.title"));
  expect(wrapper.text()).toContain(t("zh-CN", "system.config.title"));
  expect(wrapper.text()).toContain(t("zh-CN", "system.maintenance.title"));
  expect(wrapper.text()).toContain("Main WAN");
  expect(wrapper.text()).toContain("192.0.2.10");
  expect(wrapper.text()).toContain("0.1.0");
  expect(wrapper.text()).toContain("/app/data/config.yaml");
  expect(wrapper.text()).toContain("SSH");
  expect(wrapper.text()).toContain("ubus");
  expect(wrapper.text()).toContain("curl");
});

test("does not reload dashboard data when navigating from settings to system with existing store data", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
      locale_mode: "zh-CN",
    },
    wans: [
      {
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
    ],
  });
  api.fetchEvents.mockResolvedValue({
    items: [
      {
        type: "status",
        wan_id: "wan-main",
        message: "Main WAN healthy",
        ok: true,
        timestamp: "2026-04-01T08:00:00Z",
      },
    ],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: ["192.0.2.10"],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
  });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      {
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
        current_ip: "192.0.2.10",
        consecutive_failures: 0,
        last_result: "ok",
        running: true,
      },
    ],
  });
  api.fetchConfig.mockClear();
  api.fetchEvents.mockClear();
  api.fetchStatus.mockClear();

  router.push("/settings");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  const fetchConfigCount = api.fetchConfig.mock.calls.length;
  const fetchSystemInterfacesCount = api.fetchSystemInterfaces.mock.calls.length;
  const fetchEventsCount = api.fetchEvents.mock.calls.length;
  const fetchStatusCount = api.fetchStatus.mock.calls.length;

  router.push("/system");
  await flushPromises();

  expect(api.fetchConfig.mock.calls.length).toBe(fetchConfigCount);
  expect(api.fetchSystemInterfaces.mock.calls.length).toBe(fetchSystemInterfacesCount);
  expect(api.fetchEvents.mock.calls.length).toBe(fetchEventsCount);
  expect(api.fetchStatus.mock.calls.length).toBe(fetchStatusCount);
  expect(wrapper.text()).toContain(t("zh-CN", "system.runtime.title"));
  expect(wrapper.text()).toContain("Main WAN");
});

test("does not reload dashboard data when navigating back to monitor with existing store data", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  api.fetchConfig.mockResolvedValue({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
      locale_mode: "zh-CN",
    },
    wans: [
      {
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
    ],
  });
  api.fetchEvents.mockResolvedValue({
    items: [
      {
        type: "status",
        wan_id: "wan-main",
        message: "Main WAN healthy",
        ok: true,
        timestamp: "2026-04-01T08:00:00Z",
      },
    ],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: ["192.0.2.10"],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
  });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      {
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
        current_ip: "192.0.2.10",
        consecutive_failures: 0,
        last_result: "ok",
        running: true,
      },
    ],
  });
  api.fetchConfig.mockClear();
  api.fetchEvents.mockClear();
  api.fetchStatus.mockClear();

  router.push("/logs");
  await router.isReady();

  const wrapper = mount(App, {
    global: {
      plugins: [pinia, router],
      stubs: {
        teleport: true,
      },
    },
  });

  await flushPromises();

  const fetchConfigCount = api.fetchConfig.mock.calls.length;
  const fetchSystemInterfacesCount = api.fetchSystemInterfaces.mock.calls.length;
  const fetchEventsCount = api.fetchEvents.mock.calls.length;
  const fetchStatusCount = api.fetchStatus.mock.calls.length;

  router.push("/monitor");
  await flushPromises();

  expect(api.fetchConfig.mock.calls.length).toBe(fetchConfigCount);
  expect(api.fetchSystemInterfaces.mock.calls.length).toBe(fetchSystemInterfacesCount);
  expect(api.fetchEvents.mock.calls.length).toBe(fetchEventsCount);
  expect(api.fetchStatus.mock.calls.length).toBe(fetchStatusCount);
  expect(wrapper.text()).toContain(t("zh-CN", "app.title"));
  expect(wrapper.text()).toContain("Main WAN");
});
