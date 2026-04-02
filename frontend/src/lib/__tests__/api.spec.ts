import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";

import { fetchConfig, fetchSystemInterfaces } from "../api";
import { useLocaleStore } from "../../stores/locale";

const fetchMock = vi.fn();

vi.stubGlobal("fetch", fetchMock);

beforeEach(() => {
  setActivePinia(createPinia());
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ global: {}, wans: [] }),
  });
});

test("fetchConfig sends the resolved locale header", async () => {
  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  await fetchConfig();

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [, init] = fetchMock.mock.calls[0];
  expect(new Headers(init?.headers).get("X-Locale")).toBe("zh-CN");
});

test("fetchConfig surfaces localized backend messages on failure", async () => {
  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 404,
    json: async () => ({
      code: "wan.not_found",
      message: "\u672a\u627e\u5230 WAN \u914d\u7f6e\u3002",
    }),
  });

  await expect(fetchConfig()).rejects.toThrow("未找到 WAN 配置。");
});

test("fetchConfig falls back to backend message contract before legacy error field", async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 400,
    json: async () => ({
      code: "request.invalid_body",
      message: "Request body must be a valid JSON object.",
      error: "legacy error",
    }),
  });

  await expect(fetchConfig()).rejects.toThrow("Request body must be a valid JSON object.");
});

test("fetchSystemInterfaces uses the same api base and locale headers", async () => {
  const localeStore = useLocaleStore();
  localeStore.setLocaleMode("zh-CN");

  await fetchSystemInterfaces();

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/system/interfaces",
    expect.objectContaining({
      headers: expect.any(Headers),
    }),
  );
  const [, init] = fetchMock.mock.calls[0];
  expect(new Headers(init?.headers).get("X-Locale")).toBe("zh-CN");
});
