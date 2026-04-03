export type RecoveryType =
  | "redial"
  | "restart_interface"
  | "custom_command"
  | "reboot_device";
export type SystemConnectionMode = "host" | "ssh";
export type SshAuthType = "password" | "key";
export type InterfaceDiscoveryTool = "ubus" | "ifstatus" | "ip";
export type PingTool = "ping";
export type HttpTool = "uclient-fetch" | "wget" | "curl";
export type RecoveryTool = "ifupdown" | "ubus";

export const WAN_EVENT_KEY = Symbol("wan-event-key");
export type EventOutcomeFilter = "all" | "ok" | "error";
export type EventSortOrder = "desc" | "asc";
export interface EventFilters {
  search: string;
  outcome: EventOutcomeFilter;
  type: string;
  sort: EventSortOrder;
}

export type CheckType = "ping" | "http" | "ip_regex";
export type CheckMode = "all" | "any";

export interface SshConnectionConfig {
  host: string;
  port: number;
  username: string;
  auth_type: SshAuthType;
  password?: string | null;
  private_key?: string | null;
  passphrase?: string | null;
}

export interface SystemConnectionConfig {
  mode: SystemConnectionMode;
  ssh: SshConnectionConfig;
}

export interface ToolingConfig {
  interface_discovery: InterfaceDiscoveryTool;
  ping: PingTool;
  http: HttpTool;
  restart_interface: RecoveryTool;
  redial: RecoveryTool;
}

export interface GlobalConfig {
  event_buffer_size: number;
  command_timeout_seconds: number;
  default_cooldown_seconds: number;
  system_connection: SystemConnectionConfig;
  tooling: ToolingConfig;
}

export interface PingCheckConfig {
  type: "ping";
  enabled: boolean;
  targets: string[];
  timeout_seconds: number;
}

export interface HttpCheckConfig {
  type: "http";
  enabled: boolean;
  urls: string[];
  timeout_seconds: number;
  allowed_status_codes?: number[];
}

export interface IpRegexCheckConfig {
  type: "ip_regex";
  enabled: boolean;
  mode: "allow" | "deny";
  patterns: string[];
  ipv4_only: boolean;
}

export type WanCheckConfig = PingCheckConfig | HttpCheckConfig | IpRegexCheckConfig;

export interface RecoveryConfig {
  type: RecoveryType;
  delay_seconds: number;
  command?: string | null;
}

export interface WanConfigPayload {
  id: string;
  enabled: boolean;
  display_name: string;
  interface_name: string;
  check_mode?: CheckMode;
  check_interval_seconds: number;
  failure_threshold: number;
  cooldown_seconds: number;
  checks: WanCheckConfig[];
  recovery: RecoveryConfig;
}

export interface WanRuntimeState {
  current_ip?: string | null;
  consecutive_failures?: number;
  last_result?: string | null;
  last_check_ok?: boolean | null;
  running?: boolean;
  interface_present?: boolean;
  recovery_attempts_in_window?: number;
}

export interface WanConfig extends WanConfigPayload, WanRuntimeState {}

export interface AppConfigPayload {
  global: GlobalConfig;
  wans: WanConfigPayload[];
}

export interface AppConfig {
  global: GlobalConfig;
  wans: WanConfig[];
}

export interface WanEvent {
  type: string;
  wan_id?: string | null;
  wan_display_name?: string | null;
  message?: string;
  reason?: string;
  reason_code?: string;
  reason_params?: Record<string, unknown>;
  ok?: boolean;
  timestamp?: string;
  [key: string]: unknown;
}

export interface PaginatedEventsResponse {
  items: WanEvent[];
  next_cursor: string | null;
  has_more: boolean;
  total: number;
  filtered_total: number;
}

export interface WanStatus extends WanConfig {
  running: boolean;
  interface_present?: boolean;
}

export interface SystemInterface {
  interface_name: string;
  device_name?: string | null;
  is_up: boolean;
  ipv4: string[];
  configured: boolean;
  configured_wan_id?: string | null;
}

export type InterfaceDiscoverySource = "ubus" | "ip-json" | "sysfs" | "custom" | "none";

export interface SystemInterfacesResponse {
  items: SystemInterface[];
  source: InterfaceDiscoverySource;
  errors: string[];
  capabilities?: Record<string, boolean>;
  connection_mode?: SystemConnectionMode;
  tooling?: Partial<ToolingConfig>;
  managed_wan?: {
    detected: boolean;
    source: string;
    errors: string[];
    interface_name?: string | null;
    device_name?: string | null;
    current_ip?: string | null;
    configured_wan_id?: string | null;
    configured_display_name?: string | null;
  };
}

export interface SystemRuntimeMetadata {
  app_name: string;
  version: string;
  config_path: string;
}

export interface SystemConfigFileMetadata {
  path: string;
  exists: boolean;
  size_bytes: number | null;
  modified_at: string | null;
  sha256: string | null;
}

export type SystemMaintenanceActionId =
  | "reload-runtime"
  | "restart-monitoring"
  | "create-backup";

export interface SystemMaintenanceAction {
  id: SystemMaintenanceActionId;
  supported: boolean;
  running: boolean;
}

export interface SystemMaintenanceResult {
  action: SystemMaintenanceActionId;
  ok: boolean;
  wan_count?: number;
  backup_path?: string;
}

export interface AppFeedback {
  kind: "success" | "error";
  message: string;
}
