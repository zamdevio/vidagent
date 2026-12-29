// vidagent portable core CLI (stage 1 scaffold - phase 007)
// Parity target: the win32 PowerShell engine (platforms/win32). The manifest at
// packages/manifest/components.json is the single source of truth for both editions.

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function readVersion(): string {
  try {
    return readFileSync(join(ROOT, "VERSION"), "utf8").trim();
  } catch {
    return "0.0.0";
  }
}

function readManifest(): unknown {
  // stage 1: components.json is the cross-platform manifest contract.
  // The win32 edition keeps its components.psd1 (converted; see packages/manifest).
  try {
    return JSON.parse(readFileSync(join(ROOT, "packages", "manifest", "components.json"), "utf8"));
  } catch {
    return null;
  }
}

const [, , cmd = "help", ...args] = process.argv;

switch (cmd) {
  case "version": {
    console.log(`vidagent ${readVersion()}`);
    break;
  }
  case "doctor": {
    const manifest = readManifest();
    console.log("=== vidagent doctor (portable core scaffold) ===");
    console.log(`  version : ${readVersion()}`);
    console.log(`  manifest: ${manifest ? "loaded" : "missing (packages/manifest/components.json)"}`);
    console.log("  engine  : scaffold - install/uninstall/upgrade land in stage 2 (phase 007)");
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
