import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { t } from "../../i18n";
import App from "../../App.vue";
import { router } from "../../router";
import { useAppStore } from "../../stores/app";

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

vi.mock("../../lib/api", () => api);
vi.mock("../../lib/stream", () => stream);

describe("app routing", () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    api.fetchConfig.mockResolvedValue({
      global: {
        event_buffer_size: 200,
        command_timeout_seconds: 20,
        default_cooldown_seconds: 60,
      },
      wans: [],
    });
    api.fetchSystemInterfaces.mockResolvedValue({ items: [] });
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
    router.push("/");
    await router.isReady();
  });

  it("redirects the root route to monitor", () => {
    mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    expect(router.currentRoute.value.path).toBe("/monitor");
  });

  it("renders the shared navigation rail together with a non-monitor route view", async () => {
    router.push("/logs");
    await flushPromises();

    const wrapper = mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    await flushPromises();

    expect(wrapper.find(".app-shell__nav").exists()).toBe(true);
    expect(wrapper.find(".app-shell__content").exists()).toBe(true);
    expect(wrapper.find(".route-view").exists()).toBe(true);
    expect(wrapper.find(".page-header").exists()).toBe(true);
    expect(wrapper.text()).toContain(t("en-US", "nav.logs"));
    expect(wrapper.text()).toContain(t("en-US", "page.logsTitle"));
    expect(wrapper.find(".app-navigation__link--active").text()).toContain(t("en-US", "nav.logs"));
  });

  it("loads dashboard data when logs is opened directly and renders shared shell plus content", async () => {
    api.fetchConfig.mockResolvedValue({
      global: {
        event_buffer_size: 200,
        command_timeout_seconds: 20,
        default_cooldown_seconds: 60,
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
          ipv4: [],
          configured: true,
          configured_wan_id: "wan-main",
        },
      ],
    });

    router.push("/logs");
    await flushPromises();

    const wrapper = mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    await flushPromises();

    expect(api.fetchConfig).toHaveBeenCalled();
    expect(api.fetchEvents).toHaveBeenCalled();
    expect(wrapper.find(".app-shell__nav").exists()).toBe(true);
    expect(wrapper.text()).toContain(t("en-US", "page.logsTitle"));
    expect(wrapper.text()).toContain("Main WAN");
    expect(wrapper.text()).toContain("Main WAN healthy");
  });

  it("shows stream health in the logs page status pill after loading completes", async () => {
    router.push("/logs");
    await flushPromises();

    const pinia = createPinia();
    const wrapper = mount(App, {
      global: {
        plugins: [pinia, router],
      },
    });

    await flushPromises();

    const appStore = useAppStore();
    appStore.setStreamStatus("error");
    await flushPromises();

    expect(wrapper.text()).toContain(t("en-US", "status.streamError"));
  });
});
