import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";

import App from "../../App.vue";
import { t } from "../../i18n";
import { router } from "../../router";
import { useLocaleStore } from "../../stores/locale";
import SystemHeader from "../SystemHeader.vue";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("renders the four primary sections and the shared monitor header", async () => {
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

  const navigationLabels = wrapper
    .findAll(".app-navigation__link")
    .map((link) => link.text());

  expect(navigationLabels).toEqual([
    t("zh-CN", "nav.monitor"),
    t("zh-CN", "nav.settings"),
    t("zh-CN", "nav.logs"),
    t("zh-CN", "nav.system"),
  ]);
  expect(wrapper.text()).toContain(t("zh-CN", "app.title"));
  expect(wrapper.text()).toContain(t("zh-CN", "app.subtitle"));
  expect(wrapper.text()).toContain(t("zh-CN", "page.monitorStatus"));
});

test("announces the locale switch as a radiogroup", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(SystemHeader, {
    global: {
      plugins: [pinia],
    },
    props: {
      title: "WAN Monitor",
      subtitle: "Monitor connectivity",
      connectionState: "Live",
      wanCount: 2,
      activeWanCount: 1,
      eventCount: 3,
      localeMode: "en-US",
    },
  });

  const localeGroup = wrapper.get('[role="radiogroup"]');
  const localeOptions = wrapper.findAll('[role="radio"]');

  expect(localeGroup.attributes("aria-label")).toBe(t("en-US", "header.localeLabel"));
  expect(localeOptions).toHaveLength(3);
  expect(localeOptions[2].attributes("aria-checked")).toBe("true");
  expect(localeOptions[2].attributes("tabindex")).toBe("0");

  await localeOptions[2].trigger("keydown", { key: "ArrowRight" });

  expect(wrapper.emitted("locale-change")?.[0]).toEqual(["auto"]);
});
