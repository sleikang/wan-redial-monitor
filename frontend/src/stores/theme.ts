import { defineStore } from "pinia";

import type { ThemeMode } from "../types";

type ResolvedTheme = "light" | "dark";

function getThemeMediaQuery() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }

  return window.matchMedia("(prefers-color-scheme: dark)");
}

export const useThemeStore = defineStore("theme", {
  state: () => ({
    themeMode: "auto" as ThemeMode,
    prefersDark: false,
    mediaQueryBound: false,
  }),
  getters: {
    resolvedTheme(state): ResolvedTheme {
      if (state.themeMode === "light" || state.themeMode === "dark") {
        return state.themeMode;
      }

      return state.prefersDark ? "dark" : "light";
    },
  },
  actions: {
    applyTheme() {
      if (typeof document === "undefined") {
        return;
      }

      document.documentElement.dataset.theme = this.resolvedTheme;
    },
    setThemeMode(mode: ThemeMode) {
      this.themeMode = mode;
      this.applyTheme();
    },
    syncSystemPreference() {
      const mediaQuery = getThemeMediaQuery();
      this.prefersDark = mediaQuery?.matches ?? false;
      this.applyTheme();
    },
    handleMediaQueryChange(event: MediaQueryListEvent) {
      this.prefersDark = event.matches;
      this.applyTheme();
    },
    startSystemThemeSync() {
      if (this.mediaQueryBound) {
        this.syncSystemPreference();
        return;
      }

      const mediaQuery = getThemeMediaQuery();
      this.prefersDark = mediaQuery?.matches ?? false;
      mediaQuery?.addEventListener("change", this.handleMediaQueryChange);
      this.mediaQueryBound = true;
      this.applyTheme();
    },
    stopSystemThemeSync() {
      if (!this.mediaQueryBound) {
        return;
      }

      const mediaQuery = getThemeMediaQuery();
      mediaQuery?.removeEventListener("change", this.handleMediaQueryChange);
      this.mediaQueryBound = false;
    },
  },
});
