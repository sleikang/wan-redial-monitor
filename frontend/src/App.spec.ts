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
  fetchEvents: vi.fn(),
  fetchStatus: vi.fn(),
}));

const stream = vi.hoisted(() => ({
  connectEventStream: vi.fn(() => () => {}),
}));

vi.mock("./lib/api", () => api);
vi.mock("./lib/stream", () => stream);

beforeEach(() => {
  setActivePinia(createPinia());
  api.fetchConfig.mockResolvedValue({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
    },
    wans: [],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });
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

test("renders the monitor overview with WAN cards, event stream, and editor drawer", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const appStore = useAppStore();
  appStore.openWanEditor("wan-main");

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
        type: "recovered",
        wan_id: "wan-main",
        message: "Recovered after redial",
        ok: true,
        timestamp: "2026-04-01T08:00:00Z",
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
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.eyebrow"));
  expect(wrapper.text()).toContain(t("zh-CN", "drawer.close"));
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
