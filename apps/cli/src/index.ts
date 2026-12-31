#!/usr/bin/env bun
// vidagent portable core CLI (stage 2 - phase 007)
// Shared behavior lives in packages/core (CLI and apps/web call the same layer).
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { installCommand } from "./commands/install";
import { migrateManagedDir } from "./engine/config";
import { uninstallCommand } from "./commands/uninstall";
import { upgradeCommand } from "./commands/upgrade";
import { doctorCommand } from "./commands/doctor";
import { wireCommand } from "./commands/wire";
import { launchCommand } from "./commands/launch";
import { voiceCommand } from "./commands/voice";
import { newCommand } from "./commands/new";
import { configCommand } from "./commands/config";
import { aboutCommand } from "./commands/about";
import { helpIndex, helpFor } from "./help";
import { VERSION } from "./version";
import { banner, fmt, uiError } from "./ui";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const [, , cmd, ...args] = process.argv;

const ABOUT = `vidagent ${VERSION} — free local video editing with AI agents.

Installs and wires a local editing stack (cuthol, agentcut, kinocut MCP servers)
that an AI agent client drives: OpenCode CLI (built-in free-lane) or an ocproxy
hub feeding Claude Code / Codex. Everything runs on your machine.

Common start:  vidagent install --yes      then open OpenCode and talk.
Docs:          docs/brain-lane.md (which brain?), docs/examples.md (prompts).`;

const VALUE_FLAGS = new Set(["id", "lane", "data", "agents", "style", "aspect", "fps", "title", "voice", "add-to"]);
function parseFlags(argv: string[]) {
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") continue;
    if (a.startsWith("--")) {
      const raw = a.slice(2);
      const eq = raw.indexOf("=");
      const key = eq !== -1 ? raw.slice(0, eq) : raw;
      let v: string | undefined = eq !== -1 ? raw.slice(eq + 1) : undefined;
      if (v === undefined && VALUE_FLAGS.has(key)) {
        v = argv[++i];
        if (v === undefined) throw new Error(`--${key} needs a value`);
      }
      if (v !== undefined) flags[key] = flags[key] ? `${flags[key]},${v}` : v;
      else flags[key] = true;
    } else if (a.startsWith("-") && a.length > 1) {
      if (a === "-h") flags.help = true;
      else flags[a.slice(1)] = true;
    } else {
      flags._pos = `${flags._pos ? `${flags._pos},` : ""}${a}`;
    }
  }
  return flags as Record<string, string | boolean | undefined> & { _pos?: string };
}

const ALIAS: Record<string, string> = { i: "install", uni: "uninstall", up: "upgrade", ver: "version", n: "new" };
const wantsHelp = args.includes("-h") || args.includes("--help");

// bare invocation: the help index (about lives only in `vidagent about`)
if (!cmd) {
  console.log(helpIndex());
  process.exit(0);
}

try {
  migrateManagedDir();
  // global help routing: help|-h|--help anywhere before a known command
  if (cmd === "help" || cmd === "--help" || cmd === "-h") {
    const topic = args[0] && !args[0].startsWith("-") ? args[0] : null;
    const text = topic ? helpFor(topic) : helpIndex();
    if (!text) {
      console.log(uiError(`unknown help target '${topic}'`));
      console.log(helpIndex());
      process.exit(2);
    }
    console.log(text);
    process.exit(0);
  }

  // per-command -h/--help (alias-aware: i -h == install -h).
  // Launch wrappers pass --help through unless it's the only arg.
  const isLaunch = cmd === "claude" || cmd === "codex";
  if (wantsHelp && (!isLaunch || args.length === 1)) {
    const resolved = ALIAS[cmd] ?? cmd;
    const text = helpFor(resolved);
    if (text) {
      console.log(text);
      process.exit(0);
    }
  }

  const command = ALIAS[cmd] ?? cmd;

  switch (command) {
    case "version":
      console.log(`vidagent ${VERSION}`);
      break;
    case "about":
      await aboutCommand();
      break;
    case "doctor":
      await doctorCommand();
      break;
    case "install": {
      const f = parseFlags(args);
      if (f._pos && !f.id) f.id = f._pos; // positional ids still work: vidagent install kinocut
      await installCommand({
        yes: Boolean(f.yes),
        dryRun: Boolean(f["dry-run"]),
        force: Boolean(f.force),
        lane: typeof f.lane === "string" ? f.lane : undefined,
        selected: typeof f.id === "string" ? f.id.split(",") : [],
        agents: typeof f.agents === "string" ? f.agents.split(",") : undefined,
      });
      break;
    }
    case "uninstall":
      await uninstallCommand(args);
      break;
    case "wire":
      await wireCommand(args);
      break;
    case "claude":
      await launchCommand("claude", args);
      break;
    case "codex":
      await launchCommand("codex", args);
      break;
    case "voice":
      await voiceCommand(args);
      break;
    case "new": {
      const f = parseFlags(args);
      const pos = typeof f._pos === "string" ? f._pos.split(",")[0] : undefined;
      await newCommand({
        name: pos,
        style: typeof f.style === "string" ? f.style : undefined,
        aspect: typeof f.aspect === "string" ? f.aspect : undefined,
        fps: typeof f.fps === "string" ? Number(f.fps) : undefined,
        title: typeof f.title === "string" ? f.title : undefined,
        voice: typeof f.voice === "string" ? f.voice : undefined,
        addTo: typeof f["add-to"] === "string" ? f["add-to"] : undefined,
        force: Boolean(f.force),
      });
      break;
    }
    case "config":
      await configCommand(args);
      break;
    case "upgrade": {
      const f = parseFlags(args);
      await upgradeCommand(
        {
          apply: Boolean(f.apply),
          checkOnly: Boolean(f["check-only"]),
          yes: Boolean(f.yes),
          force: Boolean(f.force),
        },
        ROOT
      );
      break;
    }
    default: {
      console.log(uiError(`unknown command '${cmd}'`));
      console.log(helpIndex());
      process.exit(2);
    }
  }
} catch (e) {
  console.log(uiError((e as Error).message));
  process.exit(1);
}
