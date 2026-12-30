// vidagent portable core CLI (stage 2 - phase 007)
// Parity target: the win32 PowerShell engine (platforms/win32). The manifest at
// packages/manifest/components.json is the single source of truth for both editions.
// UI: ocproxy-style (banner, [ok]/[warn]/[error], two-level help) - apps/cli/src/ui.ts
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadManifest, manifestSummary } from "../../../packages/manifest/src/index";
import { installCommand } from "./commands/install";
import { upgradeCommand } from "./commands/upgrade";
import { helpIndex, helpFor, VERSION } from "./help";
import { banner, error as uiError, fmt } from "./ui";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const [, , cmd = "help", ...args] = process.argv;

function parseFlags(argv: string[], valueFlags: Set<string> = new Set()) {
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      if (valueFlags.has(key)) {
        const v = argv[++i];
        if (v === undefined) throw new Error(`--${key} needs a value`);
        const existing = flags[key];
        flags[key] = existing ? `${existing},${v}` : v;
      } else flags[key] = true;
    } else if (a.startsWith("-") && a.length > 1 && a !== "--") {
      flags[a.slice(1)] = true;
    } else {
      flags._pos = `${flags._pos ? `${flags._pos},` : ""}${a}`;
    }
  }
  return flags as Record<string, string | boolean | undefined> & { _pos?: string };
}

const t0 = performance.now();
try {
  switch (cmd) {
    case "version": {
      console.log(`vidagent ${VERSION}`);
      break;
    }
    case "doctor": {
      console.log(banner("vidagent doctor"));
      console.log(fmt.dim(`version ${VERSION} · manifest packages/manifest/components.json\n`));
      try {
        const m = loadManifest();
        console.log(fmt.green("manifest contract: OK"));
        for (const line of manifestSummary(m)) console.log(line);
      } catch (e) {
        console.log(uiError(`manifest: ${(e as Error).message}`));
        process.exitCode = 1;
      }
      console.log("\n" + fmt.dim(`vidagent · doctor · ok · ${Math.round(performance.now() - t0)}ms`));
      break;
    }
    case "install": {
      const f = parseFlags(args, new Set(["id"]));
      await installCommand({
        yes: Boolean(f.yes),
        dryRun: Boolean(f["dry-run"]),
        force: Boolean(f.force),
        selected: typeof f.id === "string" ? f.id.split(",") : [],
      });
      break;
    }
    case "upgrade": {
      const f = parseFlags(args);
      await upgradeCommand(
        { apply: Boolean(f.apply), checkOnly: Boolean(f["check-only"]), yes: Boolean(f.yes), force: Boolean(f.force) },
        ROOT
      );
      break;
    }
    case "help": {
      const topic = args[0];
      const text = topic ? helpFor(topic) : helpIndex();
      if (!text) {
        console.log(uiError(`unknown help target '${topic}'`));
        console.log(helpIndex());
        process.exitCode = 2;
      } else {
        console.log(text);
      }
      break;
    }
    default: {
      console.log(uiError(`unknown command '${cmd}'`));
      console.log(helpIndex());
      process.exitCode = 2;
    }
  }
} catch (e) {
  console.log(uiError((e as Error).message));
  process.exitCode = 1;
}
