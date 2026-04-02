import { t, type MessageKey, type ResolvedLocale } from "../i18n";
import type { WanEvent } from "../types";

function normalizeReasonParams(
  params: Record<string, unknown> | undefined,
): Record<string, string | number> | undefined {
  if (!params) {
    return undefined;
  }

  const normalized = Object.entries(params).reduce<Record<string, string | number>>(
    (result, [key, value]) => {
      if (typeof value === "string" || typeof value === "number") {
        result[key] = value;
      }
      return result;
    },
    {},
  );

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export function resolveEventMessage(
  event: WanEvent,
  locale: ResolvedLocale,
  fallbackKey: MessageKey,
): string {
  if (event.message) {
    return event.message;
  }

  if (event.reason_code) {
    return t(locale, event.reason_code as MessageKey, normalizeReasonParams(event.reason_params));
  }

  if (event.reason) {
    return event.reason;
  }

  return t(locale, fallbackKey, { wanId: event.wan_id ?? "event" });
}
