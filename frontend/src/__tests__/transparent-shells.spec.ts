import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function readSource(relativePath: string) {
  return readFileSync(resolve(__dirname, "..", relativePath), "utf8");
}

describe("transparent workspace shells", () => {
  it("keeps shared route shells transparent for settings, logs, and system pages", () => {
    const styles = readSource("styles.css");

    expect(styles).toMatch(
      /\.route-view--settings,\s*\.route-view--logs,\s*\.route-view--system\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
  });

  it("keeps large empty state panels transparent so only concrete cards carry glass fills", () => {
    const settingsWorkspace = readSource("components/settings/WanSettingsWorkspace.vue");
    const globalSettingsCard = readSource("components/settings/GlobalSettingsCard.vue");
    const drawerPanel = readSource("components/WanEditorDrawer.vue");
    const logFilters = readSource("components/logs/LogFilters.vue");
    const logList = readSource("components/logs/LogList.vue");
    const logDetail = readSource("components/logs/LogDetailPanel.vue");
    const systemConfig = readSource("components/system/ConfigFilePanel.vue");
    const systemInterfaces = readSource("components/system/InterfaceDiscoveryPanel.vue");
    const systemStatus = readSource("components/system/SystemStatusPanel.vue");
    const systemMaintenance = readSource("components/system/MaintenancePanel.vue");

    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__sidebar\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(globalSettingsCard).toMatch(
      /\.global-settings-card\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(drawerPanel).toMatch(
      /\.drawer-panel--inline\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(logFilters).toMatch(
      /\.log-filters\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(logList).toMatch(
      /\.log-list\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(logDetail).toMatch(
      /\.log-detail-panel\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(systemConfig).toMatch(
      /\.system-panel\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(systemInterfaces).toMatch(
      /\.system-panel\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(systemStatus).toMatch(
      /\.system-panel\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
    expect(systemMaintenance).toMatch(
      /\.system-panel\s*\{[\s\S]*background:\s*transparent;[\s\S]*backdrop-filter:\s*none;/,
    );
  });
});
