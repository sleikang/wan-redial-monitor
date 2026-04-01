import { mount } from "@vue/test-utils";

import App from "../../App.vue";

test("renders dashboard title", () => {
  const wrapper = mount(App);
  expect(wrapper.text()).toContain("WAN Monitor");
});
