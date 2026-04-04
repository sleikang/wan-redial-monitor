import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

import GlobalSettingsCard from "../settings/GlobalSettingsCard.vue";
import GlassSelect from "../ui/GlassSelect.vue";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig } from "../../types";

const baseGlobalConfig: GlobalConfig = {
  event_buffer_size: 200,
  command_timeout_seconds: 20,
  default_cooldown_seconds: 60,
  locale_mode: "auto",
  theme_mode: "auto",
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

  expect(wrapper.find("select").exists()).toBe(false);
  expect(wrapper.findAllComponents(GlassSelect)).toHaveLength(7);

  await wrapper.findAllComponents(GlassSelect)[2]!.vm.$emit("update:modelValue", "ssh");
  await wrapper.vm.$nextTick();

  expect(wrapper.text()).toContain("SSH host");
  expect(wrapper.findAllComponents(GlassSelect)).toHaveLength(9);

  await wrapper.findAllComponents(GlassSelect)[3]!.vm.$emit("update:modelValue", "key");
  await wrapper.vm.$nextTick();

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

  const selectsBeforeSsh = wrapper.findAllComponents(GlassSelect);
  await selectsBeforeSsh[2]!.vm.$emit("update:modelValue", "ssh");
  await wrapper.vm.$nextTick();

  const selects = wrapper.findAllComponents(GlassSelect);
  await selects[0]!.vm.$emit("update:modelValue", "zh-CN");
  await selects[4]!.vm.$emit("update:modelValue", "ip");
  await selects[5]!.vm.$emit("update:modelValue", "ping");
  await selects[6]!.vm.$emit("update:modelValue", "curl");
  await selects[7]!.vm.$emit("update:modelValue", "ubus");
  await selects[8]!.vm.$emit("update:modelValue", "ifup");

  await wrapper.get("form").trigger("submit.prevent");

  const emitted = wrapper.emitted("save");
  expect(emitted).toBeTruthy();
  expect(emitted?.[0]?.[0]).toMatchObject({
    system_connection: {
      mode: "ssh",
    },
    locale_mode: "zh-CN",
    tooling: {
      interface_discovery: "ip",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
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
  await wrapper.findAllComponents(GlassSelect)[2]!.vm.$emit("update:modelValue", "ssh");
  await wrapper.vm.$nextTick();
  await wrapper.get(".secondary-button").trigger("click");
  await wrapper.vm.$nextTick();
  await wrapper.get("form").trigger("submit.prevent");

  const emitted = wrapper.emitted("save");
  expect(emitted?.[0]?.[0]).toEqual(baseGlobalConfig);
});

test("host mode constrains recovery tooling and ssh mode exposes ifup options", async () => {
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

  const hostSelects = wrapper.findAllComponents(GlassSelect);
  expect(hostSelects).toHaveLength(7);
  expect(hostSelects[6]!.props("options")).toEqual([{ value: "ubus", label: "ubus" }]);

  await hostSelects[2]!.vm.$emit("update:modelValue", "ssh");
  await wrapper.vm.$nextTick();

  const sshSelects = wrapper.findAllComponents(GlassSelect);
  expect(sshSelects).toHaveLength(9);
  expect(sshSelects[7]!.props("options")).toEqual([
    { value: "ubus", label: "ubus" },
    { value: "ifdown_ifup", label: "ifdown / ifup" },
  ]);
  expect(sshSelects[8]!.props("options")).toEqual([{ value: "ifup", label: "ifup" }]);
});

test("includes locale mode in saved global settings", async () => {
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

  await wrapper.findAllComponents(GlassSelect)[0]!.vm.$emit("update:modelValue", "en-US");
  await wrapper.get("form").trigger("submit.prevent");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    locale_mode: "en-US",
  });
});

test("includes theme mode in saved global settings", async () => {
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

  await wrapper.findAllComponents(GlassSelect)[1]!.vm.$emit("update:modelValue", "dark");
  await wrapper.get("form").trigger("submit.prevent");

  expect(wrapper.emitted("save")?.[0]?.[0]).toMatchObject({
    theme_mode: "dark",
  });
});
