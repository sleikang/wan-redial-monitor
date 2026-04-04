import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";

import { useThemeStore } from "../theme";

beforeEach(() => {
  setActivePinia(createPinia());
  document.documentElement.removeAttribute("data-theme");
});

test("resolves auto mode from prefers-color-scheme", () => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });

  const store = useThemeStore();
  store.startSystemThemeSync();
  store.setThemeMode("auto");

  expect(store.resolvedTheme).toBe("dark");
});

test("applies resolved theme to document element", () => {
  const store = useThemeStore();
  store.setThemeMode("light");

  expect(document.documentElement.dataset.theme).toBe("light");
});
