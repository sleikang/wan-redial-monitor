import { mount } from "@vue/test-utils";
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
