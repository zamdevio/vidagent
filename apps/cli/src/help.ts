// apps/cli/src/help.ts - the help subsystem data + renderers.
// `vidagent help` -> index; `vidagent help <command>` -> one command's detail.
import { renderHelpIndex, renderCommandHelp, type CommandDoc } from "./ui";

export const VERSION = "1.0.3";

export const COMMANDS: Array<CommandDoc & { usage: string; detail?: string[] }> = [
  {
    name: "install",
    summary: "Plan + install components (dry-run by default; --yes applies)",
    usage: "vidagent install [--id a,b] [--yes] [--dry-run] [--force]",
    options: [
      "--id <a,b,c>   Select components (default: all portable components)",
      "--yes          Apply the plan (omit = dry-run)",
      "--dry-run      Force dry-run even with --yes",
      "--force        Reinstall even when healthy",
    ],
    detail: [
      "Reads packages/manifest/components.json (the cross-platform contract).",
      "win32-only kinds (winget, nsis, registry) are skipped with a reason.",
      "Order: node -> uv -> ffmpeg -> npm tools -> drivers -> uvx/docker.",
    ],
  },
  {
    name: "doctor",
    summary: "Health check: manifest contract, versions, MCP wiring (grows in stage 2)",
    usage: "vidagent doctor",
    options: ["--json   Machine-readable envelope"],
  },
  {
    name: "upgrade",
    summary: "Check for a newer release; --apply installs it (pipeline v2)",
    usage: "vidagent upgrade [--apply] [--check-only] [--yes]",
    options: [
      "--apply        Download + swap the binary after verification",
      "--check-only   Exit 10 when an update is available, 0 otherwise",
      "--yes          Skip confirmations",
    ],
    detail: [
      "Feed: GitHub tags API (decision 0003). Integrity: SHA256SUMS (phase 008).",
      "The win32 PowerShell edition keeps its own upgrade until stage-4 parity.",
    ],
  },
  {
    name: "version",
    summary: "Print the version",
    usage: "vidagent version",
  },
  {
    name: "help",
    summary: "Show help for all commands, or one command",
    usage: "vidagent help [command]",
  },
];

export function helpIndex(): string {
  return renderHelpIndex(COMMANDS, VERSION);
}

export function helpFor(name: string): string | null {
  const doc = COMMANDS.find((c) => c.name === name);
  if (!doc) return null;
  return renderCommandHelp(doc, doc.usage, doc.detail);
}
