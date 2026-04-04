import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { beforeEach, expect, test } from "vitest";

import { t } from "../../i18n";
import WanCard from "../WanCard.vue";
import { useLocaleStore } from "../../stores/locale";

beforeEach(() => {
  setActivePinia(createPinia());
});

test("renders localized labels in Chinese", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      editable: true,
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
        current_ip: null,
        consecutive_failures: 2,
        running: false,
      },
    },
  });

  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.edit"));
  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.interface"));
  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.unavailable"));
  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.failures"));
  expect(wrapper.text()).toContain(t("zh-CN", "wan.card.recovery"));
  expect(wrapper.text()).toContain(t("zh-CN", "wan.status.monitoring"));
});

test("hides the recovery summary in compact mode", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      compact: true,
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
        current_ip: null,
        consecutive_failures: 2,
        running: false,
      },
    },
  });

  expect(wrapper.text()).not.toContain(t("zh-CN", "wan.card.recovery"));
  expect(wrapper.classes()).toContain("wan-card");
  expect(wrapper.classes()).toContain("wan-card--compact");
});

test("shows a missing-interface status when the configured interface is absent", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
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
        current_ip: null,
        consecutive_failures: 0,
        running: false,
        interface_present: false,
      },
    },
  });

  expect(wrapper.text()).toContain(t("en-US", "wan.status.missing"));
  expect(wrapper.classes()).toContain("wan-card--missing");
});

test("shows recovery attempts in the current event buffer window", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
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
        current_ip: "192.0.2.10",
        consecutive_failures: 0,
        recovery_attempts_in_window: 12,
        running: true,
      } as never,
    },
  });

  expect(wrapper.text()).toContain("12");
});

test("keeps compact detail cards in two columns and scrolls long values", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(WanCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      compact: true,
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
        current_ip: "123.123.123.123/very/long/value",
        consecutive_failures: 1,
        recovery_attempts_in_window: 2,
        running: true,
      } as never,
    },
  });

  expect(wrapper.find(".wan-card__details").exists()).toBe(true);
  expect(wrapper.find(".wan-card__value-scroll").exists()).toBe(true);
  expect(wrapper.classes()).toContain("wan-card--compact");
});
