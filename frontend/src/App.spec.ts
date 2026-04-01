import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";

import { t } from "./i18n";
import App from "./App.vue";
import { router } from "./router";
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
