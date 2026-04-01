import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";

import { fetchConfig } from "../api";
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
    json: async () => ({ code: "wan.not_found", message: "未找到 WAN 配置。" }),
  });

  await expect(fetchConfig()).rejects.toThrow("未找到 WAN 配置。");
});
