import { describe, expect, test } from "vitest";

import { normalizeLocale, resolveAutoLocale } from "../index";
import enUS from "../messages/en-US";
import zhCN from "../messages/zh-CN";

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

  test("keeps zh-CN and en-US translation keys in sync", () => {
    expect(Object.keys(zhCN).sort()).toEqual(Object.keys(enUS).sort());
  });
});
