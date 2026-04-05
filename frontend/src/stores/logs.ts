import { defineStore } from "pinia";

import { useAppStore } from "./app";
import { WAN_EVENT_KEY } from "../types";
import type { EventOutcomeFilter, EventSortOrder, WanEvent } from "../types";

export type LogOutcomeFilter = EventOutcomeFilter;
export type LogTypeFilter = "all" | string;
export type LogSortOrder = EventSortOrder;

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

export const useLogsStore = defineStore("logs", {
  state: () => ({
    search: "",
    outcomeFilter: "all" as LogOutcomeFilter,
    typeFilter: "all" as LogTypeFilter,
    sortOrder: "desc" as LogSortOrder,
    cacheLimit: "500" as "200" | "500" | "1000",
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
      return this.events;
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
    setCacheLimit(cacheLimit: "200" | "500" | "1000") {
      this.cacheLimit = cacheLimit;
      useAppStore().setEventsWindowLimit(Number.parseInt(cacheLimit, 10));
    },
    selectEvent(event: WanEvent) {
      this.selectedEventKey = getEventKey(event);
    },
    clearFilters() {
      this.search = "";
      this.outcomeFilter = "all";
      this.typeFilter = "all";
      this.sortOrder = "desc";
      this.cacheLimit = "500";
      this.selectedEventKey = null;
    },
  },
});
