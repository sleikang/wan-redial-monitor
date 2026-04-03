import { defineStore } from "pinia";

import { useAppStore } from "./app";
import { WAN_EVENT_KEY } from "../types";
import type { WanEvent } from "../types";

export type LogOutcomeFilter = "all" | "ok" | "error";
export type LogTypeFilter = "all" | string;
export type LogSortOrder = "desc" | "asc";

type AnnotatedLogEvent = {
  event: WanEvent;
  key: string;
};

export function getEventKey(event: WanEvent): string {
  return (event as WanEvent & { [WAN_EVENT_KEY]?: string })[WAN_EVENT_KEY] ?? "";
}

function annotateEvent(event: WanEvent): AnnotatedLogEvent {
  return {
    event,
    key: getEventKey(event),
  };
}

function matchesOutcome(event: WanEvent, outcomeFilter: LogOutcomeFilter): boolean {
  if (outcomeFilter === "all") {
    return true;
  }

  if (outcomeFilter === "ok") {
    return event.ok === true;
  }

  return event.ok === false;
}

function compareEventsByTimestamp(left: WanEvent, right: WanEvent, sortOrder: LogSortOrder): number {
  const leftTimestamp = typeof left.timestamp === "string" ? left.timestamp : "";
  const rightTimestamp = typeof right.timestamp === "string" ? right.timestamp : "";
  if (!leftTimestamp && !rightTimestamp) {
    return 0;
  }
  if (!leftTimestamp) {
    return 1;
  }
  if (!rightTimestamp) {
    return -1;
  }
  return sortOrder === "desc"
    ? rightTimestamp.localeCompare(leftTimestamp)
    : leftTimestamp.localeCompare(rightTimestamp);
}

export const useLogsStore = defineStore("logs", {
  state: () => ({
    search: "",
    outcomeFilter: "all" as LogOutcomeFilter,
    typeFilter: "all" as LogTypeFilter,
    sortOrder: "desc" as LogSortOrder,
    selectedEventKey: null as string | null,
  }),
  getters: {
    events(): WanEvent[] {
      return useAppStore().events;
    },
    annotatedEvents(): AnnotatedLogEvent[] {
      return this.events.map((event) => annotateEvent(event));
    },
    eventTypes(): string[] {
      return Array.from(new Set(this.events.map((event) => event.type))).sort((left, right) =>
        left.localeCompare(right),
      );
    },
    filteredEvents(): WanEvent[] {
      const search = this.search.trim().toLowerCase();

      const filtered = this.events.filter((event) => {
        if (this.typeFilter !== "all" && event.type !== this.typeFilter) {
          return false;
        }

        if (!matchesOutcome(event, this.outcomeFilter)) {
          return false;
        }

        if (!search) {
          return true;
        }

        return JSON.stringify(event).toLowerCase().includes(search);
      });

      return [...filtered].sort((left, right) => compareEventsByTimestamp(left, right, this.sortOrder));
    },
    selectedEvent(): WanEvent | null {
      if (!this.selectedEventKey) {
        return null;
      }

      return (
        this.annotatedEvents.find((item) => item.key === this.selectedEventKey)?.event ??
        null
      );
    },
  },
  actions: {
    setSearch(search: string) {
      this.search = search;
    },
    setOutcomeFilter(outcomeFilter: LogOutcomeFilter) {
      this.outcomeFilter = outcomeFilter;
    },
    setTypeFilter(typeFilter: LogTypeFilter) {
      this.typeFilter = typeFilter;
    },
    setSortOrder(sortOrder: LogSortOrder) {
      this.sortOrder = sortOrder;
    },
    selectEvent(event: WanEvent) {
      this.selectedEventKey = getEventKey(event);
    },
    clearFilters() {
      this.search = "";
      this.outcomeFilter = "all";
      this.typeFilter = "all";
      this.sortOrder = "desc";
      this.selectedEventKey = null;
    },
  },
});
