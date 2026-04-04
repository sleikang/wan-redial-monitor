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
  });

  it("keeps long system values scrollable on desktop and limits the dashboard stream to four columns", () => {
    const configFilePanel = readSource("components/system/ConfigFilePanel.vue");
    const systemStatusPanel = readSource("components/system/SystemStatusPanel.vue");
    const interfaceDiscoveryPanel = readSource("components/system/InterfaceDiscoveryPanel.vue");
    const eventStream = readSource("components/EventStream.vue");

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
      /@media\s*\(min-width:\s*1200px\)\s*\{[\s\S]*\.event-stream__list\s*\{[\s\S]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\);/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__message\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__meta\s*\{[\s\S]*overflow-x:\s*auto;[\s\S]*white-space:\s*nowrap;/,
    );
    expect(configFilePanel).toMatch(
      /\.config-list__value-scroll\s*\{[\s\S]*mask-image:\s*linear-gradient\(to right,\s*transparent,\s*black 18px,\s*black calc\(100% - 18px\),\s*transparent\);/,
    );
    expect(systemStatusPanel).toMatch(
      /\.system-status-meta__value-scroll\s*\{[\s\S]*mask-image:\s*linear-gradient\(to right,\s*transparent,\s*black 18px,\s*black calc\(100% - 18px\),\s*transparent\);/,
    );
    expect(interfaceDiscoveryPanel).toMatch(
      /\.system-panel__value-scroll\s*\{[\s\S]*mask-image:\s*linear-gradient\(to right,\s*transparent,\s*black 18px,\s*black calc\(100% - 18px\),\s*transparent\);/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__message\s*\{[\s\S]*mask-image:\s*linear-gradient\(to right,\s*transparent,\s*black 18px,\s*black calc\(100% - 18px\),\s*transparent\);/,
    );
    expect(eventStream).toMatch(
      /\.event-stream__meta\s*\{[\s\S]*mask-image:\s*linear-gradient\(to right,\s*transparent,\s*black 18px,\s*black calc\(100% - 18px\),\s*transparent\);/,
    );
  });
});
