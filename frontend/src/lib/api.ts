import type {
  AppConfigPayload,
  EventFilters,
  PaginatedEventsResponse,
  SystemInterfacesResponse,
  SystemConfigFileMetadata,
  SystemMaintenanceAction,
  SystemMaintenanceResult,
  SystemRuntimeMetadata,
  WanConfigPayload,
  WanStatus,
} from "../types";
import { useLocaleStore } from "../stores/locale";

const API_BASE = "/api";

function getResolvedLocale(): string {
  try {
    return useLocaleStore().resolvedLocale;
  } catch {
    return "en-US";
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Locale", getResolvedLocale());

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const payload = (await response.json()) as { error?: string; message?: string };
      if (typeof payload.message === "string" && payload.message.trim()) {
        message = payload.message;
      } else if (typeof payload.error === "string" && payload.error.trim()) {
        message = payload.error;
      }
    } catch {
      // Keep the generic status-based message.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function fetchConfig() {
  return requestJson<AppConfigPayload>("/config");
}

export function saveConfig(config: AppConfigPayload) {
  return requestJson<AppConfigPayload>("/config", {
    method: "PUT",
    body: JSON.stringify(config),
  });
}

export function patchWan(wanId: string, patch: Partial<WanConfigPayload>) {
  return requestJson<AppConfigPayload>(`/config/wans/${encodeURIComponent(wanId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

type EventQueryParams = {
  limit?: number;
  cursor?: string | null;
  direction?: "next" | "previous";
} & Partial<EventFilters>;

export function fetchEvents(params: EventQueryParams = {}) {
  const search = new URLSearchParams();
  if (params.limit !== undefined) {
    search.set("limit", String(params.limit));
  }
  if (params.cursor !== undefined && params.cursor !== null) {
    search.set("cursor", params.cursor);
  }
  if (params.direction && params.direction !== "next") {
    search.set("direction", params.direction);
  }
  if (params.search) {
    search.set("search", params.search);
  }
  if (params.outcome && params.outcome !== "all") {
    search.set("outcome", params.outcome);
  }
  if (params.type && params.type !== "all") {
    search.set("type", params.type);
  }
  if (params.sort && params.sort !== "desc") {
    search.set("sort", params.sort);
  }
  const suffix = search.size > 0 ? `?${search.toString()}` : "";
  return requestJson<PaginatedEventsResponse>(`/events${suffix}`);
}

export function fetchStatus() {
  return requestJson<{ running_wan_ids: string[]; wans: WanStatus[] }>("/status");
}

export function fetchSystemInterfaces() {
  return requestJson<SystemInterfacesResponse>("/system/interfaces");
}

export function fetchSystemRuntime() {
  return requestJson<SystemRuntimeMetadata>("/system/runtime");
}

export function fetchSystemConfigFile() {
  return requestJson<SystemConfigFileMetadata>("/system/config-file");
}

export function fetchSystemMaintenance() {
  return requestJson<{ actions: SystemMaintenanceAction[] }>("/system/maintenance");
}

export function runSystemMaintenance(actionId: SystemMaintenanceAction["id"]) {
  return requestJson<SystemMaintenanceResult>(`/system/maintenance/${encodeURIComponent(actionId)}`, {
    method: "POST",
  });
}
