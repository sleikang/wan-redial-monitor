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

  const trigger = wrapper.get('[data-glass-select-trigger]');
  expect(trigger.text()).toContain("Redial");
  expect(trigger.text()).not.toContain("Recovery action");
  expect(document.body.querySelector('[role="listbox"]')).toBeNull();

  await trigger.trigger("click");
  expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();

  (document.body.querySelector('[data-glass-select-option="custom_command"]') as HTMLButtonElement)?.click();
  await nextTick();

  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["custom_command"]);
  expect(document.body.querySelector('[role="listbox"]')).toBeNull();

  await wrapper.get('[data-glass-select-trigger]').trigger("click");
  expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();

  document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
  await nextTick();

  expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  wrapper.unmount();
});

test("supports arrow keys, enter to select, and escape to close", async () => {
  const wrapper = mount(GlassSelect, {
    attachTo: document.body,
    props: {
      modelValue: "redial",
      options,
      label: "Recovery action",
    },
  });

  const trigger = wrapper.get('[data-glass-select-trigger]');

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.getAttribute("aria-selected")).toBe("true");
  expect(document.body.querySelector('[data-glass-select-option="restart_interface"]')?.getAttribute("aria-selected")).toBe("false");
  expect(document.body.querySelector('[data-glass-select-option="restart_interface"]')?.className).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowUp" });
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.getAttribute("aria-selected")).toBe("true");
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.className).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowUp" });
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.getAttribute("aria-selected")).toBe("true");
  expect(document.body.querySelector('[data-glass-select-option="custom_command"]')?.getAttribute("aria-selected")).toBe("false");
  expect(document.body.querySelector('[data-glass-select-option="custom_command"]')?.className).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.getAttribute("aria-selected")).toBe("true");
  expect(document.body.querySelector('[data-glass-select-option="redial"]')?.className).toContain("glass-select__option--active");

  await trigger.trigger("keydown", { key: "Enter" });
  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["redial"]);
  expect(document.body.querySelector('[role="listbox"]')).toBeNull();

  await trigger.trigger("keydown", { key: "ArrowDown" });
  expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();

  await trigger.trigger("keydown", { key: "Escape" });
  expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  wrapper.unmount();
});
