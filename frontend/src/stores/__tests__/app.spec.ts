import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, expectTypeOf, test, vi } from "vitest";

import { useAppStore } from "../app";
import type { AppConfigPayload, GlobalConfig, WanConfig, WanConfigPayload } from "../../types";

const api = vi.hoisted(() => ({
  fetchConfig: vi.fn(),
  fetchSystemInterfaces: vi.fn(),
  fetchSystemRuntime: vi.fn(),
  fetchSystemConfigFile: vi.fn(),
  fetchSystemMaintenance: vi.fn(),
  runSystemMaintenance: vi.fn(),
  fetchEvents: vi.fn(),
  fetchStatus: vi.fn(),
  patchWan: vi.fn(),
  saveConfig: vi.fn(),
}));

vi.mock("../../lib/api", () => api);

function createWan(overrides: Partial<WanConfig> = {}): WanConfig {
  return {
    id: "wan-main",
    display_name: "Main WAN",
    enabled: true,
    interface_name: "wan",
    device_name: "eth0.2",
    check_interval_seconds: 10,
    failure_threshold: 3,
    cooldown_seconds: 60,
    checks: [],
    recovery: { type: "redial", delay_seconds: 3 },
    ...overrides,
  };
}

function createGlobalConfig(overrides: Partial<GlobalConfig> = {}): GlobalConfig {
  return {
    event_buffer_size: 200,
    command_timeout_seconds: 20,
    default_cooldown_seconds: 60,
    locale_mode: "auto",
    theme_mode: "auto",
    system_connection: {
      mode: "host",
      ssh: {
        host: "",
        port: 22,
        username: "",
        auth_type: "password",
        password: null,
        private_key: null,
        passphrase: null,
      },
    },
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ubus",
      redial: "ifup",
    },
    ...overrides,
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
  api.fetchConfig.mockReset();
  api.fetchSystemInterfaces.mockReset();
  api.fetchSystemRuntime.mockReset();
  api.fetchSystemConfigFile.mockReset();
  api.fetchSystemMaintenance.mockReset();
  api.runSystemMaintenance.mockReset();
  api.fetchEvents.mockReset();
  api.fetchStatus.mockReset();
  api.patchWan.mockReset();
  api.saveConfig.mockReset();
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [],
    source: "none",
    errors: [],
    capabilities: {},
  });
  api.fetchSystemRuntime.mockResolvedValue(null);
  api.fetchSystemConfigFile.mockResolvedValue(null);
  api.fetchSystemMaintenance.mockResolvedValue({ actions: [] });
  api.fetchEvents.mockResolvedValue({
    items: [],
    next_cursor: null,
    previous_cursor: null,
    has_more: false,
    has_next: false,
    has_previous: false,
    total: 0,
    filtered_total: 0,
  });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });
});

afterEach(() => {
  vi.clearAllMocks();
});

test("saveWanPatch only accepts config payload fields", () => {
  const store = useAppStore();

  expectTypeOf(store.saveWanPatch).parameter(1).toEqualTypeOf<Partial<WanConfigPayload>>();
});

test("saveWholeConfig only accepts config payload fields", () => {
  const store = useAppStore();

  expectTypeOf(store.saveWholeConfig).parameter(0).toEqualTypeOf<AppConfigPayload>();
});

test("normalizes missing theme_mode to auto", () => {
  const store = useAppStore();

  store.setConfig({
    global: {
      event_buffer_size: 200,
      command_timeout_seconds: 20,
      default_cooldown_seconds: 60,
      locale_mode: "auto",
      system_connection: {
        mode: "host",
        ssh: {
          host: "",
          port: 22,
          username: "",
          auth_type: "password",
          password: null,
          private_key: null,
          passphrase: null,
        },
      },
      tooling: {
        interface_discovery: "ubus",
        ping: "ping",
        http: "curl",
        restart_interface: "ubus",
        redial: "ifup",
      },
    },
    wans: [],
  } as AppConfigPayload);

  expect(store.global.theme_mode).toBe("auto");
});

test("includes theme_mode in full-config saves", async () => {
  const store = useAppStore();
  store.global = createGlobalConfig({ theme_mode: "auto" });
  const nextGlobal = createGlobalConfig({ theme_mode: "dark" });
  api.saveConfig.mockResolvedValue({
    global: nextGlobal,
    wans: [],
  });

  await store.saveWholeConfig({ global: nextGlobal, wans: [] });

  expect(api.saveConfig).toHaveBeenCalledWith(
    expect.objectContaining({
      global: expect.objectContaining({ theme_mode: "dark" }),
    }),
  );
});

test("tracks whether the settings workspace is focused on global settings or a WAN", () => {
  const store = useAppStore();

  expect(store.selectedSettingsTab).toBe("global");

  store.openWanEditor("wan-main");
  expect(store.selectedSettingsTab).toBe("wan");

  store.openGlobalSettings();
  expect(store.selectedSettingsTab).toBe("global");
  expect(store.selectedWanId).toBe("wan-main");
});

test("ensureDashboardLoaded avoids duplicate full loads and skips once data exists", async () => {
  const store = useAppStore();
  const deferred = {
    resolveConfig: undefined as ((value: AppConfigPayload) => void) | undefined,
  };

  api.fetchConfig.mockImplementation(
    () =>
      new Promise<AppConfigPayload>((resolve) => {
        deferred.resolveConfig = resolve;
      }),
  );
  api.fetchSystemInterfaces.mockResolvedValue({ items: [], source: "none", errors: [] });
  api.fetchSystemRuntime.mockResolvedValue({
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  });
  api.fetchSystemConfigFile.mockResolvedValue({
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 24,
    modified_at: "2026-04-02T08:00:00+00:00",
    sha256: "abc123",
  });
  api.fetchSystemMaintenance.mockResolvedValue({
    actions: [
      { id: "reload-runtime", supported: true, running: false },
      { id: "restart-monitoring", supported: true, running: false },
      { id: "create-backup", supported: true, running: false },
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });

  const firstLoad = store.ensureDashboardLoaded();
  const secondLoad = store.ensureDashboardLoaded();

  expect(api.fetchConfig).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemInterfaces).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemRuntime).toHaveBeenCalledTimes(0);
  expect(api.fetchSystemConfigFile).toHaveBeenCalledTimes(0);
  expect(api.fetchSystemMaintenance).toHaveBeenCalledTimes(0);
  expect(api.fetchEvents).toHaveBeenCalledTimes(0);
  expect(api.fetchStatus).toHaveBeenCalledTimes(0);
  expect(store.dashboardLoadPromise).not.toBeNull();

  deferred.resolveConfig?.({
    global: createGlobalConfig(),
    wans: [],
  });

  await Promise.all([firstLoad, secondLoad]);

  expect(store.hasLoadedDashboard).toBe(true);

  await store.ensureDashboardLoaded();

  expect(api.fetchConfig).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemInterfaces).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemRuntime).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemConfigFile).toHaveBeenCalledTimes(1);
  expect(api.fetchSystemMaintenance).toHaveBeenCalledTimes(1);
  expect(api.fetchEvents).toHaveBeenCalledTimes(1);
  expect(api.fetchStatus).toHaveBeenCalledTimes(1);
});

test("loads discovered interfaces into app state and runtime summary", async () => {
  const store = useAppStore();
  api.fetchConfig.mockResolvedValue({
    global: createGlobalConfig(),
    wans: [
      createWan({
        id: "wan-main",
        display_name: "Main WAN",
        interface_name: "wan",
      }),
      createWan({
        id: "wan-backup",
        display_name: "Backup WAN",
        interface_name: "wwan",
        enabled: false,
      }),
    ],
  });
  api.fetchSystemInterfaces.mockResolvedValue({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0.2",
        is_up: true,
        ipv4: ["192.0.2.10"],
        configured: true,
        configured_wan_id: "wan-main",
      },
      {
        interface_name: "fiber_primary",
        device_name: "eth1.20",
        is_up: true,
        ipv4: [],
        configured: false,
        configured_wan_id: null,
      },
      {
        interface_name: "wwan",
        device_name: "wwan0",
        is_up: false,
        ipv4: [],
        configured: true,
        configured_wan_id: "wan-backup",
      },
    ],
    source: "ip-json",
    errors: ["ubus unavailable: missing command"],
  });
  api.fetchSystemRuntime.mockResolvedValue({
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  });
  api.fetchSystemConfigFile.mockResolvedValue({
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 512,
    modified_at: "2026-04-02T09:00:00+00:00",
    sha256: "deadbeef",
  });
  api.fetchSystemMaintenance.mockResolvedValue({
    actions: [
      { id: "reload-runtime", supported: true, running: false },
      { id: "restart-monitoring", supported: true, running: false },
      { id: "create-backup", supported: true, running: false },
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [{ type: "status", message: "ok" }, { type: "status", message: "warn" }] });
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      createWan({
        id: "wan-main",
        display_name: "Main WAN",
        interface_name: "wan",
        running: true,
        current_ip: "192.0.2.10",
      }),
      createWan({
        id: "wan-backup",
        display_name: "Backup WAN",
        interface_name: "wwan",
        enabled: false,
        running: false,
        interface_present: true,
      }),
    ],
  });

  await store.loadDashboard();

  expect(store.wans).toMatchObject([
    createWan({
      id: "wan-main",
      display_name: "Main WAN",
      interface_name: "wan",
      recovery: { type: "restart_interface", delay_seconds: 3 },
      running: true,
      current_ip: "192.0.2.10",
    }),
    createWan({
      id: "wan-backup",
      display_name: "Backup WAN",
      interface_name: "wwan",
      enabled: false,
      recovery: { type: "restart_interface", delay_seconds: 3 },
      running: false,
      interface_present: true,
    }),
  ]);

  expect(store.discoveredInterfaces).toEqual([
    {
      interfaceName: "wan",
      deviceName: "eth0.2",
      physicalDeviceName: null,
      isUp: true,
      ipv4: ["192.0.2.10"],
      configured: true,
      configuredWanId: "wan-main",
      wanCount: 1,
      wanNames: ["Main WAN"],
      runningWanCount: 1,
      enabledWanCount: 1,
      currentIp: "192.0.2.10",
    },
    {
      interfaceName: "fiber_primary",
      deviceName: "eth1.20",
      physicalDeviceName: null,
      isUp: true,
      ipv4: [],
      configured: false,
      configuredWanId: null,
      wanCount: 0,
      wanNames: [],
      runningWanCount: 0,
      enabledWanCount: 0,
      currentIp: null,
    },
    {
      interfaceName: "wwan",
      deviceName: "wwan0",
      physicalDeviceName: null,
      isUp: false,
      ipv4: [],
      configured: true,
      configuredWanId: "wan-backup",
      wanCount: 1,
      wanNames: ["Backup WAN"],
      runningWanCount: 0,
      enabledWanCount: 0,
      currentIp: null,
    },
  ]);
  expect(store.systemRuntimeSummary).toEqual({
    totalWanCount: 2,
    enabledWanCount: 1,
    runningWanCount: 1,
    pausedWanCount: 1,
    discoveredInterfaceCount: 3,
    eventCount: 2,
    streamStatus: "idle",
    hasConfig: true,
    hasError: false,
  });
  expect(store.runtimeMetadata).toEqual({
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  });
  expect(store.configFileMetadata?.sha256).toBe("deadbeef");
  expect(store.maintenanceActions).toEqual([
    { id: "reload-runtime", supported: true, running: false },
    { id: "restart-monitoring", supported: true, running: false },
    { id: "create-backup", supported: true, running: false },
  ]);
  expect(store.interfaceDiscoverySource).toBe("ip-json");
  expect(store.interfaceDiscoveryErrors).toEqual(["ubus unavailable: missing command"]);
});

test("runMaintenanceAction marks the action busy and refreshes system metadata", async () => {
  const store = useAppStore();
  store.runtimeMetadata = {
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  };
  store.configFileMetadata = {
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 24,
    modified_at: "2026-04-02T08:00:00+00:00",
    sha256: "before",
  };
  store.maintenanceActions = [
    { id: "reload-runtime", supported: true, running: false },
    { id: "restart-monitoring", supported: true, running: false },
  ];
  store.wans = [createWan({ display_name: "Old WAN" })];

  api.runSystemMaintenance.mockResolvedValue({ action: "reload-runtime", ok: true, wan_count: 1 });
  api.fetchConfig.mockResolvedValue({
    global: store.global,
    wans: [createWan({ display_name: "Primary WAN" })],
  });
  api.fetchSystemInterfaces.mockResolvedValue({ items: [], source: "none", errors: [] });
  api.fetchSystemRuntime.mockResolvedValue(store.runtimeMetadata);
  api.fetchSystemConfigFile.mockResolvedValue({
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 24,
    modified_at: "2026-04-02T08:05:00+00:00",
    sha256: "after",
  });
  api.fetchSystemMaintenance.mockResolvedValue({
    actions: [
      { id: "reload-runtime", supported: true, running: false },
      { id: "restart-monitoring", supported: true, running: false },
    ],
  });
  api.fetchEvents.mockResolvedValue({ items: [] });
  api.fetchStatus.mockResolvedValue({ running_wan_ids: [], wans: [] });

  const actionPromise = store.runMaintenanceAction("reload-runtime");

  expect(store.maintenanceActions[0]).toEqual({
    id: "reload-runtime",
    supported: true,
    running: true,
  });

  await actionPromise;

  expect(api.runSystemMaintenance).toHaveBeenCalledWith("reload-runtime");
  expect(store.wans[0].display_name).toBe("Primary WAN");
  expect(store.configFileMetadata?.sha256).toBe("after");
  expect(store.maintenanceActions[0].running).toBe(false);
});

test("saveWholeConfig tracks in-flight state, surfaces errors, and ignores duplicate submissions", async () => {
  const store = useAppStore();
  const saveDeferred = {
    resolve: undefined as ((value: AppConfigPayload) => void) | undefined,
    reject: undefined as ((reason?: unknown) => void) | undefined,
  };

  api.saveConfig.mockImplementation(
    () =>
      new Promise<AppConfigPayload>((resolve, reject) => {
        saveDeferred.resolve = resolve;
        saveDeferred.reject = reject;
      }),
  );

  const payload = {
    global: createGlobalConfig({
      event_buffer_size: 300,
      command_timeout_seconds: 25,
      default_cooldown_seconds: 90,
    }),
    wans: [],
  };

  const firstSave = store.saveWholeConfig(payload);
  expect(store.savingGlobalConfig).toBe(true);
  expect(store.error).toBeNull();

  const duplicateSave = store.saveWholeConfig(payload);
  await Promise.resolve();
  expect(api.saveConfig).toHaveBeenCalledTimes(1);

  saveDeferred.reject?.(new Error("global save failed"));
  await expect(firstSave).rejects.toThrow("global save failed");
  await expect(duplicateSave).rejects.toThrow("global save failed");

  expect(store.savingGlobalConfig).toBe(false);
  expect(store.error).toBe("global save failed");
});

test("applies a WAN patch before the server responds", async () => {
  const store = useAppStore();
  store.wans = [
    createWan({
      current_ip: "198.51.100.9",
      consecutive_failures: 2,
      last_result: "stale",
      running: true,
    }),
  ];

  api.patchWan.mockImplementation(
    () =>
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              global: store.global,
              wans: [createWan({ display_name: "Primary WAN" })],
            }),
          25,
        ),
      ),
  );
  api.fetchStatus.mockResolvedValueOnce({
    running_wan_ids: ["wan-main"],
    wans: [
      createWan({
        id: "wan-main",
        display_name: "Primary WAN",
        current_ip: "198.51.100.9",
        consecutive_failures: 2,
        last_result: "stale",
        running: true,
      }),
    ],
  });

  const savePromise = store.saveWanPatch("wan-main", {
    display_name: "Primary WAN",
  });

  expect(store.wans[0].display_name).toBe("Primary WAN");
  expect(store.wans[0].current_ip).toBe("198.51.100.9");

  await savePromise;
  expect(api.patchWan).toHaveBeenCalledWith("wan-main", {
    display_name: "Primary WAN",
  });
  expect(store.wans[0].current_ip).toBe("198.51.100.9");
  expect(store.wans[0].consecutive_failures).toBe(2);
  expect(store.wans[0].last_result).toBe("stale");
  expect(store.wans[0].running).toBe(true);
});

test("rolls back an optimistic WAN patch on failure", async () => {
  const store = useAppStore();
  store.wans = [createWan()];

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
  store.wans = [createWan()];

  api.patchWan.mockResolvedValueOnce({
    global: store.global,
    wans: [createWan({ display_name: "Primary WAN" })],
  });

  await store.saveWanPatch("wan-main", { display_name: "Primary WAN" });

  expect(store.error).toBeNull();
});

test("saveWholeConfig strips runtime and nested WAN fields before saving", async () => {
  const store = useAppStore();
  store.wans = [
    createWan({
      current_ip: "198.51.100.9",
      consecutive_failures: 2,
      last_result: "stale",
      running: true,
    }),
  ];
  const config = {
    global: {
      ...store.global,
      extra_global_field: "ignored",
    },
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        device_name: "eth0.2",
        runtime_interface_name: null,
        check_mode: "all",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [
          {
            type: "http",
            enabled: true,
            urls: ["https://example.com"],
            timeout_seconds: 5,
            allowed_status_codes: [200, 204],
            extra_check_field: "ignored",
          },
        ],
        recovery: {
          type: "custom_command",
          delay_seconds: 7,
          command: "echo ok",
          extra_recovery_field: "ignored",
        },
        current_ip: "198.51.100.9",
        consecutive_failures: 2,
        last_result: "stale",
        running: true,
      },
    ],
  } as AppConfigPayload & {
    wans: Array<
      WanConfig & {
        current_ip: string;
        consecutive_failures: number;
        last_result: string;
        running: boolean;
        checks: Array<WanConfigPayload["checks"][number] & { extra_check_field: string }>;
        recovery: WanConfigPayload["recovery"] & { extra_recovery_field: string };
      }
    >;
  };

  api.saveConfig.mockResolvedValueOnce({
    global: store.global,
    wans: [createWan()],
  });
  api.fetchStatus.mockResolvedValueOnce({
    running_wan_ids: ["wan-main"],
    wans: [
      createWan({
        id: "wan-main",
        current_ip: "198.51.100.9",
        consecutive_failures: 2,
        last_result: "stale",
        running: true,
      }),
    ],
  });

  await store.saveWholeConfig(config);

  expect(api.saveConfig).toHaveBeenCalledWith({
    global: { ...store.global },
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        device_name: "eth0.2",
        runtime_interface_name: null,
        check_mode: "all",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [
          {
            type: "http",
            enabled: true,
            urls: ["https://example.com"],
            timeout_seconds: 5,
            allowed_status_codes: [200, 204],
          },
        ],
        recovery: {
          type: "custom_command",
          delay_seconds: 7,
          command: "echo ok",
        },
      },
    ],
  });
  expect(store.wans[0].current_ip).toBe("198.51.100.9");
  expect(store.wans[0].consecutive_failures).toBe(2);
  expect(store.wans[0].last_result).toBe("stale");
  expect(store.wans[0].running).toBe(true);
});

test("saveWanPatch strips nested runtime fields from checks and recovery", async () => {
  const store = useAppStore();
  store.wans = [createWan()];
  const patch = {
    checks: [
      {
        type: "http",
        enabled: true,
        urls: ["https://example.com"],
        timeout_seconds: 5,
        allowed_status_codes: [200, 204],
        extra_check_field: "ignored",
      },
    ],
    recovery: {
      type: "custom_command",
      delay_seconds: 7,
      command: "echo ok",
      extra_recovery_field: "ignored",
    },
  } as {
    checks: Array<WanConfigPayload["checks"][number] & { extra_check_field: string }>;
    recovery: WanConfigPayload["recovery"] & { extra_recovery_field: string };
  };

  api.patchWan.mockResolvedValueOnce({
    global: store.global,
    wans: [createWan({ checks: patch.checks, recovery: patch.recovery })],
  });

  await store.saveWanPatch("wan-main", patch);

  expect(api.patchWan).toHaveBeenCalledWith("wan-main", {
    checks: [
      {
        type: "http",
        enabled: true,
        urls: ["https://example.com"],
        timeout_seconds: 5,
        allowed_status_codes: [200, 204],
      },
    ],
    recovery: {
      type: "custom_command",
      delay_seconds: 7,
      command: "echo ok",
    },
  });
});

test("saveWanPatch skips the API call when sanitization removes everything", async () => {
  const store = useAppStore();
  store.wans = [createWan({ current_ip: "198.51.100.9" })];

  await store.saveWanPatch("wan-main", {});

  expect(api.patchWan).not.toHaveBeenCalled();
  expect(store.savingWanId).toBeNull();
  expect(store.error).toBeNull();
});

test("saveWanPatch skips the API call for unchanged config fields", async () => {
  const store = useAppStore();
  store.wans = [createWan()];

  await store.saveWanPatch("wan-main", {
    display_name: "Main WAN",
    failure_threshold: 3,
  });

  expect(api.patchWan).not.toHaveBeenCalled();
});

test("saveWanPatch skips the API call for runtime-only patch fields", async () => {
  const store = useAppStore();
  store.wans = [createWan({ current_ip: "198.51.100.9", running: true })];

  await store.saveWanPatch("wan-main", {
    current_ip: "203.0.113.9",
    running: false,
  } as never);

  expect(api.patchWan).not.toHaveBeenCalled();
  expect(store.wans[0].current_ip).toBe("198.51.100.9");
  expect(store.wans[0].running).toBe(true);
});

test("saveWanPatch ignores id changes and still rolls back other fields on failure", async () => {
  const store = useAppStore();
  store.wans = [createWan()];

  api.patchWan.mockRejectedValueOnce(new Error("save failed"));

  await expect(
    store.saveWanPatch("wan-main", {
      id: "wan-renamed",
      display_name: "Primary WAN",
    }),
  ).rejects.toThrow("save failed");

  expect(api.patchWan).toHaveBeenCalledWith("wan-main", {
    display_name: "Primary WAN",
  });
  expect(store.wans[0].id).toBe("wan-main");
  expect(store.wans[0].display_name).toBe("Main WAN");
});

test("rolls back nested check arrays after a failed optimistic save", async () => {
  const store = useAppStore();
  store.wans = [
    createWan({
      checks: [
        {
          type: "ping",
          enabled: true,
          targets: ["1.1.1.1"],
          timeout_seconds: 3,
        },
      ],
    }),
  ];

  api.patchWan.mockImplementation(async () => {
    const firstCheck = store.wans[0].checks[0];
    if (firstCheck.type === "ping") {
      firstCheck.targets.push("9.9.9.9");
    }
    throw new Error("save failed");
  });

  await expect(
    store.saveWanPatch("wan-main", {
      checks: [
        {
          type: "ping",
          enabled: true,
          targets: ["8.8.8.8"],
          timeout_seconds: 3,
        },
      ],
    }),
  ).rejects.toThrow("save failed");

  const firstCheck = store.wans[0].checks[0];
  expect(firstCheck.type).toBe("ping");
  if (firstCheck.type === "ping") {
    expect(firstCheck.targets).toEqual(["1.1.1.1"]);
  }
});

test("records a success toast after saving global settings", async () => {
  const store = useAppStore();
  api.saveConfig.mockResolvedValueOnce({
    global: createGlobalConfig({
      event_buffer_size: 240,
      command_timeout_seconds: 22,
      default_cooldown_seconds: 80,
    }),
    wans: [],
  });

  await store.saveWholeConfig({
    global: createGlobalConfig({
      event_buffer_size: 240,
      command_timeout_seconds: 22,
      default_cooldown_seconds: 80,
    }),
    wans: [],
  });

  expect(store.feedback?.kind).toBe("success");
  expect(store.feedback?.message).toBeTruthy();
});

test("saveWholeConfig refreshes interfaces and runtime details immediately after a mode change", async () => {
  const store = useAppStore();
  api.saveConfig.mockResolvedValueOnce({
    global: createGlobalConfig({
      system_connection: {
        mode: "ssh",
        ssh: {
          host: "192.168.1.1",
          port: 22,
          username: "root",
          auth_type: "password",
          password: "secret",
          private_key: "PRIVATE KEY",
          passphrase: "phrase",
        },
      },
    }),
    wans: [createWan()],
  });
  api.fetchSystemInterfaces.mockResolvedValueOnce({
    items: [
      {
        interface_name: "wan",
        device_name: "eth0",
        is_up: true,
        ipv4: ["192.0.2.10"],
        configured: true,
        configured_wan_id: "wan-main",
      },
    ],
    source: "ubus",
    errors: [],
    connection_mode: "ssh",
    tooling: {
      interface_discovery: "ubus",
      ping: "ping",
      http: "curl",
      restart_interface: "ifdown_ifup",
      redial: "ifup",
    },
  });
  api.fetchEvents.mockResolvedValueOnce({
    items: [],
    total: 0,
    filtered_total: 0,
    next_cursor: null,
    previous_cursor: null,
    has_more: false,
    has_next: false,
    has_previous: false,
  });
  api.fetchStatus.mockResolvedValueOnce({ running_wan_ids: [], wans: [] });
  api.fetchSystemRuntime.mockResolvedValueOnce({
    app_name: "wan-redial-monitor",
    version: "0.1.0",
    config_path: "/app/data/config.yaml",
  });
  api.fetchSystemConfigFile.mockResolvedValueOnce({
    path: "/app/data/config.yaml",
    exists: true,
    size_bytes: 24,
    modified_at: "2026-04-03T04:00:00+00:00",
    sha256: "abc123",
  });
  api.fetchSystemMaintenance.mockResolvedValueOnce({ actions: [] });

  await store.saveWholeConfig({
    global: createGlobalConfig({
      system_connection: {
        mode: "ssh",
        ssh: {
          host: "192.168.1.1",
          port: 22,
          username: "root",
          auth_type: "password",
          password: "secret",
          private_key: "PRIVATE KEY",
          passphrase: "phrase",
        },
      },
      tooling: {
        interface_discovery: "ubus",
        ping: "ping",
        http: "curl",
        restart_interface: "ifdown_ifup" as never,
        redial: "ifup" as never,
      },
    }),
    wans: [createWan()],
  });

  expect(api.fetchSystemInterfaces).toHaveBeenCalledTimes(1);
  expect(store.systemConnectionMode).toBe("ssh");
  expect(store.global.system_connection.ssh.password).toBe("secret");
  expect(store.global.system_connection.ssh.private_key).toBe("PRIVATE KEY");
  expect(store.global.system_connection.ssh.passphrase).toBe("phrase");
});

test("applies check_result stream events to WAN runtime state immediately", () => {
  const store = useAppStore();
  api.fetchStatus.mockResolvedValue({
    running_wan_ids: ["wan-main"],
    wans: [
      createWan({
        id: "wan-main",
        running: true,
        interface_present: true,
        current_ip: "10.0.0.2",
        consecutive_failures: 1,
        last_result: "error",
        last_check_ok: false,
      }),
    ],
  });
  store.wans = [
    createWan({
      id: "wan-main",
      running: true,
      interface_present: true,
      current_ip: "10.0.0.2",
      consecutive_failures: 0,
      last_result: "ok",
    }),
  ];

  store.receiveStreamEvent({
    type: "check_result",
    wan_id: "wan-main",
    ok: false,
    reason: "ping failed",
  });

  expect(store.wans[0].consecutive_failures).toBe(1);
  expect(store.wans[0].last_result).toBe("error");
  expect(store.wans[0].running).toBe(true);
});

test("loadEventsPage stores cursor metadata and appends older events", async () => {
  const store = useAppStore();
  api.fetchEvents
    .mockResolvedValueOnce({
      items: [{ type: "event-new" }, { type: "event-middle" }],
      next_cursor: "2",
      previous_cursor: null,
      has_more: true,
      has_next: true,
      has_previous: false,
      total: 3,
      filtered_total: 3,
    })
    .mockResolvedValueOnce({
      items: [{ type: "event-old" }],
      next_cursor: null,
      previous_cursor: "0",
      has_more: false,
      has_next: false,
      has_previous: true,
      total: 3,
      filtered_total: 3,
    });

  await store.loadEventsPage();
  await store.loadMoreEvents();

  expect(api.fetchEvents).toHaveBeenNthCalledWith(1, {
    limit: 50,
    cursor: null,
    direction: "next",
    search: "",
    outcome: "all",
    type: "all",
    sort: "desc",
  });
  expect(api.fetchEvents).toHaveBeenNthCalledWith(2, {
    limit: 50,
    cursor: "2",
    direction: "next",
    search: "",
    outcome: "all",
    type: "all",
    sort: "desc",
  });
  expect(store.events.map((event) => event.type)).toEqual(["event-new", "event-middle", "event-old"]);
  expect(store.eventsHasMore).toBe(false);
  expect(store.eventsNextCursor).toBeNull();
  expect(store.eventsPreviousCursor).toBeNull();
  expect(store.eventsFilteredTotal).toBe(3);
});

test("loadEventsPage trims the log window from the top when appending beyond the cache limit", async () => {
  const store = useAppStore();
  store.eventsWindowLimit = 4;
  api.fetchEvents
    .mockResolvedValueOnce({
      items: [{ type: "event-6" }, { type: "event-5" }, { type: "event-4" }],
      next_cursor: "3",
      previous_cursor: null,
      has_more: true,
      has_next: true,
      has_previous: false,
      total: 6,
      filtered_total: 6,
    })
    .mockResolvedValueOnce({
      items: [{ type: "event-3" }, { type: "event-2" }, { type: "event-1" }],
      next_cursor: null,
      previous_cursor: "0",
      has_more: false,
      has_next: false,
      has_previous: true,
      total: 6,
      filtered_total: 6,
    });

  await store.loadEventsPage();
  await store.loadMoreEvents();

  expect(store.events.map((event) => event.type)).toEqual(["event-4", "event-3", "event-2", "event-1"]);
  expect(store.eventsPreviousCursor).toBe("0");
  expect(store.eventsNextCursor).toBeNull();
  expect(store.eventsHasPrevious).toBe(true);
});

test("loadPreviousEvents prepends newer history and trims overflow from the bottom", async () => {
  const store = useAppStore();
  store.eventsWindowLimit = 4;
  store.setEventsPage(
    {
      items: [{ type: "event-4" }, { type: "event-3" }, { type: "event-2" }, { type: "event-1" }],
      next_cursor: null,
      previous_cursor: "0",
      has_more: false,
      has_next: false,
      has_previous: true,
      total: 6,
      filtered_total: 6,
    },
    null,
  );
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-6" }, { type: "event-5" }, { type: "event-4" }],
    next_cursor: "3",
    previous_cursor: null,
    has_more: true,
    has_next: true,
    has_previous: false,
    total: 6,
    filtered_total: 6,
  });

  await store.loadPreviousEvents();

  expect(api.fetchEvents).toHaveBeenCalledWith({
    limit: 50,
    cursor: "0",
    direction: "previous",
    search: "",
    outcome: "all",
    type: "all",
    sort: "desc",
  });
  expect(store.events.map((event) => event.type)).toEqual(["event-6", "event-5", "event-4", "event-3"]);
  expect(store.eventsPreviousCursor).toBeNull();
  expect(store.eventsNextCursor).toBe("4");
  expect(store.eventsHasNext).toBe(true);
});

test("receiveStreamEvent prepends live events without losing paged history state", async () => {
  const store = useAppStore();
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-middle" }],
    next_cursor: "1",
    previous_cursor: null,
    has_more: true,
    has_next: true,
    has_previous: false,
    total: 2,
    filtered_total: 2,
  });

  await store.loadEventsPage();
  store.setEventsViewportAtLiveEdge(true);
  store.receiveStreamEvent({ type: "recovery_started", wan_id: "wan-main" });

  expect(store.events[0]?.type).toBe("recovery_started");
  expect(store.eventsHasMore).toBe(true);
  expect(store.eventsNextCursor).toBe("2");
});

test("receiveStreamEvent keeps buffered total in sync instead of creating a synthetic cumulative total", async () => {
  const store = useAppStore();
  store.global.event_buffer_size = 3;
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-middle" }],
    next_cursor: "1",
    previous_cursor: null,
    has_more: true,
    has_next: true,
    has_previous: false,
    total: 3,
    filtered_total: 3,
  });

  await store.loadEventsPage();
  store.setEventsViewportAtLiveEdge(true);
  store.receiveStreamEvent({ type: "recovery_started", wan_id: "wan-main" });

  expect(store.events.length).toBe(2);
  expect(store.eventsTotal).toBe(3);
});

test("receiveStreamEvent does not insert descending live events when the viewport is away from the latest edge", async () => {
  const store = useAppStore();
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-new" }, { type: "event-middle" }],
    next_cursor: "2",
    previous_cursor: null,
    has_more: true,
    has_next: true,
    has_previous: false,
    total: 4,
    filtered_total: 4,
  });

  await store.loadEventsPage();
  store.setEventsViewportAtLiveEdge(false);
  store.receiveStreamEvent({ type: "recovery_started", wan_id: "wan-main" });

  expect(store.events.map((event) => event.type)).toEqual(["event-new", "event-middle"]);
  expect(store.eventsTotal).toBe(5);
  expect(store.eventsFilteredTotal).toBe(5);

  store.setEventsViewportAtLiveEdge(true);

  expect(store.events.map((event) => event.type)).toEqual(["recovery_started", "event-new", "event-middle"]);
});

test("receiveStreamEvent appends ascending live events only when the viewport is pinned to the latest edge", async () => {
  const store = useAppStore();
  store.eventsWindowLimit = 3;
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "event-1" }, { type: "event-2" }, { type: "event-3" }],
    next_cursor: null,
    previous_cursor: "0",
    has_more: false,
    has_next: false,
    has_previous: true,
    total: 3,
    filtered_total: 3,
  });

  await store.loadEventsPage(null, {
    search: "",
    outcome: "all",
    type: "all",
    sort: "asc",
  });

  store.setEventsViewportAtLiveEdge(false);
  store.receiveStreamEvent({ type: "event-4", wan_id: "wan-main" });
  expect(store.events.map((event) => event.type)).toEqual(["event-1", "event-2", "event-3"]);

  store.setEventsViewportAtLiveEdge(true);
  store.receiveStreamEvent({ type: "event-5", wan_id: "wan-main" });

  expect(store.events.map((event) => event.type)).toEqual(["event-3", "event-4", "event-5"]);
  expect(store.eventsPreviousCursor).toBe("0");
  expect(store.eventsHasPrevious).toBe(true);
  expect(store.eventsNextCursor).toBeNull();
});

test("loadEventsPage forwards server-side log filters and stores filtered totals", async () => {
  const store = useAppStore();
  api.fetchEvents.mockResolvedValueOnce({
    items: [{ type: "check_result", ok: false }],
    next_cursor: null,
    previous_cursor: null,
    has_more: false,
    has_next: false,
    has_previous: false,
    total: 1000,
    filtered_total: 400,
  });

  await store.loadEventsPage(null, {
    search: "223.5.5.5",
    outcome: "error",
    type: "check_result",
    sort: "asc",
  });

  expect(api.fetchEvents).toHaveBeenCalledWith({
    limit: 50,
    cursor: null,
    direction: "next",
    search: "223.5.5.5",
    outcome: "error",
    type: "check_result",
    sort: "asc",
  });
  expect(store.eventsTotal).toBe(1000);
  expect(store.eventsFilteredTotal).toBe(400);
});

test("setConfig normalizes host reboot-device recovery to restart-interface", () => {
  const store = useAppStore();

  store.setConfig({
    global: createGlobalConfig({
      system_connection: {
        mode: "host",
        ssh: {
          host: "",
          port: 22,
          username: "",
          auth_type: "password",
          password: null,
          private_key: null,
          passphrase: null,
        },
      },
    }),
    wans: [
      {
        id: "wan-main",
        enabled: true,
        display_name: "Main WAN",
        interface_name: "wan",
        check_interval_seconds: 10,
        failure_threshold: 3,
        cooldown_seconds: 60,
        checks: [],
        recovery: {
          type: "reboot_device",
          delay_seconds: 3,
        },
      },
    ],
  });

  expect(store.wans[0]?.recovery.type).toBe("restart_interface");
});
