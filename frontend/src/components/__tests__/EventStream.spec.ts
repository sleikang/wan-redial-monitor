import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";

import EventStream from "../EventStream.vue";
import { useLocaleStore } from "../../stores/locale";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("shows only the newest compact event and a +N logs link when maxItems is 1", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/logs", component: { template: "<div>logs</div>" } }],
  });
  await router.push("/logs");
  await router.isReady();

  const wrapper = mount(EventStream, {
    global: {
      plugins: [router],
    },
    props: {
      compact: true,
      items: [
        { type: "config_saved", message: "saved latest" },
        { type: "config_backup_created", message: "backup ready" },
        { type: "monitoring_restarted", message: "older event" },
      ],
      totalCount: 50,
      maxItems: 1,
      showAllLink: true,
    },
  });

  expect(wrapper.text()).toContain("config_saved");
  expect(wrapper.text()).not.toContain("monitoring_restarted");
  expect(wrapper.text()).toContain("+49 more in logs");
  expect(wrapper.find('a[href="/logs"]').exists()).toBe(true);
});

test("renders localized event reasons from backend reason codes", async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/logs", component: { template: "<div>logs</div>" } }],
  });
  await router.push("/logs");
  await router.isReady();

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(EventStream, {
    global: {
      plugins: [router],
    },
    props: {
      items: [
        {
          type: "check_result",
          ok: false,
          reason_code: "monitor.check.ping.failed_with_details",
          reason_params: {
            target: "1.1.1.1",
            details: "request timed out",
          },
        },
      ],
    },
  });

  expect(wrapper.text()).toContain("ping 失败：1.1.1.1，详情：request timed out");
});
