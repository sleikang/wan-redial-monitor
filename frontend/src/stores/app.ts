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
  EventFilters,
  GlobalConfig,
  HttpCheckConfig,
  InterfaceDiscoverySource,
  IpRegexCheckConfig,
  PingCheckConfig,
  WanConfig,
  WanConfigPayload,
  WanCheckConfig,
  RecoveryConfig,
  PaginatedEventsResponse,
  SystemConfigFileMetadata,
  SystemInterface,
  SystemConnectionMode,
  SystemMaintenanceAction,
  SystemMaintenanceActionId,
  SystemInterfacesResponse,
  ThemeMode,
  WanEvent,
  WanStatus,
  SystemRuntimeMetadata,
  ToolingConfig,
} from "../types";
import { useLocaleStore } from "./locale";
import { useThemeStore } from "./theme";

const DEFAULT_GLOBAL: GlobalConfig = {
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
};

function cloneDefaultGlobal(): GlobalConfig {
  return {
    event_buffer_size: DEFAULT_GLOBAL.event_buffer_size,
    command_timeout_seconds: DEFAULT_GLOBAL.command_timeout_seconds,
    default_cooldown_seconds: DEFAULT_GLOBAL.default_cooldown_seconds,
    locale_mode: DEFAULT_GLOBAL.locale_mode,
    theme_mode: DEFAULT_GLOBAL.theme_mode,
    system_connection: {
      mode: DEFAULT_GLOBAL.system_connection.mode,
      ssh: {
        host: DEFAULT_GLOBAL.system_connection.ssh.host,
        port: DEFAULT_GLOBAL.system_connection.ssh.port,
        username: DEFAULT_GLOBAL.system_connection.ssh.username,
        auth_type: DEFAULT_GLOBAL.system_connection.ssh.auth_type,
        password: DEFAULT_GLOBAL.system_connection.ssh.password,
        private_key: DEFAULT_GLOBAL.system_connection.ssh.private_key,
        passphrase: DEFAULT_GLOBAL.system_connection.ssh.passphrase,
      },
    },
    tooling: {
      interface_discovery: DEFAULT_GLOBAL.tooling.interface_discovery,
      ping: DEFAULT_GLOBAL.tooling.ping,
      http: DEFAULT_GLOBAL.tooling.http,
      restart_interface: DEFAULT_GLOBAL.tooling.restart_interface,
      redial: DEFAULT_GLOBAL.tooling.redial,
    },
  };
}

function normalizeThemeMode(value: ThemeMode | undefined): ThemeMode {
  return value === "light" || value === "dark" ? value : "auto";
}

function normalizeGlobalConfig(config: Partial<GlobalConfig> | undefined): GlobalConfig {
  const defaults = cloneDefaultGlobal();
  return {
    event_buffer_size: config?.event_buffer_size ?? defaults.event_buffer_size,
    command_timeout_seconds: config?.command_timeout_seconds ?? defaults.command_timeout_seconds,
    default_cooldown_seconds: config?.default_cooldown_seconds ?? defaults.default_cooldown_seconds,
    locale_mode: config?.locale_mode ?? defaults.locale_mode,
    theme_mode: normalizeThemeMode(config?.theme_mode),
    system_connection: {
      mode: config?.system_connection?.mode ?? defaults.system_connection.mode,
      ssh: {
        host: config?.system_connection?.ssh?.host ?? defaults.system_connection.ssh.host,
        port: config?.system_connection?.ssh?.port ?? defaults.system_connection.ssh.port,
        username: config?.system_connection?.ssh?.username ?? defaults.system_connection.ssh.username,
        auth_type: config?.system_connection?.ssh?.auth_type ?? defaults.system_connection.ssh.auth_type,
        password: config?.system_connection?.ssh?.password ?? defaults.system_connection.ssh.password,
        private_key: config?.system_connection?.ssh?.private_key ?? defaults.system_connection.ssh.private_key,
        passphrase: config?.system_connection?.ssh?.passphrase ?? defaults.system_connection.ssh.passphrase,
      },
    },
    tooling: {
      interface_discovery: config?.tooling?.interface_discovery ?? defaults.tooling.interface_discovery,
      ping: config?.tooling?.ping ?? defaults.tooling.ping,
      http: config?.tooling?.http ?? defaults.tooling.http,
      restart_interface: config?.tooling?.restart_interface ?? defaults.tooling.restart_interface,
      redial: config?.tooling?.redial ?? defaults.tooling.redial,
    },
  };
}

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

function normalizeEventsPage(payload: Partial<PaginatedEventsResponse> | { items?: WanEvent[] } | undefined): PaginatedEventsResponse {
  const nextCursor = payload && "next_cursor" in payload ? payload.next_cursor ?? null : null;
  const previousCursor = payload && "previous_cursor" in payload ? payload.previous_cursor ?? null : null;
  const hasMore = payload && "has_more" in payload ? payload.has_more ?? false : false;
  const hasNext = payload && "has_next" in payload ? payload.has_next ?? hasMore : hasMore;
  const hasPrevious = payload && "has_previous" in payload ? payload.has_previous ?? previousCursor !== null : previousCursor !== null;
  const total = payload && "total" in payload ? payload.total ?? (payload.items?.length ?? 0) : (payload?.items?.length ?? 0);
  const filteredTotal =
    payload && "filtered_total" in payload
      ? payload.filtered_total ?? total
      : total;
  return {
    items: payload?.items ?? [],
    next_cursor: nextCursor,
    previous_cursor: previousCursor,
    has_more: hasMore,
    has_next: hasNext,
    has_previous: hasPrevious,
    total,
    filtered_total: filteredTotal,
  };
}

function normalizeGlobalForMode(global: GlobalConfig): GlobalConfig {
  const cloned = normalizeGlobalConfig(global);

  if (cloned.system_connection.mode === "host") {
    cloned.tooling.restart_interface = "ubus";
    cloned.tooling.redial = "ifup";
    return cloned;
  }

  if (cloned.tooling.restart_interface !== "ubus" && cloned.tooling.restart_interface !== "ifdown_ifup") {
    cloned.tooling.restart_interface = "ubus";
  }
  cloned.tooling.redial = "ifup";
  return cloned;
}

function normalizeRecoveryForMode(
  recovery: RecoveryConfig,
  mode: SystemConnectionMode,
): RecoveryConfig {
  if (mode === "host" && (recovery.type === "redial" || recovery.type === "reboot_device")) {
    return {
      type: "restart_interface",
      delay_seconds: recovery.delay_seconds,
      command: recovery.command ?? null,
    };
  }
  return toRecoveryPayload(recovery);
}

function normalizeWanForMode(
  wan: WanConfigPayload | WanConfig,
  mode: SystemConnectionMode,
): WanConfigPayload {
  return {
    id: wan.id,
    enabled: wan.enabled,
    display_name: wan.display_name,
    interface_name: wan.interface_name,
    device_name: wan.device_name ?? null,
    check_mode: wan.check_mode ?? "all",
    check_interval_seconds: wan.check_interval_seconds,
    failure_threshold: wan.failure_threshold,
    cooldown_seconds: wan.cooldown_seconds,
    checks: wan.checks.map((check) => toWanCheckPayload(check)),
    recovery: normalizeRecoveryForMode(wan.recovery, mode),
  };
}

function defaultEventFilters(): EventFilters {
  return {
    search: "",
    outcome: "all",
    type: "all",
    sort: "desc",
  };
}

function isDefaultEventFilters(filters: EventFilters): boolean {
  return (
    filters.search === "" &&
    filters.outcome === "all" &&
    filters.type === "all" &&
    filters.sort === "desc"
  );
}

function isLiveEventCompatibleFilters(filters: EventFilters): boolean {
  return (
    filters.search === "" &&
    filters.outcome === "all" &&
    filters.type === "all"
  );
}

function dedupeEvents(events: WanEvent[]): WanEvent[] {
  const seen = new Set<string>();
  const deduped: WanEvent[] = [];

  for (const event of events) {
    const key = (event as WanEvent & { [WAN_EVENT_KEY]?: string })[WAN_EVENT_KEY] ?? fingerprintEvent(event);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(event);
  }

  return deduped;
}

function prependLiveEvent(previousEvents: WanEvent[], event: WanEvent, maxSize: number): WanEvent[] {
  const [annotated] = assignEventKeys(previousEvents, [event]);
  return dedupeEvents([annotated, ...previousEvents]).slice(0, maxSize);
}

function appendLiveEvent(previousEvents: WanEvent[], event: WanEvent, maxSize: number): WanEvent[] {
  const [annotated] = assignEventKeys(previousEvents, [event]);
  const deduped = dedupeEvents([...previousEvents, annotated]);
  return deduped.slice(-maxSize);
}

function trimPendingEvents(events: WanEvent[], maxSize: number): WanEvent[] {
  return events.slice(-maxSize);
}

function appendOlderEvents(previousEvents: WanEvent[], nextEvents: WanEvent[]): WanEvent[] {
  const annotated = assignEventKeys(previousEvents, nextEvents);
  return dedupeEvents([...previousEvents, ...annotated]);
}

function prependNewerEvents(previousEvents: WanEvent[], nextEvents: WanEvent[]): WanEvent[] {
  const annotated = assignEventKeys(previousEvents, nextEvents);
  return dedupeEvents([...annotated, ...previousEvents]);
}

function toGlobalConfigPayload(config: AppConfigPayload["global"]): AppConfigPayload["global"] {
  return {
    event_buffer_size: config.event_buffer_size,
    command_timeout_seconds: config.command_timeout_seconds,
    default_cooldown_seconds: config.default_cooldown_seconds,
    locale_mode: config.locale_mode,
    theme_mode: normalizeThemeMode(config.theme_mode),
    system_connection: {
      mode: config.system_connection.mode,
      ssh: {
        host: config.system_connection.ssh.host,
        port: config.system_connection.ssh.port,
        username: config.system_connection.ssh.username,
        auth_type: config.system_connection.ssh.auth_type,
        password: config.system_connection.ssh.password ?? null,
        private_key: config.system_connection.ssh.private_key ?? null,
        passphrase: config.system_connection.ssh.passphrase ?? null,
      },
    },
    tooling: {
      interface_discovery: config.tooling.interface_discovery,
      ping: config.tooling.ping,
      http: config.tooling.http,
      restart_interface: config.tooling.restart_interface,
      redial: config.tooling.redial,
    },
  };
}

function toWanConfigPayload(wan: WanConfigPayload): WanConfigPayload {
  const {
    id,
    enabled,
    display_name,
    interface_name,
    device_name,
    runtime_interface_name,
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
    device_name: device_name ?? null,
    runtime_interface_name: runtime_interface_name ?? null,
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
    global: cloneDefaultGlobal(),
    wans: [] as WanConfig[],
    discoveredInterfaceItems: [] as SystemInterface[],
    interfaceDiscoverySource: "none" as InterfaceDiscoverySource,
    interfaceDiscoveryErrors: [] as string[],
    interfaceCommandCapabilities: {} as Record<string, boolean>,
    systemConnectionMode: "host" as SystemConnectionMode,
    systemTooling: {} as Partial<ToolingConfig>,
    runtimeMetadata: null as SystemRuntimeMetadata | null,
    configFileMetadata: null as SystemConfigFileMetadata | null,
    maintenanceActions: [] as SystemMaintenanceAction[],
    events: [] as WanEvent[],
    eventsNextCursor: null as string | null,
    eventsPreviousCursor: null as string | null,
    eventsHasMore: false,
    eventsHasNext: false,
    eventsHasPrevious: false,
    eventsTotal: 0,
    eventsFilteredTotal: 0,
    eventsWindowLimit: 500,
    eventsWindowStart: 0,
    eventsWindowEnd: 0,
    eventsViewportAtLiveEdge: true,
    pendingStreamEvents: [] as WanEvent[],
    eventFilters: defaultEventFilters() as EventFilters,
    eventsLoadingInitial: false,
    eventsLoadingMore: false,
    eventsLoadingPrevious: false,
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
          physicalDeviceName: string | null;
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
          physicalDeviceName: item.physical_device_name ?? null,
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
          physicalDeviceName: null,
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

      return [...interfaces.values()].sort((left, right) => {
        const leftIsWan = /^wan\d*$/.test(left.interfaceName);
        const rightIsWan = /^wan\d*$/.test(right.interfaceName);
        if (leftIsWan !== rightIsWan) {
          return leftIsWan ? -1 : 1;
        }
        return left.interfaceName.localeCompare(right.interfaceName);
      });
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
      this.global = normalizeGlobalForMode(config.global);
      useLocaleStore().setLocaleMode(this.global.locale_mode ?? "auto");
      useThemeStore().setThemeMode(this.global.theme_mode ?? "auto");
      this.wans = mergeWanRuntimeState(
        this.wans,
        config.wans.map((wan) => normalizeWanForMode(wan, this.global.system_connection.mode)),
      );
    },
    setDiscoveredInterfaces(
      items: SystemInterface[],
      source: InterfaceDiscoverySource = "none",
      errors: string[] = [],
      capabilities: Record<string, boolean> = {},
      connectionMode?: SystemConnectionMode,
      tooling?: Partial<ToolingConfig>,
    ) {
      this.discoveredInterfaceItems = [...items];
      this.interfaceDiscoverySource = source;
      this.interfaceDiscoveryErrors = [...errors];
      this.interfaceCommandCapabilities = { ...capabilities };
      this.systemConnectionMode = connectionMode ?? this.global.system_connection.mode;
      this.systemTooling = { ...(tooling ?? this.global.tooling) };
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
    setEventsPage(page: Partial<PaginatedEventsResponse> | { items?: WanEvent[] }, cursor: string | null = null) {
      const normalized = normalizeEventsPage(page);
      const requestedCursor = cursor === null ? 0 : Number.parseInt(cursor, 10) || 0;
      this.events = assignEventKeys([], normalized.items);
      this.pendingStreamEvents = [];
      this.eventsWindowStart = requestedCursor;
      this.eventsWindowEnd = requestedCursor + this.events.length;
      this.eventsViewportAtLiveEdge = this.eventFilters.sort === "desc"
        ? this.eventsWindowStart === 0
        : !normalized.has_next;
      this.eventsNextCursor = normalized.next_cursor;
      this.eventsPreviousCursor = normalized.previous_cursor;
      this.eventsHasMore = normalized.has_next;
      this.eventsHasNext = normalized.has_next;
      this.eventsHasPrevious = normalized.has_previous;
      this.eventsTotal = normalized.total;
      this.eventsFilteredTotal = normalized.filtered_total;
    },
    appendEventsPage(page: Partial<PaginatedEventsResponse>, cursor: string) {
      const normalized = normalizeEventsPage(page);
      const requestCursor = Number.parseInt(cursor, 10) || 0;
      const combined = appendOlderEvents(this.events, normalized.items);
      const trimmed = combined.slice(-Math.min(combined.length, this.eventsWindowLimit));
      this.events = trimmed;
      this.pendingStreamEvents = [];
      this.eventsWindowEnd = requestCursor + normalized.items.length;
      this.eventsWindowStart = Math.max(0, this.eventsWindowEnd - this.events.length);
      this.eventsNextCursor = this.eventsWindowEnd < normalized.filtered_total ? String(this.eventsWindowEnd) : null;
      this.eventsPreviousCursor = this.eventsWindowStart > 0 ? String(Math.max(0, this.eventsWindowStart - 50)) : null;
      this.eventsHasNext = this.eventsNextCursor !== null;
      this.eventsHasPrevious = this.eventsWindowStart > 0;
      this.eventsHasMore = this.eventsHasNext;
      this.eventsViewportAtLiveEdge = false;
      this.eventsTotal = normalized.total;
      this.eventsFilteredTotal = normalized.filtered_total;
    },
    prependEventsPage(page: Partial<PaginatedEventsResponse>, cursor: string) {
      const normalized = normalizeEventsPage(page);
      const requestCursor = Number.parseInt(cursor, 10) || 0;
      const combined = prependNewerEvents(this.events, normalized.items);
      const trimmed = combined.slice(0, Math.min(combined.length, this.eventsWindowLimit));
      this.events = trimmed;
      this.pendingStreamEvents = [];
      this.eventsWindowStart = requestCursor;
      this.eventsWindowEnd = this.eventsWindowStart + this.events.length;
      this.eventsPreviousCursor = this.eventsWindowStart > 0 ? String(Math.max(0, this.eventsWindowStart - 50)) : null;
      this.eventsNextCursor = this.eventsWindowEnd < normalized.filtered_total ? String(this.eventsWindowEnd) : null;
      this.eventsHasPrevious = this.eventsPreviousCursor !== null;
      this.eventsHasNext = this.eventsNextCursor !== null;
      this.eventsHasMore = this.eventsHasNext;
      this.eventsViewportAtLiveEdge = false;
      this.eventsTotal = normalized.total;
      this.eventsFilteredTotal = normalized.filtered_total;
    },
    setEventsWindowLimit(limit: number) {
      this.eventsWindowLimit = limit;
    },
    setEventsViewportAtLiveEdge(isAtLiveEdge: boolean) {
      this.eventsViewportAtLiveEdge = isAtLiveEdge;
      if (!isAtLiveEdge || this.pendingStreamEvents.length === 0 || !isLiveEventCompatibleFilters(this.eventFilters)) {
        return;
      }

      const maxSize = Math.min(this.eventsWindowLimit, this.global.event_buffer_size);
      const pendingEvents = [...this.pendingStreamEvents];
      this.pendingStreamEvents = [];

      if (this.eventFilters.sort === "asc") {
        for (const event of pendingEvents) {
          this.events = appendLiveEvent(this.events, event, maxSize);
        }
        this.eventsWindowStart = Math.max(0, this.eventsFilteredTotal - this.events.length);
        this.eventsWindowEnd = this.eventsFilteredTotal;
        this.eventsPreviousCursor = this.eventsWindowStart > 0 ? String(Math.max(0, this.eventsWindowStart - 50)) : null;
        this.eventsNextCursor = null;
        this.eventsHasPrevious = this.eventsPreviousCursor !== null;
        this.eventsHasNext = false;
        this.eventsHasMore = false;
        return;
      }

      for (const event of pendingEvents) {
        this.events = prependLiveEvent(this.events, event, maxSize);
      }
      this.eventsWindowStart = 0;
      this.eventsWindowEnd = this.events.length;
      this.eventsPreviousCursor = null;
      this.eventsNextCursor = this.eventsWindowEnd < this.eventsFilteredTotal ? String(this.eventsWindowEnd) : null;
      this.eventsHasPrevious = false;
      this.eventsHasNext = this.eventsNextCursor !== null;
      this.eventsHasMore = this.eventsHasNext;
    },
    appendEvent(event: WanEvent) {
      this.eventsTotal = Math.min(this.eventsTotal + 1, this.global.event_buffer_size);
      if (!isLiveEventCompatibleFilters(this.eventFilters)) {
        void this.loadEventsPage(null, this.eventFilters);
        return;
      }

      this.eventsFilteredTotal = Math.min(this.eventsFilteredTotal + 1, this.global.event_buffer_size);

      if (!this.eventsViewportAtLiveEdge) {
        this.pendingStreamEvents = trimPendingEvents(
          [...this.pendingStreamEvents, cloneEvent(event)],
          this.global.event_buffer_size,
        );
        if (this.eventFilters.sort === "asc") {
          this.eventsNextCursor = String(this.eventsWindowEnd);
          this.eventsHasNext = true;
          this.eventsHasMore = true;
        }
        return;
      }

      const maxSize = Math.min(this.eventsWindowLimit, this.global.event_buffer_size);
      if (this.eventFilters.sort === "asc") {
        this.events = appendLiveEvent(this.events, event, maxSize);
        const nextStart = Math.max(0, this.eventsFilteredTotal - this.events.length);
        this.eventsWindowStart = nextStart;
        this.eventsWindowEnd = this.eventsFilteredTotal;
        this.eventsPreviousCursor = this.eventsWindowStart > 0 ? String(Math.max(0, this.eventsWindowStart - 50)) : null;
        this.eventsNextCursor = null;
        this.eventsHasPrevious = this.eventsPreviousCursor !== null;
        this.eventsHasNext = false;
        this.eventsHasMore = false;
        return;
      }

      this.events = prependLiveEvent(this.events, event, maxSize);
      this.eventsWindowStart = 0;
      this.eventsWindowEnd = this.events.length;
      this.eventsPreviousCursor = null;
      this.eventsNextCursor = this.eventsWindowEnd < this.eventsFilteredTotal ? String(this.eventsWindowEnd) : null;
      this.eventsHasPrevious = false;
      this.eventsHasNext = this.eventsNextCursor !== null;
      this.eventsHasMore = this.eventsHasNext;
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
          interfaces.connection_mode ?? this.global.system_connection.mode,
          interfaces.tooling ?? this.global.tooling,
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
      const mode = this.global.system_connection.mode;
      const normalizedPatch = {
        ...patch,
        recovery: patch.recovery ? normalizeRecoveryForMode(patch.recovery, mode) : patch.recovery,
      };
      const sanitizedPatch = toWanConfigPatchPayload(currentWan, normalizedPatch);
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
        const interfaces = await fetchSystemInterfaces();
        this.setDiscoveredInterfaces(
          interfaces.items,
          interfaces.source,
          interfaces.errors,
          interfaces.capabilities ?? {},
          interfaces.connection_mode ?? this.global.system_connection.mode,
          interfaces.tooling ?? this.global.tooling,
        );
        await this.refreshSystemDetails();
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
      const normalizedGlobal = normalizeGlobalForMode(config.global);
      const normalizedConfig = {
        global: normalizedGlobal,
        wans: config.wans.map((wan) => normalizeWanForMode(wan, normalizedGlobal.system_connection.mode)),
      };
      if (
        configFingerprint({
          global: this.global,
          wans: this.wans,
        }) === configFingerprint(normalizedConfig)
      ) {
        this.savingGlobalConfig = false;
        this.showFeedback({
          kind: "success",
          message: t(useLocaleStore().resolvedLocale, "feedback.noChanges"),
        });
        return;
      }

      const promise = saveConfig(toAppConfigPayload(normalizedConfig))
        .then((nextConfig) => {
          this.setConfig(nextConfig);
          return fetchSystemInterfaces().then(async (interfaces) => {
            this.setDiscoveredInterfaces(
              interfaces.items,
              interfaces.source,
              interfaces.errors,
              interfaces.capabilities ?? {},
              interfaces.connection_mode ?? this.global.system_connection.mode,
              interfaces.tooling ?? this.global.tooling,
            );
            await this.refreshSystemDetails();
          });
        })
        .then(() => {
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
        fetchEvents({ limit: 50, cursor: null, ...this.eventFilters }),
        fetchStatus(),
        fetchSystemRuntime(),
        fetchSystemConfigFile(),
        fetchSystemMaintenance(),
      ]);

      if (eventsResult.status === "fulfilled") {
        this.setEventsPage(eventsResult.value, null);
      } else {
        this.setEventsPage(
          {
            items: [],
            next_cursor: null,
            previous_cursor: null,
            has_more: false,
            has_next: false,
            has_previous: false,
            total: 0,
            filtered_total: 0,
          },
          null,
        );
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
    async loadEventsPage(cursor: string | null = null, filters: EventFilters | null = null, direction: "next" | "previous" = "next") {
      if (cursor === null) {
        this.eventsLoadingInitial = true;
        this.eventFilters = { ...(filters ?? this.eventFilters) };
      } else {
        if (direction === "previous") {
          this.eventsLoadingPrevious = true;
        } else {
          this.eventsLoadingMore = true;
        }
      }

      try {
        const page = await fetchEvents({ limit: 50, cursor, direction, ...this.eventFilters });
        if (cursor === null) {
          this.setEventsPage(page, cursor);
        } else if (direction === "previous") {
          this.prependEventsPage(page, cursor);
        } else {
          this.appendEventsPage(page, cursor);
        }
      } finally {
        this.eventsLoadingInitial = false;
        this.eventsLoadingMore = false;
        this.eventsLoadingPrevious = false;
      }
    },
    async loadMoreEvents() {
      if (!this.eventsHasNext || this.eventsLoadingMore || this.eventsNextCursor === null) {
        return;
      }

      await this.loadEventsPage(this.eventsNextCursor);
    },
    async loadPreviousEvents() {
      if (!this.eventsHasPrevious || this.eventsLoadingPrevious || this.eventsPreviousCursor === null) {
        return;
      }

      await this.loadEventsPage(this.eventsPreviousCursor, null, "previous");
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
          interfaces.connection_mode ?? this.global.system_connection.mode,
          interfaces.tooling ?? this.global.tooling,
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
