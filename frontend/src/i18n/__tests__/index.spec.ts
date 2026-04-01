import { describe, expect, test } from "vitest";

import { normalizeLocale, resolveAutoLocale } from "../index";

describe("locale resolution", () => {
  test("maps chinese browser locales to zh-CN", () => {
    expect(resolveAutoLocale("zh-SG")).toBe("zh-CN");
    expect(resolveAutoLocale("zh")).toBe("zh-CN");
  });

  test("falls back unknown locales to en-US", () => {
    expect(resolveAutoLocale("fr-FR")).toBe("en-US");
  });

  test("normalizes supported locale values", () => {
    expect(normalizeLocale("zh-cn")).toBe("zh-CN");
    expect(normalizeLocale("en-us")).toBe("en-US");
  });
});
