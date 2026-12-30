// apps/cli/src/commands/config.ts - managed config + cross-shell env commands.
// Canonical store: ~/.config/vidagent/config.json (managedEnv section).
// Activation: env.sh (sh/bash/zsh) + env.fish (fish) generated; win32 setx optional.
import {
  readManaged, writeManaged, setManagedEnv, unsetManagedEnv,
  activateShellEnv, ensureFishSource, envShPath, envFishPath, MANAGED_DIR,
} from "../engine/config";
import { section, row, msg, footer, fmt, isTTY } from "../ui";
import { VERSION } from "../version";

export async function configCommand(args: string[]): Promise<void> {
  const sub = args[0] ?? "show";
  switch (sub) {
    case "show": return showManaged();
    case "env": return envSub(args.slice(1));
    default: {
      msg.fail(`unknown config subcommand '${sub}' - use: show | env`);
    }
  }
}

function showManaged(): void {
  const cfg = readManaged();
  console.log(`vidagent config — ${VERSION}\n`);
  console.log(`  store     ${MANAGED_DIR()}/config.json`);
  console.log(`  lane      ${cfg.lane ?? "(not set)"}`);
  const drivers = Object.entries(cfg.drivers ?? {});
  for (const [d, info] of drivers) {
    const detail = info as { tokenName?: string };
    console.log(`  driver    ${d}  ${fmt.dim(detail.tokenName ?? "")}`);
  }
  const envKeys = Object.keys(cfg.managedEnv ?? {});
  console.log(`  env       ${envKeys.length ? envKeys.join(", ") : "(empty)"}  ${fmt.dim("env.sh · env.fish generated")}`);
}

async function envSub(args: string[]): Promise<void> {
  const sub = args[0] ?? "list";
  switch (sub) {
    case "list": {
      const env = readManaged().managedEnv ?? {};
      const keys = Object.keys(env);
      if (!keys.length) {
        msg.info("no managed env vars - 'vidagent wire' or 'vidagent config env set' adds them");
        return;
      }
      section("managed env");
      for (const k of keys) row("ok", k, mask(env[k]));
      footer([`${keys.length} var(s)`, "sh · fish generated", "win32: setx"]);
      break;
    }
    case "set": {
      const pairs = args.slice(1);
      if (!pairs.length) return msg.fail("usage: vidagent config env set KEY=VALUE ...");
      const env: Record<string, string> = {};
      for (const pair of pairs) {
        const eq = pair.indexOf("=");
        if (eq === -1) return msg.fail(`expected KEY=VALUE, got '${pair}'`);
        env[pair.slice(0, eq)] = pair.slice(eq + 1);
      }
      setManagedEnv(env);
      applyAndReport();
      break;
    }
    case "unset": {
      const keys = args.slice(1);
      if (!keys.length) return msg.fail("usage: vidagent config env unset KEY ...");
      unsetManagedEnv(keys);
      applyAndReport();
      break;
    }
    case "apply": {
      applyAndReport();
      break;
    }
    default:
      msg.fail(`unknown env subcommand '${sub}' - use: list | set | unset | apply`);
  }
}

function mask(v: string): string {
  return v.length > 12 ? `${v.slice(0, 8)}…${v.slice(-4)}` : v;
}

function applyAndReport(): void {
  const env = readManaged().managedEnv ?? {};
  if (!Object.keys(env).length) {
    msg.info("no managed env vars to activate");
    return;
  }
  const r = activateShellEnv(env, { win32Setx: true });
  const fish = ensureFishSource();
  if (r.rcUpdated) row("ok", "shell", `sourced from ${r.rcUpdated}`);
  if (fish) row("ok", "fish", `sourced from ${fish}`);
  if (r.setxCount) row("ok", "win32", `${r.setxCount} var(s) set via setx (persistent)`);
  row("ok", "files", `${r.sh} · ${r.fish}`);
  msg.info("restart terminals (or source the env files) to activate");
}
