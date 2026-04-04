import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function readViewSource(relativePath: string) {
  return readFileSync(resolve(__dirname, "..", relativePath), "utf8");
}

function readComponentSource(relativePath: string) {
  return readFileSync(resolve(__dirname, "../..", "components", relativePath), "utf8");
}

describe("responsive content breakpoints", () => {
  it("uses the mobile log tab layout at 1260px and below", () => {
    const logsView = readViewSource("LogsView.vue");

    expect(logsView).toMatch(/@media\s*\(max-width:\s*1260px\)\s*\{/);
    expect(logsView).toMatch(
      /@media\s*\(max-width:\s*1260px\)\s*\{[\s\S]*\.logs-mobile-switcher\s*\{[\s\S]*display:\s*grid;/,
    );
    expect(logsView).toMatch(
      /@media\s*\(max-width:\s*1260px\)\s*\{[\s\S]*\.logs-desktop-layout\s*\{[\s\S]*display:\s*none;/,
    );
  });

  it("uses the mobile-style settings content layout at 1180px and below", () => {
    const settingsView = readViewSource("SettingsView.vue");
    const settingsWorkspace = readComponentSource("settings/WanSettingsWorkspace.vue");
    const globalSettingsCard = readComponentSource("settings/GlobalSettingsCard.vue");

    expect(settingsView).toMatch(/@media\s*\(max-width:\s*1180px\)\s*\{/);
    expect(settingsWorkspace).toMatch(
      /@media\s*\(max-width:\s*1180px\)\s*\{[\s\S]*\.wan-settings-workspace\s*\{[\s\S]*grid-template-columns:\s*1fr;/,
    );
    expect(settingsWorkspace).toMatch(
      /@media\s*\(max-width:\s*1180px\)\s*\{[\s\S]*\.wan-settings-workspace__sidebar\s*\{[\s\S]*display:\s*none;/,
    );
    expect(globalSettingsCard).toMatch(
      /@media\s*\(max-width:\s*1180px\)\s*\{[\s\S]*\.global-settings-card__footer\s*\{[\s\S]*flex-direction:\s*column;/,
    );
  });

  it("uses the mobile-style system content layout at 920px and below", () => {
    const systemView = readViewSource("SystemView.vue");
    const interfaceDiscoveryPanel = readComponentSource("system/InterfaceDiscoveryPanel.vue");
    const systemStatusPanel = readComponentSource("system/SystemStatusPanel.vue");
    const configFilePanel = readComponentSource("system/ConfigFilePanel.vue");

    expect(systemView).toMatch(
      /@media\s*\(max-width:\s*920px\)\s*\{[\s\S]*\.system-view__row\s*\{[\s\S]*grid-template-columns:\s*1fr;/,
    );
    expect(interfaceDiscoveryPanel).toMatch(/@media\s*\(max-width:\s*920px\)\s*\{/);
    expect(systemStatusPanel).toMatch(/@media\s*\(max-width:\s*920px\)\s*\{/);
    expect(configFilePanel).toMatch(/@media\s*\(max-width:\s*920px\)\s*\{/);
  });

  it("uses the mobile-style monitor content layout at 1180px and below", () => {
    const monitorOverview = readComponentSource("monitor/MonitorOverview.vue");

    expect(monitorOverview).toContain('window.matchMedia("(max-width: 1180px)")');
    expect(monitorOverview).toMatch(/@media\s*\(max-width:\s*1180px\)\s*\{/);
  });
});
