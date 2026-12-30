// apps/cli/src/version.ts - single version source: apps/cli/package.json.
// (The root VERSION file is retired; release pipeline verifies tag == this field.)
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CLI_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");

export const VERSION: string = (() => {
  try {
    const pkg = JSON.parse(readFileSync(join(CLI_DIR, "package.json"), "utf8"));
    return String(pkg.version ?? "0.0.0");
  } catch {
    return "0.0.0";
  }
})();
