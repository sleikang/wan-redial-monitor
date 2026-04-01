import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, expectTypeOf, test, vi } from "vitest";

import { useAppStore } from "../app";
import type { WanConfigPayload } from "../../types";

const api = vi.hoisted(() => ({
  fetchConfig: vi.fn(),
  fetchEvents: vi.fn(),
  fetchStatus: vi.fn(),
  patchWan: vi.fn(),
  saveConfig: vi.fn(),
}));

vi.mock("../../lib/api", () => api);

beforeEach(() => {
  setActivePinia(createPinia());
  api.fetchConfig.mockReset();
  api.fetchEvents.mockReset();
  api.fetchStatus.mockReset();
  api.patchWan.mockReset();
  api.saveConfig.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

test("saveWanPatch only accepts config payload fields", () => {
  const store = useAppStore();

  expectTypeOf(store.saveWanPatch).parameter(1).toEqualTypeOf<Partial<WanConfigPayload>>();
});

test("applies a WAN patch before the server responds", async () => {
  const store = useAppStore();
  store.wans = [
    {
      id: "wan-main",
      display_name: "Main WAN",
      enabled: true,
      interface_name: "wan",
      check_interval_seconds: 10,
      failure_threshold: 3,
      cooldown_seconds: 60,
      checks: [],
      recovery: { type: "redial", delay_seconds: 3 },
      current_ip: "198.51.100.9",
      consecutive_failures: 2,
      last_result: "stale",
      running: true,
    },
  ] as any;

  api.patchWan.mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve({ global: store.global, wans: store.wans }), 25)),
  );

  const savePromise = store.saveWanPatch("wan-main", {
    display_name: "Primary WAN",
    current_ip: "203.0.113.10",
  } as any);

  expect(store.wans[0].display_name).toBe("Primary WAN");
  expect(store.wans[0].current_ip).toBe("198.51.100.9");

  await savePromise;
  expect(api.patchWan).toHaveBeenCalledWith("wan-main", {
    id: "wan-main",
    enabled: true,
    display_name: "Primary WAN",
    interface_name: "wan",
    check_interval_seconds: 10,
    failure_threshold: 3,
    cooldown_seconds: 60,
    checks: [],
    recovery: { type: "redial", delay_seconds: 3 },
  });
});

test("rolls back an optimistic WAN patch on failure", async () => {
  const store = useAppStore();
  store.wans = [
    {
      id: "wan-main",
      display_name: "Main WAN",
      enabled: true,
      interface_name: "wan",
      check_interval_seconds: 10,
      failure_threshold: 3,
      cooldown_seconds: 60,
      checks: [],
      recovery: { type: "redial", delay_seconds: 3 },
    },
  ] as any;

  api.patchWan.mockRejectedValueOnce(new Error("save failed"));

  await expect(store.saveWanPatch("wan-main", { display_name: "Primary WAN" })).rejects.toThrow(
    "save failed",
  );

  expect(store.wans[0].display_name).toBe("Main WAN");
  expect(store.error).toBe("save failed");
});

test("clears a stale save error when a retry succeeds", async () => {
  const store = useAppStore();
  store.error = "old failure";
  store.wans = [
    {
      id: "wan-main",
      display_name: "Main WAN",
      enabled: true,
      interface_name: "wan",
      check_interval_seconds: 10,
      failure_threshold: 3,
      cooldown_seconds: 60,
      checks: [],
      recovery: { type: "redial", delay_seconds: 3 },
    },
  ] as any;

  api.patchWan.mockResolvedValueOnce({
    global: store.global,
    wans: store.wans,
  });

  await store.saveWanPatch("wan-main", { display_name: "Primary WAN" });

  expect(store.error).toBeNull();
});
