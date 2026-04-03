import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

import GlobalSettingsCard from "../settings/GlobalSettingsCard.vue";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig } from "../../types";

const baseGlobalConfig: GlobalConfig = {
  event_buffer_size: 200,
  command_timeout_seconds: 20,
  default_cooldown_seconds: 60,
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
    interface_discovery: "ip",
    ping: "ping",
    http: "uclient-fetch",
    restart_interface: "ifupdown",
    redial: "ifupdown",
  },
};

test("shows ssh fields only in ssh mode", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(GlobalSettingsCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      global: baseGlobalConfig,
    },
  });

  expect(wrapper.text()).not.toContain("SSH host");

  await wrapper.get('[data-test="connection-mode"]').setValue("ssh");

  expect(wrapper.text()).toContain("SSH host");
  expect(wrapper.text()).toContain("Private key");
});

test("submits the full tooling selection", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(GlobalSettingsCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      global: baseGlobalConfig,
    },
  });

  await wrapper.get('select[data-test="connection-mode"]').setValue("ssh");
  const selects = wrapper.findAll("select");
  await selects[2]?.setValue("ifstatus");
  await selects[3]?.setValue("ping");
  await selects[4]?.setValue("curl");
  await selects[5]?.setValue("ubus");
  await selects[6]?.setValue("ubus");

  await wrapper.get("form").trigger("submit.prevent");

  const emitted = wrapper.emitted("save");
  expect(emitted).toBeTruthy();
  expect(emitted?.[0]?.[0]).toMatchObject({
    system_connection: {
      mode: "ssh",
    },
    tooling: {
      interface_discovery: "ifstatus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ubus",
    },
  });
});

test("reset preserves a full nested global config object", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("en-US");

  const wrapper = mount(GlobalSettingsCard, {
    global: {
      plugins: [pinia],
    },
    props: {
      global: baseGlobalConfig,
    },
  });

  await wrapper.get('input[type="number"]').setValue("300");
  await wrapper.get('select[data-test="connection-mode"]').setValue("ssh");
  await wrapper.get('button[type="button"]').trigger("click");
  await wrapper.get("form").trigger("submit.prevent");

  const emitted = wrapper.emitted("save");
  expect(emitted?.[0]?.[0]).toEqual(baseGlobalConfig);
});
