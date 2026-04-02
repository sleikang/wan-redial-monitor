import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { connectEventStream } from "../stream";

class FakeEventSource {
  static instances: FakeEventSource[] = [];

  onopen: (() => void) | null = null;
  onmessage: ((message: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  close() {
    this.closed = true;
  }
}

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", FakeEventSource as unknown as typeof EventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("reconnects after the stream errors and continues delivering events", async () => {
  const received: string[] = [];
  const stop = connectEventStream((event) => received.push(event.type));

  expect(FakeEventSource.instances).toHaveLength(1);

  FakeEventSource.instances[0].onerror?.(new Event("error"));
  await vi.advanceTimersByTimeAsync(2500);

  expect(FakeEventSource.instances).toHaveLength(2);

  FakeEventSource.instances[1].onmessage?.(
    new MessageEvent("message", { data: JSON.stringify({ type: "check_result" }) }),
  );

  expect(received).toEqual(["check_result"]);

  stop();
  expect(FakeEventSource.instances.every((instance) => instance.closed)).toBe(true);
});
