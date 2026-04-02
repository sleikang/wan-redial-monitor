import type { WanEvent } from "../types";

export function connectEventStream(
  onEvent: (event: WanEvent) => void,
  onError?: (error: Event) => void,
  onOpen?: () => void,
) {
  if (typeof EventSource === "undefined") {
    return () => {};
  }

  let stopped = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let source: EventSource | null = null;

  const connect = () => {
    if (stopped) {
      return;
    }

    source = new EventSource("/api/stream");

    source.onopen = () => {
      onOpen?.();
    };

    source.onmessage = (message) => {
      try {
        onEvent(JSON.parse(message.data) as WanEvent);
      } catch {
        onError?.(new Event("error"));
      }
    };

    source.onerror = (event) => {
      onError?.(event);
      source?.close();
      source = null;

      if (stopped || reconnectTimer) {
        return;
      }

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 2000);
    };
  };

  connect();

  return () => {
    stopped = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    source?.close();
    source = null;
  };
}
