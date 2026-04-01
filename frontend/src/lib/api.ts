import type { AppConfig, AppConfigPayload, WanConfigPayload, WanEvent, WanStatus } from "../types";

const API_BASE = "/api";

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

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
      const payload = (await response.json()) as { error?: string };
      if (typeof payload.error === "string" && payload.error.trim()) {
        message = payload.error;
      }
    } catch {
      // Keep the generic status-based message.
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function fetchConfig() {
  return requestJson<AppConfig>("/config");
}

export function saveConfig(config: AppConfigPayload) {
  return requestJson<AppConfig>("/config", {
    method: "PUT",
    body: JSON.stringify(config),
  });
}

export function patchWan(wanId: string, patch: Partial<WanConfigPayload>) {
  return requestJson<AppConfig>(`/config/wans/${encodeURIComponent(wanId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function fetchEvents() {
  return requestJson<{ items: WanEvent[] }>("/events");
}

export function fetchStatus() {
  return requestJson<{ running_wan_ids: string[]; wans: WanStatus[] }>("/status");
}
