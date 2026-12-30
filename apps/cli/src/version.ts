// apps/cli/src/version.ts - version from the package.json.
// At build time bun --define injects __VIDAGENT_VERSION__ (works standalone).
// At runtime (bun link / repo dev) it reads apps/cli/package.json.
declare const __VIDAGENT_VERSION__: string | undefined;

function fromPackage(): string {
  try {
    // bun resolves package.json relative to the import at runtime in the repo
    const pkg = require("../package.json");
    return String(pkg.version ?? "0.0.0");
  } catch {
    return "0.0.0";
  }
}

export const VERSION: string =
  typeof __VIDAGENT_VERSION__ !== "undefined" ? __VIDAGENT_VERSION__ : fromPackage();
