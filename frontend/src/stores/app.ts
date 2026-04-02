import { defineStore } from "pinia";

import { t } from "../i18n";
import {
  fetchConfig,
  fetchEvents,
  fetchStatus,
  fetchSystemConfigFile,
  fetchSystemInterfaces,
  fetchSystemMaintenance,
  fetchSystemRuntime,
  patchWan,
  runSystemMaintenance,
  saveConfig,
} from "../lib/api";
import { WAN_EVENT_KEY } from "../types";
import type {
  AppFeedback,
  AppConfigPayload,
  CheckMode,
  HttpCheckConfig,
  InterfaceDiscoverySource,
  IpRegexCheckConfig,
  PingCheckConfig,
  WanConfig,
  WanConfigPayload,
  WanCheckConfig,
  RecoveryConfig,
  SystemConfigFileMetadata,
  SystemInterface,
  SystemMaintenanceAction,
  SystemMaintenanceActionId,
  SystemInterfacesResponse,
  WanEvent,
  WanStatus,
  SystemRuntimeMetadata,
} from "../types";
import { useLocaleStore } from "./locale";

const DEFAULT_GLOBAL = {
  event_buffer_size: 200,
  command_timeout_seconds: 20,
  default_cooldown_seconds: 60,
};

function cloneWan(wan: WanConfigPayload | WanConfig): WanConfig {
  return {
    ...wan,
    check_mode: wan.check_mode ?? "all",
    checks: wan.checks.map((check) => toWanCheckPayload(check)),
    recovery: toRecoveryPayload(wan.recovery),
  };
}

function cloneEvent(event: WanEvent): WanEvent {
  const clone = { ...event } as WanEvent & { [WAN_EVENT_KEY]?: string };
  const eventKey = (event as WanEvent & { [WAN_EVENT_KEY]?: string })[WAN_EVENT_KEY];

  if (eventKey !== undefined) {
    clone[WAN_EVENT_KEY] = eventKey;
  }

  return clone;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);

  return `{${entries.join(",")}}`;
}

function fingerprintEvent(event: WanEvent): string {
  return stableStringify(event);
}

let nextEventKeyId = 0;

function createEventKey(usedKeys: Set<string>): string {
  let key = `log-event-${nextEventKeyId++}`;
  while (usedKeys.has(key)) {
    key = `log-event-${nextEventKeyId++}`;
  }
  usedKeys.add(key);
  return key;
}

function assignEventKeys(previousEvents: WanEvent[], nextEvents: WanEvent[]): WanEvent[] {
  const previousKeysByFingerprint = new Map<string, string[]>();
  const usedKeys = new Set<string>();

  for (const event of previousEvents) {
    const fingerprint = fingerprintEvent(event);
    const key = (event as WanEvent & { [WAN_EVENT_KEY]?: string })[WAN_EVENT_KEY];

    if (!key) {
      continue;
    }

    const keys = previousKeysByFingerprint.get(fingerprint);
    if (keys) {
      keys.push(key);
    } else {
      previousKeysByFingerprint.set(fingerprint, [key]);
    }
    usedKeys.add(key);
  }

  const nextEventsWithKeys = nextEvents.map(cloneEvent) as Array<WanEvent & { [WAN_EVENT_KEY]?: string }>;

  for (let index = nextEventsWithKeys.length - 1; index >= 0; index--) {
    const event = nextEventsWithKeys[index];
    const fingerprint = fingerprintEvent(event);
    const keys = previousKeysByFingerprint.get(fingerprint);

    if (keys && keys.length > 0) {
      event[WAN_EVENT_KEY] = keys.pop();
      continue;
    }

    event[WAN_EVENT_KEY] = createEventKey(usedKeys);
  }

  return nextEventsWithKeys;
}

function toGlobalConfigPayload(config: AppConfigPayload["global"]): AppConfigPayload["global"] {
  return {
    event_buffer_size: config.event_buffer_size,
    command_timeout_seconds: config.command_timeout_seconds,
    default_cooldown_seconds: config.default_cooldown_seconds,
  };
}

function toWanConfigPayload(wan: WanConfigPayload): WanConfigPayload {
  const {
    id,
    enabled,
    display_name,
    interface_name,
    check_mode = "all",
    check_interval_seconds,
    failure_threshold,
    cooldown_seconds,
    checks,
    recovery,
  } = wan;

  return {
    id,
    enabled,
    display_name,
    interface_name,
    check_mode,
    check_interval_seconds,
    failure_threshold,
    cooldown_seconds,
    checks: checks.map((check) => toWanCheckPayload(check)),
    recovery: toRecoveryPayload(recovery),
  };
}

function toWanCheckPayload(check: WanCheckConfig): WanCheckConfig {
  if (check.type === "ping") {
    const payload: PingCheckConfig = {
      type: "ping",
      enabled: check.enabled,
      targets: [...check.targets],
      timeout_seconds: check.timeout_seconds,
    };
    return payload;
  }

  if (check.type === "http") {
    const payload: HttpCheckConfig = {
      type: "http",
      enabled: check.enabled,
      urls: [...check.urls],
      timeout_seconds: check.timeout_seconds,
    };

    if (check.allowed_status_codes) {
      payload.allowed_status_codes = [...check.allowed_status_codes];
    }

    return payload;
  }

  const payload: IpRegexCheckConfig = {
    type: "ip_regex",
    enabled: check.enabled,
    mode: check.mode,
    patterns: [...check.patterns],
    ipv4_only: check.ipv4_only,
  };
  return payload;
}

function toRecoveryPayload(recovery: RecoveryConfig): RecoveryConfig {
  const payload: RecoveryConfig = {
    type: recovery.type,
    delay_seconds: recovery.delay_seconds,
  };

  if ("command" in recovery) {
    payload.command = recovery.command ?? null;
  }

  return payload;
}

function toAppConfigPayload(config: AppConfigPayload): AppConfigPayload {
  return {
    global: toGlobalConfigPayload(config.global),
    wans: config.wans.map(toWanConfigPayload),
  };
}

function configFingerprint(config: AppConfigPayload): string {
  return stableStringify(toAppConfigPayload(config));
}

function toWanConfigPatchPayload(
  currentWan: WanConfig,
  patch: Partial<WanConfigPayload>,
): Partial<WanConfigPayload> {
  const payload: Partial<WanConfigPayload> = {};

  if (Object.prototype.hasOwnProperty.call(patch, "enabled") && patch.enabled !== currentWan.enabled) {
    payload.enabled = patch.enabled;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, "display_name") &&
    patch.display_name !== currentWan.display_name
  ) {
    payload.display_name = patch.display_name;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, "interface_name") &&
    patch.interface_name !== currentWan.interface_name
  ) {
    payload.interface_name = patch.interface_name;
  }

  if (Object.prototype.hasOwnProperty.call(patch, "check_mode") && patch.check_mode !== currentWan.check_mode) {
    payload.check_mode = patch.check_mode as CheckMode;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, "check_interval_seconds") &&
    patch.check_interval_seconds !== currentWan.check_interval_seconds
  ) {
    payload.check_interval_seconds = patch.check_interval_seconds;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, "failure_threshold") &&
    patch.failure_threshold !== currentWan.failure_threshold
  ) {
    payload.failure_threshold = patch.failure_threshold;
  }

  if (
    Object.prototype.hasOwnProperty.call(patch, "cooldown_seconds") &&
    patch.cooldown_seconds !== currentWan.cooldown_seconds
  ) {
    payload.cooldown_seconds = patch.cooldown_seconds;
  }

  if (Object.prototype.hasOwnProperty.call(patch, "checks") && patch.checks) {
    const checks = patch.checks.map((check) => toWanCheckPayload(check));
    if (JSON.stringify(checks) !== JSON.stringify(currentWan.checks.map((check) => toWanCheckPayload(check)))) {
      payload.checks = checks;
    }
  }

  if (Object.prototype.hasOwnProperty.call(patch, "recovery") && patch.recovery) {
    const recovery = toRecoveryPayload(patch.recovery);
    if (JSON.stringify(recovery) !== JSON.stringify(toRecoveryPayload(currentWan.recovery))) {
      payload.recovery = recovery;
    }
  }

  return payload;
}

function applyStatusToWan(wan: WanConfig, status?: WanStatus): WanConfig {
  if (!status) {
    return cloneWan(wan);
  }

  return {
    ...cloneWan(wan),
    current_ip: status.current_ip ?? wan.current_ip,
    consecutive_failures: status.consecutive_failures ?? wan.consecutive_failures,
    last_result: status.last_result ?? wan.last_result,
    last_check_ok: status.last_check_ok ?? wan.last_check_ok,
    running: status.running,
    interface_present: status.interface_present ?? wan.interface_present,
  };
}

function mergeWanRuntimeState(
  currentWans: WanConfig[],
  nextWans: WanConfigPayload[],
): WanConfig[] {
  const runtimeById = new Map(
    currentWans.map((wan) => [
      wan.id,
      {
        current_ip: wan.current_ip,
        consecutive_failures: wan.consecutive_failures,
        last_result: wan.last_result,
        last_check_ok: wan.last_check_ok,
        running: wan.running,
        interface_present: wan.interface_present,
      },
    ]),
  );

  return nextWans.map((wan) => ({
    ...cloneWan(wan),
    ...runtimeById.get(wan.id),
  }));
}

export const useAppStore = defineStore("app", {
  state: () => ({
    global: { ...DEFAULT_GLOBAL },
    wans: [] as WanConfig[],
    discoveredInterfaceItems: [] as SystemInterface[],
    interfaceDiscoverySource: "none" as InterfaceDiscoverySource,
    interfaceDiscoveryErrors: [] as string[],
    interfaceCommandCapabilities: {} as Record<string, boolean>,
    managedWanDiscovery: null as SystemInterfacesResponse["managed_wan"] | null,
    runtimeMetadata: null as SystemRuntimeMetadata | null,
    configFileMetadata: null as SystemConfigFileMetadata | null,
    maintenanceActions: [] as SystemMaintenanceAction[],
    events: [] as WanEvent[],
    selectedWanId: null as string | null,
    selectedSettingsTab: "global" as "global" | "wan",
    hasLoadedDashboard: false,
    loading: false,
    savingWanId: null as string | null,
    savingGlobalConfig: false,
    feedback: null as AppFeedback | null,
    feedbackTimeoutId: null as ReturnType<typeof setTimeout> | null,
    globalSavePromise: null as Promise<void> | null,
    dashboardLoadPromise: null as Promise<void> | null,
    runtimeStatusRefreshPromise: null as Promise<void> | null,
    streamStatus: "idle" as "idle" | "connecting" | "connected" | "error",
    error: null as string | null,
  }),
  getters: {
    selectedWan(state): WanConfig | null {
      return state.wans.find((wan) => wan.id === state.selectedWanId) ?? null;
    },
    runningWanCount(state): number {
      return state.wans.filter((wan) => wan.running).length;
    },
    discoveredInterfaces(state) {
      const interfaces = new Map<
        string,
        {
          interfaceName: string;
          deviceName: string | null;
          isUp: boolean;
          ipv4: string[];
          configured: boolean;
          configuredWanId: string | null;
          wanCount: number;
          wanNames: string[];
          runningWanCount: number;
          enabledWanCount: number;
          currentIp: string | null;
        }
      >();

      for (const item of state.discoveredInterfaceItems) {
        interfaces.set(item.interface_name, {
          interfaceName: item.interface_name,
          deviceName: item.device_name ?? null,
          isUp: item.is_up,
          ipv4: [...item.ipv4],
          configured: item.configured,
          configuredWanId: item.configured_wan_id ?? null,
          wanCount: 0,
          wanNames: [],
          runningWanCount: 0,
          enabledWanCount: 0,
          currentIp: item.ipv4[0] ?? null,
        });
      }

      for (const wan of state.wans) {
        const existing = interfaces.get(wan.interface_name);
        if (existing) {
          existing.wanCount += 1;
          existing.wanNames.push(wan.display_name);
          existing.runningWanCount += wan.running ? 1 : 0;
          existing.enabledWanCount += wan.enabled ? 1 : 0;
          existing.configured = true;
          existing.configuredWanId ??= wan.id;
          existing.currentIp ??= wan.current_ip ?? null;
          continue;
        }

        interfaces.set(wan.interface_name, {
          interfaceName: wan.interface_name,
          deviceName: null,
          isUp: wan.interface_present ?? false,
          ipv4: [],
          configured: true,
          configuredWanId: wan.id,
          wanCount: 1,
          wanNames: [wan.display_name],
          runningWanCount: wan.running ? 1 : 0,
          enabledWanCount: wan.enabled ? 1 : 0,
          currentIp: wan.current_ip ?? null,
        });
      }

      return [...interfaces.values()].sort((left, right) =>
        left.interfaceName.localeCompare(right.interfaceName),
      );
    },
    systemRuntimeSummary(state): {
      totalWanCount: number;
      enabledWanCount: number;
      runningWanCount: number;
      pausedWanCount: number;
      discoveredInterfaceCount: number;
      eventCount: number;
      streamStatus: "idle" | "connecting" | "connected" | "error";
      hasConfig: boolean;
      hasError: boolean;
    } {
      const totalWanCount = state.wans.length;
      const enabledWanCount = state.wans.filter((wan) => wan.enabled).length;
      const runningWanCount = state.wans.filter((wan) => wan.running).length;

      return {
        totalWanCount,
        enabledWanCount,
        runningWanCount,
        pausedWanCount: totalWanCount - runningWanCount,
        discoveredInterfaceCount: this.discoveredInterfaces.length,
        eventCount: state.events.length,
        streamStatus: state.streamStatus,
        hasConfig: totalWanCount > 0,
        hasError: Boolean(state.error),
      };
    },
    shouldLoadDashboard(state): boolean {
      return !state.hasLoadedDashboard && !state.loading;
    },
  },
  actions: {
    setConfig(config: AppConfigPayload) {
      this.global = { ...config.global };
      this.wans = mergeWanRuntimeState(this.wans, config.wans);
    },
    setDiscoveredInterfaces(
      items: SystemInterface[],
      source: InterfaceDiscoverySource = "none",
      errors: string[] = [],
      capabilities: Record<string, boolean> = {},
      managedWan: SystemInterfacesResponse["managed_wan"] | null = null,
    ) {
      this.discoveredInterfaceItems = [...items].sort((left, right) =>
        left.interface_name.localeCompare(right.interface_name),
      );
      this.interfaceDiscoverySource = source;
      this.interfaceDiscoveryErrors = [...errors];
      this.interfaceCommandCapabilities = { ...capabilities };
      this.managedWanDiscovery = managedWan ? { ...managedWan } : null;
    },
    setRuntimeMetadata(metadata: SystemRuntimeMetadata | null) {
      this.runtimeMetadata = metadata;
    },
    showFeedback(feedback: AppFeedback, durationMs = 2400) {
      this.feedback = feedback;
      if (this.feedbackTimeoutId) {
        clearTimeout(this.feedbackTimeoutId);
      }
      this.feedbackTimeoutId = setTimeout(() => {
        this.feedback = null;
        this.feedbackTimeoutId = null;
      }, durationMs);
    },
    clearFeedback() {
      if (this.feedbackTimeoutId) {
        clearTimeout(this.feedbackTimeoutId);
        this.feedbackTimeoutId = null;
      }
      this.feedback = null;
    },
    setConfigFileMetadata(metadata: SystemConfigFileMetadata | null) {
      this.configFileMetadata = metadata;
    },
    setMaintenanceActions(actions: SystemMaintenanceAction[]) {
      this.maintenanceActions = [...actions];
    },
    setEvents(events: WanEvent[]) {
      this.events = assignEventKeys(this.events, events);
    },
    appendEvent(event: WanEvent) {
      const nextEvent = cloneEvent(event) as WanEvent & { [WAN_EVENT_KEY]?: string };
      const usedKeys = new Set(
        this.events
          .map((item) => (item as WanEvent & { [WAN_EVENT_KEY]?: string })[WAN_EVENT_KEY])
          .filter((key): key is string => Boolean(key)),
      );
      nextEvent[WAN_EVENT_KEY] = createEventKey(usedKeys);
      this.events = [...this.events, nextEvent].slice(-this.global.event_buffer_size);
    },
    applyRuntimeEvent(event: WanEvent) {
      if (!event.wan_id) {
        return;
      }

      const wan = this.wans.find((item) => item.id === event.wan_id);
      if (!wan) {
        return;
      }

      if (event.type === "check_result") {
        const eventOk = event.ok === true;
        wan.last_check_ok = event.ok ?? null;
        wan.last_result = eventOk ? "ok" : "error";
        wan.consecutive_failures = eventOk ? 0 : (wan.consecutive_failures ?? 0) + 1;
      }
    },
    openWanEditor(wanId: string) {
      this.selectedWanId = wanId;
      this.selectedSettingsTab = "wan";
    },
    openGlobalSettings() {
      this.selectedSettingsTab = "global";
    },
    closeWanEditor() {
      this.selectedWanId = null;
      this.selectedSettingsTab = "global";
    },
    updateWanField<K extends keyof WanConfig>(wanId: string, key: K, value: WanConfig[K]) {
      const wan = this.wans.find((item) => item.id === wanId);
      if (!wan) {
        return;
      }

      wan[key] = value;
    },
    patchWanLocally(wanId: string, patch: Partial<WanConfig>) {
      const wan = this.wans.find((item) => item.id === wanId);
      if (!wan) {
        return;
      }

      Object.assign(wan, patch);
    },
    applyStatus(status: { running_wan_ids: string[]; wans: WanStatus[] }) {
      const statusById = new Map(status.wans.map((wan) => [wan.id, wan] as const));

      this.wans = this.wans.map((wan) =>
        applyStatusToWan(wan, statusById.get(wan.id)),
      );

      for (const wan of this.wans) {
        wan.running = status.running_wan_ids.includes(wan.id);
      }
    },
    async ensureDashboardLoaded() {
      if (this.hasLoadedDashboard) {
        return;
      }

      if (this.dashboardLoadPromise) {
        return this.dashboardLoadPromise;
      }

      const promise = this.loadDashboard().finally(() => {
        if (this.dashboardLoadPromise === promise) {
          this.dashboardLoadPromise = null;
        }
      });

      this.dashboardLoadPromise = promise;
      return promise;
    },
    async loadDashboard() {
      this.loading = true;
      this.error = null;

      try {
        const [config, interfaces] = await Promise.all([fetchConfig(), fetchSystemInterfaces()]);
        this.setConfig(config);
        this.setDiscoveredInterfaces(
          interfaces.items,
          interfaces.source,
          interfaces.errors,
          interfaces.capabilities ?? {},
          interfaces.managed_wan ?? null,
        );

        await this.refreshSystemDetails();

        this.hasLoadedDashboard = true;
      } catch (error) {
        this.error = error instanceof Error ? error.message : "Failed to load dashboard";
      } finally {
        this.loading = false;
      }
    },
    async saveWanPatch(wanId: string, patch: Partial<WanConfigPayload>) {
      const currentWan = this.wans.find((wan) => wan.id === wanId);
      if (!currentWan) {
        return;
      }

      const snapshot = cloneWan(currentWan);
      this.error = null;
      const sanitizedPatch = toWanConfigPatchPayload(currentWan, patch);
      if (Object.keys(sanitizedPatch).length === 0) {
        this.showFeedback({
          kind: "success",
          message: t(useLocaleStore().resolvedLocale, "feedback.noChanges"),
        });
        return;
      }

      this.patchWanLocally(wanId, sanitizedPatch);
      this.savingWanId = wanId;

      try {
        const nextConfig = await patchWan(wanId, sanitizedPatch);
        this.setConfig(nextConfig);
        this.error = null;
        this.showFeedback({
          kind: "success",
          message: t(useLocaleStore().resolvedLocale, "feedback.wanSaved"),
        });
      } catch (error) {
        this.patchWanLocally(wanId, snapshot);
        this.error = error instanceof Error ? error.message : "Failed to save WAN";
        throw error;
      } finally {
        this.savingWanId = null;
      }
    },
    async saveWholeConfig(config: AppConfigPayload) {
      if (this.savingGlobalConfig && this.globalSavePromise) {
        return this.globalSavePromise;
      }

      this.error = null;
      this.savingGlobalConfig = true;
      if (
        configFingerprint({
          global: this.global,
          wans: this.wans,
        }) === configFingerprint(config)
      ) {
        this.savingGlobalConfig = false;
        this.showFeedback({
          kind: "success",
          message: t(useLocaleStore().resolvedLocale, "feedback.noChanges"),
        });
        return;
      }

      const promise = saveConfig(toAppConfigPayload(config))
        .then((nextConfig) => {
          this.setConfig(nextConfig);
          this.error = null;
          this.showFeedback({
            kind: "success",
            message: t(useLocaleStore().resolvedLocale, "feedback.configSaved"),
          });
        })
        .catch((error) => {
          this.error = error instanceof Error ? error.message : "Failed to save global config";
          throw error;
        })
        .finally(() => {
          if (this.globalSavePromise === promise) {
            this.globalSavePromise = null;
          }
          this.savingGlobalConfig = false;
        });

      this.globalSavePromise = promise;
      return promise;
    },
    async refreshSystemDetails() {
      const [eventsResult, statusResult, runtimeResult, configFileResult, maintenanceResult] = await Promise.allSettled([
        fetchEvents(),
        fetchStatus(),
        fetchSystemRuntime(),
        fetchSystemConfigFile(),
        fetchSystemMaintenance(),
      ]);

      if (eventsResult.status === "fulfilled") {
        this.setEvents(eventsResult.value.items);
      } else {
        this.setEvents([]);
      }

      if (statusResult.status === "fulfilled") {
        this.applyStatus(statusResult.value);
      }

      this.setRuntimeMetadata(runtimeResult.status === "fulfilled" ? runtimeResult.value : null);
      this.setConfigFileMetadata(configFileResult.status === "fulfilled" ? configFileResult.value : null);
      this.setMaintenanceActions(maintenanceResult.status === "fulfilled" ? maintenanceResult.value.actions : []);
    },
    async refreshRuntimeStatus() {
      if (this.runtimeStatusRefreshPromise) {
        return this.runtimeStatusRefreshPromise;
      }

      const promise = fetchStatus()
        .then((status) => {
          this.applyStatus(status);
        })
        .finally(() => {
          if (this.runtimeStatusRefreshPromise === promise) {
            this.runtimeStatusRefreshPromise = null;
          }
        });

      this.runtimeStatusRefreshPromise = promise;
      return promise;
    },
    async runMaintenanceAction(actionId: SystemMaintenanceActionId) {
      const actionIndex = this.maintenanceActions.findIndex((action) => action.id === actionId);
      if (actionIndex === -1) {
        return;
      }

      this.error = null;
      this.maintenanceActions = this.maintenanceActions.map((action) =>
        action.id === actionId ? { ...action, running: true } : action,
      );

      try {
        await runSystemMaintenance(actionId);
        const [config, interfaces] = await Promise.all([fetchConfig(), fetchSystemInterfaces()]);
        this.setConfig(config);
        this.setDiscoveredInterfaces(
          interfaces.items,
          interfaces.source,
          interfaces.errors,
          interfaces.capabilities ?? {},
          interfaces.managed_wan ?? null,
        );
        await this.refreshSystemDetails();
      } catch (error) {
        this.error = error instanceof Error ? error.message : "Failed to run maintenance action";
        this.maintenanceActions = this.maintenanceActions.map((action) =>
          action.id === actionId ? { ...action, running: false } : action,
        );
        throw error;
      }
    },
    setStreamStatus(status: "idle" | "connecting" | "connected" | "error") {
      this.streamStatus = status;
    },
    receiveStreamEvent(event: WanEvent) {
      this.appendEvent(event);
      this.applyRuntimeEvent(event);
      if (event.type === "check_result" || event.type === "recovery_finished" || event.type === "monitoring_error") {
        void this.refreshRuntimeStatus();
      }
    },
  },
});
