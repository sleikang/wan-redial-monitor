import { defineStore } from "pinia";

import { resolveAutoLocale, type LocaleMode, type ResolvedLocale } from "../i18n";

const STORAGE_KEY = "wan-monitor.localeMode";

function readStoredLocaleMode(): LocaleMode {
  const value = globalThis.localStorage?.getItem(STORAGE_KEY);

  if (value === "zh-CN" || value === "en-US" || value === "auto") {
    return value;
  }

  return "auto";
}

function readBrowserLocale(): string {
  if (typeof navigator === "undefined") {
    return "en-US";
  }

  return navigator.language;
}

export const useLocaleStore = defineStore("locale", {
  state: () => ({
    localeMode: readStoredLocaleMode() as LocaleMode,
    browserLocale: readBrowserLocale(),
  }),
  getters: {
    resolvedLocale(state): ResolvedLocale {
      return state.localeMode === "auto" ? resolveAutoLocale(state.browserLocale) : state.localeMode;
    },
  },
  actions: {
    setLocaleMode(mode: LocaleMode) {
      this.localeMode = mode;
      globalThis.localStorage?.setItem(STORAGE_KEY, mode);
    },
    setBrowserLocale(locale: string) {
      this.browserLocale = locale;
    },
  },
});
