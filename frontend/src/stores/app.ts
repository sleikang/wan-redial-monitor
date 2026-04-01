import { defineStore } from "pinia";

import { fetchConfig, fetchEvents, fetchStatus, patchWan, saveConfig } from "../lib/api";
import type { AppConfig, WanConfig, WanConfigPayload, WanEvent, WanStatus } from "../types";

const DEFAULT_GLOBAL = {
  event_buffer_size: 200,
  command_timeout_seconds: 20,
  default_cooldown_seconds: 60,
};

function cloneWan(wan: WanConfig): WanConfig {
  return {
    ...wan,
    checks: wan.checks.map((check) => ({ ...check })),
    recovery: { ...wan.recovery },
  };
}

function cloneEvent(event: WanEvent): WanEvent {
  return { ...event };
}

function toWanConfigPayload(wan: WanConfig): WanConfigPayload {
  const {
    id,
    enabled,
    display_name,
    interface_name,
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
    check_interval_seconds,
    failure_threshold,
    cooldown_seconds,
    checks: checks.map((check) => ({ ...check })),
    recovery: { ...recovery },
  };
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
    running: status.running,
  };
}

export const useAppStore = defineStore("app", {
  state: () => ({
    global: { ...DEFAULT_GLOBAL },
    wans: [] as WanConfig[],
    events: [] as WanEvent[],
    selectedWanId: null as string | null,
    loading: false,
    savingWanId: null as string | null,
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
  },
  actions: {
    setConfig(config: AppConfig) {
      this.global = { ...config.global };
      this.wans = config.wans.map(cloneWan);
    },
    setEvents(events: WanEvent[]) {
      this.events = events.map(cloneEvent);
    },
    appendEvent(event: WanEvent) {
      this.events = [cloneEvent(event), ...this.events].slice(0, this.global.event_buffer_size);
    },
    openWanEditor(wanId: string) {
      this.selectedWanId = wanId;
    },
    closeWanEditor() {
      this.selectedWanId = null;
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
    async loadDashboard() {
      this.loading = true;
      this.error = null;

      try {
        const config = await fetchConfig();
        this.setConfig(config);

        try {
          const events = await fetchEvents();
          this.setEvents(events.items);
        } catch {
          this.setEvents([]);
        }

        try {
          const status = await fetchStatus();
          this.applyStatus(status);
        } catch {
          // Leave the config in place if status is not available yet.
        }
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
      const sanitizedPatch = toWanConfigPayload({
        ...currentWan,
        ...patch,
      } as WanConfig);
      this.patchWanLocally(wanId, sanitizedPatch);
      this.savingWanId = wanId;

      try {
        const nextConfig = await patchWan(wanId, sanitizedPatch);
        this.setConfig(nextConfig);
        this.error = null;
      } catch (error) {
        this.patchWanLocally(wanId, snapshot);
        this.error = error instanceof Error ? error.message : "Failed to save WAN";
        throw error;
      } finally {
        this.savingWanId = null;
      }
    },
    async saveWholeConfig(config: AppConfig) {
      const nextConfig = await saveConfig(config);
      this.setConfig(nextConfig);
    },
    setStreamStatus(status: "idle" | "connecting" | "connected" | "error") {
      this.streamStatus = status;
    },
    receiveStreamEvent(event: WanEvent) {
      this.appendEvent(event);
    },
  },
});
