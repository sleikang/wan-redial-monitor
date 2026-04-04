import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "vitest";

test("lets page header subtitles use the available desktop width", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/PageHeader.vue"), "utf8");

  expect(source).toMatch(/\.page-header__subtitle\s*\{[\s\S]*max-width:\s*none;/);
});
