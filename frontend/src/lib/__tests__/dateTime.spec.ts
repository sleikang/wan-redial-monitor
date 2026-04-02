import { describe, expect, test, vi } from "vitest";

import { formatLocalTimestamp } from "../dateTime";

describe("formatLocalTimestamp", () => {
  test("formats ISO timestamps with millisecond precision", () => {
    const spy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(
      () =>
        ({
          formatToParts: () => [
            { type: "year", value: "2026" },
            { type: "month", value: "04" },
            { type: "day", value: "02" },
            { type: "hour", value: "14" },
            { type: "minute", value: "14" },
            { type: "second", value: "11" },
            { type: "fractionalSecond", value: "745" },
          ],
        }) as Intl.DateTimeFormat,
    );

    expect(formatLocalTimestamp("2026-04-02T06:14:11.745224+00:00")).toBe("2026-04-02 14:14:11.745");

    spy.mockRestore();
  });

  test("returns null for empty values", () => {
    expect(formatLocalTimestamp(null)).toBeNull();
    expect(formatLocalTimestamp(undefined)).toBeNull();
  });
});
