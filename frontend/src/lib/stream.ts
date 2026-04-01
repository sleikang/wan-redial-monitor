import type { WanEvent } from "../types";

export function connectEventStream(
  onEvent: (event: WanEvent) => void,
  onError?: (error: Event) => void,
  onOpen?: () => void,
) {
  if (typeof EventSource === "undefined") {
    return () => {};
  }

  const source = new EventSource("/api/stream");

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
  };

  return () => {
    source.close();
  };
}
