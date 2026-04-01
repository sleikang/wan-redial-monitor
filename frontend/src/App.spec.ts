import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { beforeEach, expect, test, vi } from "vitest";

import App from "./App.vue";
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

test("renders the shell in Chinese when the locale is zh-CN", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(App, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.text()).toContain("WAN 监控");
  expect(wrapper.text()).toContain("OpenWrt 控制台");
  expect(wrapper.text()).toContain("事件流");
  expect(wrapper.text()).toContain("等待 WAN 检测、恢复动作和配置更新事件。");
});
