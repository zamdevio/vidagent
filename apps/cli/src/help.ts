// apps/cli/src/help.ts - ocproxy-style help: index + per-command detail with
// Related sections, long options table, examples. help|-h|--help all route here.
import { VERSION } from "./version";
import { fmt } from "./ui";

export interface CmdHelp {
  name: string;
  summary: string;
  usage: string;
  options: Array<[string, string]>;
  detail?: string[];
  related?: string[];
  examples?: string[];
}

const C = (s: string) => fmt.cyan(s);

export const COMMANDS: Record<string, CmdHelp> = {
  install: {
    name: "install",
    summary: "Plan and install components from the manifest (dry-run by default)",
    usage: "vidagent install [options]",
    options: [
      ["--id <list>", "Comma-separated component ids (default: all portable)"],
      ["--yes", "Apply the plan instead of printing it"],
      ["--force", "Reinstall even when already healthy"],
      ["--dry-run", "Print the plan even with --yes"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "Components come from packages/manifest/components.json (cross-platform contract).",
      "win32-only kinds (winget, nsis, registry) are skipped on this platform with a reason.",
      "Install order respects dependencies: node -> uv -> ffmpeg -> npm tools -> drivers.",
      "The plan is always printed first and health-annotated: healthy installs are",
      "skipped, present-but-broken builds are recovered, --force reworks everything.",
      "Non-interactive shells stop after printing; apply needs --yes (or TTY confirm).",
    ],
    related: ["uninstall", "doctor"],
    examples: ["vidagent install --id kinocut,yabbe --yes", "vidagent install --dry-run"],
  },
  uninstall: {
    name: "uninstall",
    summary: "Plan and remove installed components (dry-run by default)",
    usage: "vidagent uninstall [options] [ids]",
    options: [
      ["ids", "Optional comma-separated ids; omit for detected plan"],
      ["--delete-all", "Also remove user data folders (default: apps only, data kept)"],
      ["--data <path>", "Extra user data path to consider (repeatable)"],
      ["--yes", "Skip confirmations"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "Presence-detected: only components found on this machine are planned.",
      "In a TTY you get a picker: app and data are separate choices per component.",
      "Default keeps all user data (configs, workspaces). --delete-all removes it too.",
    ],
    related: ["install", "doctor"],
  },
  doctor: {
    name: "doctor",
    summary: "Health check: manifest, tools, brain lane, MCP wiring, drivers",
    usage: "vidagent doctor [options]",
    options: [
      ["--json", "Machine-readable envelope (dashboard consumes this)"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "Brain-lane rule (decision 0006): at least one lane (opencode OR ocproxy) is required.",
      "Lane A = opencode cli, lane B = ocproxy hub; both may be present.",
    ],
    related: ["install"],
  },
  upgrade: {
    name: "upgrade",
    summary: "Check for a newer release; --apply installs it",
    usage: "vidagent upgrade [options]",
    options: [
      ["--apply", "Download, verify and swap the binary"],
      ["--check-only", "Exit 10 when an update exists, 0 otherwise"],
      ["--force", "Reinstall the same version"],
      ["--yes", "Skip the confirmation prompt"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "Feed: GitHub tags API. Integrity: SHA256SUMS when the release provides them.",
      "Binary swap is atomic (write temp -> rename), VERSION follows the new tag.",
    ],
    related: ["doctor"],
  },
  version: {
    name: "version",
    summary: "Print the version",
    usage: "vidagent version",
    options: [],
  },
  about: {
    name: "about",
    summary: "What vidagent is (description)",
    usage: "vidagent about",
    options: [],
  },
  help: {
    name: "help",
    summary: "Show help for all commands, or one command",
    usage: "vidagent help [command]",
    options: [],
    related: ["install", "uninstall", "doctor", "upgrade"],
  },
};

export function helpIndex(): string {
  const lines = [
    `vidagent ${VERSION}`,
    "",
    fmt.bold("Usage:"),
    `  ${C("vidagent")} <command> [options]`,
    "",
    fmt.bold("Commands:"),
    ...Object.values(COMMANDS).map(
      (c) => `  ${C(c.name.padEnd(10))} ${c.summary}`
    ),
    "",
    fmt.dim(`Run 'vidagent help <command>' for one command. 'vidagent help' lists all.`),
  ];
  return lines.join("\n");
}

export function helpFor(name: string): string | null {
  const c = COMMANDS[name];
  if (!c) return null;
  const lines: string[] = [
    fmt.bold(c.name),
    `  ${c.summary}`,
    "",
    fmt.bold("Usage:"),
    `  ${c.usage}`,
  ];
  if (c.options.length) {
    lines.push("", fmt.bold("Options:"));
    for (const [flag, desc] of c.options) lines.push(`  ${C(flag.padEnd(14))} ${desc}`);
  }
  if (c.detail?.length) {
    lines.push("", fmt.bold("Notes:"));
    for (const d of c.detail) lines.push(`  ${fmt.dim(d)}`);
  }
  if (c.examples?.length) {
    lines.push("", fmt.bold("Examples:"));
    for (const e of c.examples) lines.push(`  ${fmt.dim("$")} ${e}`);
  }
  if (c.related?.length) {
    lines.push("", `${fmt.dim("Related:")}`);
    lines.push(`  ${C(c.related.join("  ·  "))}`);
  }
  return lines.join("\n");
}
