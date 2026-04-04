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
    expect(styles).toMatch(/--panel-inner-bg:\s*color-mix\(in srgb, var\(--panel-outer-bg\) 95%, black 5%\);/);
    expect(styles).toMatch(/--panel-control-bg:\s*var\(--panel-inner-bg\);/);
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
});
