import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { expect, test } from "vitest";

import GlassSelect from "../GlassSelect.vue";

const options = [
  { value: "redial", label: "Redial" },
  { value: "restart_interface", label: "Restart interface" },
  { value: "custom_command", label: "Custom command" },
];

test("opens, selects an option, and closes when clicking outside", async () => {
  const wrapper = mount(GlassSelect, {
    attachTo: document.body,
    props: {
      modelValue: "redial",
      options,
      label: "Recovery action",
    },
  });

  expect(wrapper.find('[role="listbox"]').exists()).toBe(false);

  await wrapper.get('[data-glass-select-trigger]').trigger("click");
  expect(wrapper.find('[role="listbox"]').exists()).toBe(true);

  await wrapper.get('[data-glass-select-option="custom_command"]').trigger("click");

  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["custom_command"]);
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false);

  await wrapper.get('[data-glass-select-trigger]').trigger("click");
  expect(wrapper.find('[role="listbox"]').exists()).toBe(true);

  document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
  await nextTick();

  expect(wrapper.find('[role="listbox"]').exists()).toBe(false);
  wrapper.unmount();
});

test("supports arrow keys, enter to select, and escape to close", async () => {
  const wrapper = mount(GlassSelect, {
    props: {
      modelValue: "redial",
      options,
      label: "Recovery action",
    },
  });

  const trigger = wrapper.get('[data-glass-select-trigger]');

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(wrapper.find('[role="listbox"]').exists()).toBe(true);
  expect(wrapper.get('[data-glass-select-option="redial"]').attributes("aria-selected")).toBe("true");
  expect(wrapper.get('[data-glass-select-option="restart_interface"]').attributes("aria-selected")).toBe("false");
  expect(wrapper.get('[data-glass-select-option="restart_interface"]').classes()).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowUp" });
  expect(wrapper.get('[data-glass-select-option="redial"]').attributes("aria-selected")).toBe("true");
  expect(wrapper.get('[data-glass-select-option="redial"]').classes()).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowUp" });
  expect(wrapper.get('[data-glass-select-option="redial"]').attributes("aria-selected")).toBe("true");
  expect(wrapper.get('[data-glass-select-option="custom_command"]').attributes("aria-selected")).toBe("false");
  expect(wrapper.get('[data-glass-select-option="custom_command"]').classes()).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(wrapper.get('[data-glass-select-option="redial"]').attributes("aria-selected")).toBe("true");
  expect(wrapper.get('[data-glass-select-option="redial"]').classes()).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "Enter" });
  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["redial"]);
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false);

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(wrapper.find('[role="listbox"]').exists()).toBe(true);

  await trigger.trigger("keydown", { key: "Escape" });
  expect(wrapper.find('[role="listbox"]').exists()).toBe(false);
});
