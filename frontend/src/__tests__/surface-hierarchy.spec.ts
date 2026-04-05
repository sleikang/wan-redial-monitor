import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function readSource(relativePath: string) {
  return readFileSync(resolve(__dirname, "..", relativePath), "utf8");
}

describe("surface hierarchy", () => {
  it("defines shared outer, inner, and control surface tokens for the light theme", () => {
    const styles = readSource("styles.css");

    expect(styles).toMatch(/--panel-outer-bg:\s*var\(--glass-shell-bg\);/);
    expect(styles).toMatch(/--glass-shell-bg:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.72\), rgba\(239, 246, 255, 0\.58\)\);/);
    expect(styles).toMatch(/--panel-inner-bg:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.82\), rgba\(229, 239, 255, 0\.64\)\);/);
    expect(styles).toMatch(/--panel-control-bg:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.92\), rgba\(235, 244, 255, 0\.76\)\);/);
    expect(styles).toMatch(/--panel-item-border:\s*rgba\(158, 191, 255, 0\.76\);/);
    expect(styles).toMatch(/--panel-item-shadow:\s*inset 0 1px 0 rgba\(255, 255, 255, 0\.86\);/);
    expect(styles).toMatch(/--panel-hover-bg:\s*linear-gradient\(180deg, rgba\(223, 236, 255, 0\.46\), rgba\(205, 225, 255, 0\.3\)\);/);
    expect(styles).toMatch(/--panel-hover-border:\s*rgba\(151, 186, 255, 0\.68\);/);
    expect(styles).toMatch(/--panel-selected-bg:\s*linear-gradient\(180deg, rgba\(213, 230, 255, 0\.58\), rgba\(190, 217, 255, 0\.4\)\);/);
    expect(styles).toMatch(/--panel-selected-border:\s*rgba\(133, 173, 255, 0\.78\);/);
  });

  it("does not use the removed glass surface shadow token anywhere in the frontend source", () => {
    const frontendRoot = resolve(__dirname, "..");
    const files = [
      "styles.css",
      "components/WanCard.vue",
      "components/EventStream.vue",
      "components/WanEditorDrawer.vue",
      "components/logs/LogFilters.vue",
      "components/logs/LogList.vue",
      "components/logs/LogDetailPanel.vue",
      "components/settings/GlobalSettingsCard.vue",
      "components/settings/WanSettingsWorkspace.vue",
      "components/system/ConfigFilePanel.vue",
      "components/system/InterfaceDiscoveryPanel.vue",
      "components/system/MaintenancePanel.vue",
      "components/system/SystemStatusPanel.vue",
      "components/ui/BaseField.vue",
      "components/ui/GlassSelect.vue",
    ];

    for (const relativePath of files) {
      const content = readFileSync(resolve(frontendRoot, relativePath), "utf8");
      expect(content).not.toContain("var(--glass-surface-shadow)");
    }
  });

  it("keeps the wan tab menu above the editor content and avoids hard-coded gray check cards", () => {
    const settingsWorkspace = readSource("components/settings/WanSettingsWorkspace.vue");
    const checksEditor = readSource("components/forms/ChecksEditor.vue");
    const glassSelect = readSource("components/ui/GlassSelect.vue");
    const baseField = readSource("components/ui/BaseField.vue");
    const globalSettingsCard = readSource("components/settings/GlobalSettingsCard.vue");
    const drawerPanel = readSource("components/WanEditorDrawer.vue");

    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__tabs\s*\{[\s\S]*position:\s*relative;[\s\S]*z-index:\s*4;/,
    );
    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__tab-menu\s*\{[\s\S]*z-index:\s*24;/,
    );
    expect(checksEditor).toMatch(
      /\.check-card\s*\{[\s\S]*background:\s*var\(--panel-inner-bg\);/,
    );
    expect(checksEditor).not.toContain("background: rgba(255, 255, 255, 0.14);");
    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__wan\s*\{[\s\S]*border:\s*1px solid var\(--panel-item-border\);[\s\S]*box-shadow:\s*var\(--panel-item-shadow\);/,
    );
    expect(glassSelect).toMatch(
      /\.glass-select__option\s*\{[\s\S]*border:\s*1px solid var\(--panel-item-border\);[\s\S]*box-shadow:\s*var\(--panel-item-shadow\);/,
    );
    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__tab\s*\{[\s\S]*border:\s*0;/,
    );
    expect(settingsWorkspace).toMatch(
      /\.wan-settings-workspace__tab--active\s*\{[\s\S]*border:\s*1px solid var\(--panel-selected-border\);/,
    );
    expect(baseField).toMatch(
      /\.base-field\s*:deep\(\.field-control:focus-visible\)\s*\{[\s\S]*box-shadow:[\s\S]*0 0 0 3px color-mix\(in srgb, var\(--accent\) 18%, transparent\);[\s\S]*\}/,
    );
    expect(baseField).not.toMatch(
      /\.base-field\s*:deep\(\.field-control:focus-visible\)\s*\{[\s\S]*inset 4px 0 0 color-mix\(in srgb, var\(--accent\) 62%, white\)/,
    );
    expect(baseField).not.toMatch(
      /\.base-field\s*:deep\(\.field-control:focus-visible\)\s*\{[\s\S]*font-weight:\s*700;/,
    );
    expect(globalSettingsCard).toMatch(
      /\.global-settings-card__form\s*\{[\s\S]*padding-left:\s*3px;[\s\S]*padding-right:\s*4px;/,
    );
    expect(drawerPanel).toContain(":deep(.drawer-panel__body)");
    expect(drawerPanel).toContain("padding-left: 3px;");
    expect(drawerPanel).toContain("padding-right: 4px;");
  });

  it("keeps long system values scrollable on desktop and limits the dashboard stream to four columns", () => {
    const configFilePanel = readSource("components/system/ConfigFilePanel.vue");
    const systemStatusPanel = readSource("components/system/SystemStatusPanel.vue");
    const interfaceDiscoveryPanel = readSource("components/system/InterfaceDiscoveryPanel.vue");
    const eventStream = readSource("components/EventStream.vue");
    const monitorOverview = readSource("components/monitor/MonitorOverview.vue");
    const monitorView = readSource("views/MonitorView.vue");
    const wanCard = readSource("components/WanCard.vue");

    expect(configFilePanel).toMatch(
      /\.config-list__value-scroll\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;[\s\S]*scrollbar-width:\s*none;/,
    );
    expect(systemStatusPanel).toMatch(
      /\.system-status-meta__value-scroll\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;[\s\S]*scrollbar-width:\s*none;/,
    );
    expect(interfaceDiscoveryPanel).toMatch(
      /\.system-panel__value-scroll\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;[\s\S]*scrollbar-width:\s*none;/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__list\s*\{[\s\S]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\);[\s\S]*overflow:\s*hidden;/,
    );
    expect(eventStream).not.toMatch(/grid-auto-flow:\s*column;/);
    expect(eventStream).toMatch(
      /\.event-stream--compact\s*\{[\s\S]*height:\s*168px;/,
    );
    expect(eventStream).toMatch(
      /@media\s*\(max-width:\s*720px\)\s*\{[\s\S]*\.event-stream__list\s*\{[\s\S]*grid-template-columns:\s*repeat\(2,\s*minmax\(180px,\s*1fr\)\);/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__message\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__meta\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;/,
    );
    expect(monitorOverview).toContain('class="monitor-overview__grid-shell panel-scroll-y"');
    expect(monitorOverview).toMatch(
      /\.monitor-overview__grid-shell\s*\{[\s\S]*min-height:\s*0;[\s\S]*height:\s*100%;[\s\S]*padding-right:\s*4px;/,
    );
    expect(monitorOverview).toMatch(
      /\.monitor-overview__grid\s*\{[\s\S]*align-content:\s*start;/,
    );
    expect(monitorOverview).toMatch(
      /\.monitor-overview\s*\{[\s\S]*grid-template-rows:\s*auto minmax\(0,\s*1fr\) auto;[\s\S]*height:\s*100%;/,
    );
    expect(monitorView).toMatch(
      /\.route-view--monitor\s*\{[\s\S]*grid-template-rows:\s*auto minmax\(0,\s*1fr\);/,
    );
    expect(monitorView).toMatch(
      /\.route-workspace--fill\s*\{[\s\S]*height:\s*100%;/,
    );
    expect(wanCard).not.toMatch(/\.wan-card\s*\{[\s\S]*height:\s*100%;/);
  });

  it("keeps the mobile logs tab active state visibly selected", () => {
    const logsView = readSource("views/LogsView.vue");

    expect(logsView).toMatch(
      /\.logs-mobile-switcher__tab--active\s*\{[\s\S]*background:\s*var\(--panel-selected-bg\);/,
    );
    expect(logsView).toMatch(
      /\.logs-mobile-switcher__tab--active\s*\{[\s\S]*border-color:\s*var\(--panel-selected-border\);/,
    );
    expect(logsView).toMatch(
      /\.logs-mobile-switcher__tab--active\s*\{[\s\S]*box-shadow:\s*var\(--panel-selected-shadow\);/,
    );
  });

  it("keeps the desktop logs layout constrained to the workspace width", () => {
    const styles = readSource("styles.css");
    const logsView = readSource("views/LogsView.vue");

    expect(styles).toMatch(/\.route-view\s*\{[\s\S]*min-width:\s*0;/);
    expect(styles).toMatch(/\.route-workspace\s*\{[\s\S]*min-width:\s*0;/);
    expect(styles).toMatch(/\.route-workspace--fill\s*\{[\s\S]*min-width:\s*0;/);
    expect(styles).toMatch(/\.route-grid\s*\{[\s\S]*min-width:\s*0;/);
    expect(logsView).toMatch(/\.route-workspace--fill\s*\{[\s\S]*min-width:\s*0;/);
    expect(logsView).toMatch(/\.logs-desktop-layout\s*\{[\s\S]*width:\s*100%;/);
    expect(logsView).toMatch(/\.logs-desktop-layout\s*\{[\s\S]*max-width:\s*100%;/);
    expect(logsView).toMatch(/\.logs-desktop-grid\s*\{[\s\S]*min-width:\s*0;/);
  });
});
