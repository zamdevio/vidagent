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
      ["--lane <preset>", "Brain lane preset: a | b-claude | b-codex | b-both (asks in TTY)"],
      ["--id <list>", "Explicit component ids (overrides --lane)"],
      ["--agents <list>", "Agent CLIs to include: opencode, claude, codex (comma-separated)"],
      ["--yes", "Auto-continue on failures, no confirms"],
      ["--force", "Reinstall even when already healthy"],
      ["--dry-run", "Print the plan even with --yes"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "The plan is always printed first and health-annotated: healthy installs skip,",
      "present-but-broken builds recover, --force reworks everything.",
      "Failures ask to continue/stop in a TTY; --yes auto-continues.",
      "Package-manager chain: npm -> pnpm -> yarn (first available is used).",
      "uv/docker/node are safety-classed: shared dirs of package managers are",
      "never blanket-removed; per-tool cleanup only.",
    ],
    examples: [
      "vidagent install                      # asks lane in TTY, plans, confirms",
      "vidagent install --lane a --yes       # lane A, no prompts",
      "vidagent install --id kinocut --yes",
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
      "At least one brain lane (opencode OR ocproxy) is required - both may be present.",
    ],
    related: ["install"],
  },
  wire: {
    name: "wire",
    summary: "Persistently wire a driver (claude/codex) through the ocproxy hub",
    usage: "vidagent wire <claude|codex> [--upstream NAME[,NAME]] [--rotate] [--yes]",
    options: [
      ["--upstream <names>", "Comma-separated hub upstreams, first = default model (default: first enabled)"],
      ["--rotate", "Remove and re-mint the token (default: update providers in place, keep secret)"],
      ["--yes", "Skip confirmation prompts"],
      ["-h, --help", "Show this help"],
    ],
    detail: [
      "Creates or updates the driver token; updates providers in place without rotating",
      "the secret so already-open terminals stay valid.",
      "Claude: managed env + ~/.claude/settings.json modelPicker generated from ocproxy.",
      "Codex: managed catalog + model_catalog_json in ~/.codex/config.toml; restarts the",
      "Codex app-server daemon when running so /model reloads.",
      "For a zero-write session use: vidagent claude | vidagent codex",
    ],
    related: ["claude", "codex", "install", "doctor"],
  },
  claude: {
    name: "claude",
    summary: "Launch Claude Code with vidagent's ocproxy env + model catalog (no config writes)",
    usage: "vidagent claude [claude args...]",
    options: [["[args...]", "Passed through to claude"]],
    detail: [
      "Generates a managed --settings session file (env + /model picker) and launches",
      "claude with it; your ~/.claude/settings.json is not modified.",
      "Refresh is automatic: models are read from the wired token's /v1/models.",
    ],
    examples: ["vidagent claude", 'vidagent claude -p "reply PONG" --model gemini-4-carbon'],
    related: ["codex", "wire"],
  },
  codex: {
    name: "codex",
    summary: "Launch Codex with vidagent's ocproxy env + model catalog (no config writes)",
    usage: "vidagent codex [codex args...]",
    options: [["[args...]", "Passed through to codex"]],
    detail: [
      "Passes model/provider/catalog through codex -c overrides and refreshes the",
      "managed catalog; ~/.codex/config.toml is not modified.",
    ],
    examples: ["vidagent codex", 'vidagent codex exec --skip-git-repo-check "reply PONG"'],
    related: ["claude", "wire"],
  },
  new: {
    name: "new",
    summary: "Create a ready-to-edit Cuthol project (template + script + voiceover defaults)",
    usage: "vidagent new <name> [--style light|dark|blank] [--aspect 9:16|16:9|1:1|4:5] [--fps 30] [--title <text>] [--voice andrew] [--add-to <dir>] [--force]",
    options: [
      ["--style <name>", "light (default), dark, or blank"],
      ["--aspect <ratio>", "9:16 (default), 16:9, 1:1, 4:5"],
      ["--fps <n>", "Frame rate (default 30)"],
      ["--title <text>", "Project title (default: name)"],
      ["--voice <id>", "Default edge-tts alias/id (default andrew)"],
      ["--add-to <dir>", "Create the project inside an existing directory"],
      ["--force", "Reuse a non-empty directory / overwrite template files"],
    ],
    detail: [
      "No network, no AI calls, never launches an agent.",
      "Creates the Cuthol workspace, scaffolds compositions/main, writes the template",
      "index.html + tools/synth_assets.py, sets the project TTS provider to",
      "ext:tts-command, and writes SCRIPT.md / README.md with a paste-ready prompt.",
    ],
    examples: [
      "vidagent new my-short",
      "vidagent new launch --style dark --aspect 16:9 --voice ava",
      "vidagent new promo --add-to existing-dir --force",
    ],
    related: ["install", "voice", "claude", "codex"],
  },
  voice: {
    name: "voice",
    summary: "List edge-tts voices (curated aliases + online full list)",
    usage: "vidagent voice list [--lang <code>] [--json]",
    options: [
      ["--lang <code>", "Filter voices by locale prefix (en, en-GB, tr...)"],
      ["--json", "Machine-readable output"],
    ],
    detail: [
      "Curated aliases work offline (andrew, ava, aria, ana, brian, emma, guy, jenny, oliver, hollie).",
      "When online, asks edge-tts for its full voice list via uv; degrades gracefully offline.",
      "edge-tts is free and keyless but online (network required at synthesis).",
    ],
    examples: ["vidagent voice list", "vidagent voice list --lang tr --json"],
    related: ["new", "install"],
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
  config: {
    name: "config",
    summary: "Manage vidagent config and cross-shell driver env",
    usage: "vidagent config [env] [set|unset|apply|list]",
    options: [
      ["env list", "Show managed env vars (masked secrets)"],
      ["env set KEY=VALUE ...", "Set managed env vars + activate across shells"],
      ["env unset KEY ...", "Remove managed env vars + re-activate"],
      ["env apply", "Re-generate env.sh / env.fish (re-activate)"],
    ],
    detail: [
      "Canonical store: ~/.config/vidagent/config.json (managedEnv).",
      "Activation generates env.sh (sh/bash/zsh) and env.fish (fish); win32 uses setx.",
      "User configs (opencode, codex, ocproxy) are never modified by this command.",
    ],
    related: ["wire", "doctor"],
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
    detail: ["Aliases: i = install, uni = uninstall, up = upgrade, ver = version, n = new"],
    related: ["install", "wire", "config", "uninstall", "doctor", "upgrade"],
  },
};

const GH = "https://github.com/zamdevio/vidagent";

const ALIASES: Record<string, string> = {
  install: "i", uninstall: "uni", upgrade: "up", version: "ver", new: "n",
};

export function helpIndex(): string {
  const lines = [
    fmt.bold("vidagent") + fmt.dim(" — free local video editing with AI agents"),
    "",
    fmt.bold("Usage:"),
    `  ${C("vidagent")} <command> [options]`,
    "",
    fmt.bold("Commands:"),
    ...Object.values(COMMANDS)
      .filter((c) => c.name !== "about") // dedicated printer, not a workflow command
      .map((c) => {
        const alias = ALIASES[c.name];
        const nameCol = alias ? `${fmt.green(alias)}${fmt.dim("|")}${C(c.name)}` : C(c.name);
        return `  ${nameCol.padEnd(16)} ${c.summary}`;
      }),
    "",
    fmt.bold("Docs:"),
    `  ${C("https://github.com/zamdevio/vidagent")}`,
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
