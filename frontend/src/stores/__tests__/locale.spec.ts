import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";

import { useLocaleStore } from "../locale";

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
});

test("uses auto mode by default", () => {
  const store = useLocaleStore();

  expect(store.localeMode).toBe("auto");
});

test("persists manual locale selection", () => {
  const store = useLocaleStore();

  store.setLocaleMode("zh-CN");

  expect(localStorage.getItem("wan-monitor.localeMode")).toBe("zh-CN");
});

test("resolves auto mode from the browser locale", () => {
  const store = useLocaleStore();

  store.setBrowserLocale("zh-SG");

  expect(store.resolvedLocale).toBe("zh-CN");
});
