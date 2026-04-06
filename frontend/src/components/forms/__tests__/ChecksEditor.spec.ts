import { mount } from "@vue/test-utils";
import { defineComponent, ref } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { expect, test } from "vitest";

import ChecksEditor from "../ChecksEditor.vue";
import { useLocaleStore } from "../../../stores/locale";

test("uses concise judgement mode labels", () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const wrapper = mount(ChecksEditor, {
    props: {
      modelValue: [],
      checkMode: "all",
    },
    global: {
      plugins: [pinia],
    },
  });

  expect(wrapper.text()).toContain("判定模式");
  expect(wrapper.text()).toContain("全部通过");
  expect(wrapper.text()).not.toContain("全部检测成功才算正常");
});

test("preserves textarea newlines while editing and commits cleaned lines on blur", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const Harness = defineComponent({
    components: { ChecksEditor },
    setup() {
      const checks = ref([
        {
          type: "ping" as const,
          enabled: true,
          targets: ["223.5.5.5"],
          timeout_seconds: 3,
        },
      ]);
      const checkMode = ref<"all" | "any">("all");

      return { checks, checkMode };
    },
    template:
      '<ChecksEditor v-model="checks" v-model:checkMode="checkMode" />',
  });

  const wrapper = mount(Harness, {
    global: {
      plugins: [pinia],
    },
  });

  const textarea = wrapper.get("textarea");
  await textarea.setValue("223.5.5.5\n");
  expect((textarea.element as HTMLTextAreaElement).value).toBe("223.5.5.5\n");

  await textarea.trigger("blur");
  const component = wrapper.getComponent(ChecksEditor);
  expect(component.props("modelValue")).toEqual([
    {
      type: "ping",
      enabled: true,
      targets: ["223.5.5.5"],
      timeout_seconds: 3,
    },
  ]);
});

test("switches textarea content immediately when draft scope changes", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);

  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  const firstChecks = [
    {
      type: "ping" as const,
      enabled: true,
      targets: ["223.5.5.5"],
      timeout_seconds: 3,
    },
  ];

  const secondChecks = [
    {
      type: "ping" as const,
      enabled: true,
      targets: ["1.1.1.1", "8.8.8.8"],
      timeout_seconds: 3,
    },
  ];

  const wrapper = mount(ChecksEditor, {
    props: {
      modelValue: firstChecks,
      checkMode: "all",
      draftScopeKey: "wan-main",
    },
    global: {
      plugins: [pinia],
    },
  });

  expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("223.5.5.5");

  await wrapper.setProps({
    modelValue: secondChecks,
    draftScopeKey: "wan-backup",
  });

  expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe("1.1.1.1\n8.8.8.8");
});
