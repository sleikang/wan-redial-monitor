import enUS from "./messages/en-US";
import zhCN from "./messages/zh-CN";

export type LocaleMode = "auto" | "zh-CN" | "en-US";
export type ResolvedLocale = "zh-CN" | "en-US";
export type MessageKey = keyof typeof enUS;

export const messages = {
  "en-US": enUS,
  "zh-CN": zhCN,
} as const;

export function normalizeLocale(value: string | null | undefined): ResolvedLocale {
  const normalized = value?.trim().toLowerCase();

  if (normalized?.startsWith("zh")) {
    return "zh-CN";
  }

  return "en-US";
}

export function resolveAutoLocale(browserLocale: string | null | undefined): ResolvedLocale {
  return normalizeLocale(browserLocale);
}

export function t(
  locale: ResolvedLocale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const template = messages[locale][key] ?? messages["en-US"][key];

  if (!params) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (_match: string, token: string) => {
    const value = params[token];
    return value === undefined ? `{${token}}` : String(value);
  });
}
