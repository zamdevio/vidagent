// vidagent portable core CLI (stage 1 scaffold - phase 007)
// Parity target: the win32 PowerShell engine (platforms/win32). The manifest at
// packages/manifest/components.json is the single source of truth for both editions.

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadManifest, manifestSummary } from "../../../packages/manifest/src/index";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function readVersion(): string {
  try {
    return readFileSync(join(ROOT, "VERSION"), "utf8").trim();
  } catch {
    return "0.0.0";
  }
}

const [, , cmd = "help", ...args] = process.argv;

switch (cmd) {
  case "version": {
    console.log(`vidagent ${readVersion()}`);
    break;
  }
  case "doctor": {
    console.log("=== vidagent doctor (portable core) ===");
    console.log(`  version : ${readVersion()}`);
    try {
      const m = loadManifest();
      console.log("  manifest: contract OK");
      for (const line of manifestSummary(m)) console.log(line);
    } catch (e) {
      console.error("  manifest: " + (e as Error).message);
    }
    console.log("  engine  : install/uninstall/upgrade land in stage 2 (phase 007)");
    break;
  }
  case "help":
  default: {
    console.log(`vidagent ${readVersion()} - free local video editing with AI agents

Usage: vidagent <command>

Commands:
  version   print the version
  doctor    health check (scaffold)
  help      this text

Editions:
  win32     platforms/win32 (PowerShell engine, launcher.bat entrypoints)
  portable  this Bun CLI (phase 007, staging)
`);
  }
}
