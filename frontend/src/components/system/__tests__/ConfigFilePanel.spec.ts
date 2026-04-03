import { createPinia, setActivePinia } from "pinia";
import { mount } from "@vue/test-utils";
import { beforeEach, expect, test } from "vitest";

import ConfigFilePanel from "../ConfigFilePanel.vue";
import { useAppStore } from "../../../stores/app";
import { useLocaleStore } from "../../../stores/locale";
import { t } from "../../../i18n";
import type { GlobalConfig } from "../../../types";

function createGlobalConfig(): GlobalConfig {
  return {
    event_buffer_size: 200,
    command_timeout_seconds: 20,
    default_cooldown_seconds: 60,
    locale_mode: "auto",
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
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
});

test("renders real config metadata when the API payload is available", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const appStore = useAppStore();
  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  appStore.global = createGlobalConfig();
  appStore.wans = [];
  appStore.configFileMetadata = {
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 512,
    modified_at: "2026-04-02T09:00:00+00:00",
    sha256: "deadbeef",
  };

  const wrapper = mount(ConfigFilePanel, {
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.text()).toContain("/app/data/config.yaml");
  expect(wrapper.text()).toContain("deadbeef");
  expect(wrapper.text()).not.toContain(t("en-US", "system.config.metadataUnavailable"));
});
