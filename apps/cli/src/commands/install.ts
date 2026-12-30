// apps/cli/src/commands/install.ts - plan always prints, then TTY confirm / --yes.
// Optional --lane preset: installs exactly the deps that lane needs.
// Failure policy: failed steps ask continue/stop (TTY) or auto-continue with --yes.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, type Platform } from "../engine/plan";
import { probeComponent } from "../engine/health";
import { runAction, lastMeaningful } from "../engine/runner";
import { dockerPullAndRun, handleDockerFailure, daemonAlive } from "../engine/docker";
import { readConfig, writeUserConfigSafely, wireMcpServers, mcpSpecsFor } from "../engine/config";
import { backupUserFile } from "../engine/backup";
import { detectPM, isLockError, lockHint } from "../engine/pm";
import { diagnose } from "../engine/docker";
import { pickLane, presetComponents } from "./lane";
import { laneById } from "@vidagent/core";
import { section, row, footer, msg, askConfirm, isTTY, fmt } from "../ui";
import { VERSION } from "../version";

export interface InstallFlags {
  yes?: boolean;
  dryRun?: boolean;
  force?: boolean;
  lane?: string;
  selected?: string[];
}

export async function installCommand(flags: InstallFlags): Promise<void> {
  if (process.env.VID_DEBUG) console.log("[debug] flags:", JSON.stringify(flags));
  const t0 = performance.now();
  const platform: Platform =
    process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux";
  const distro = detectDistro();
  const manifest = loadManifest();

  // lane preset narrows the selection (unless explicit ids given)
  let selected = flags.selected;
  let chosenLane: string | null = flags.lane ?? null;
  if (!selected?.length && flags.lane) {
    const preset = laneById(flags.lane);
    if (!preset) {
      msg.fail(`unknown lane '${flags.lane}' - use a|b-claude|b-codex|b-both`);
      return;
    }
    selected = presetComponents(preset);
    chosenLane = flags.lane;
  }
  if (!selected?.length && isTTY()) {
    const preset = await pickLane();
    if (preset) {
      selected = presetComponents(preset);
      chosenLane = preset.id;
    }
  }

  const plan = buildInstallPlan(manifest, { platform, selected, force: flags.force });

  // pm chain (npm -> pnpm -> yarn) resolved once; runner uses it
  const pm = detectPM();
  if (pm?.name !== "npm") row("warn", "package manager", pm ? `${pm.name} (npm unavailable)` : "none found");

  // ── plan (always printed) ──
  section(`plan — ${platformLabel(platform, distro)}`);
  const byId = new Map([...manifest.core, ...manifest.optional].map((c) => [c.id, c]));
  for (const step of plan.steps) {
    if (step.actions.length === 0 && step.kind === "uvx") {
      step.status = "none";
      step.healthDetail = "runtime-fetched on use";
    } else {
      const comp = byId.get(step.id);
      const h = probeComponent(step.id, comp?.kind ?? step.kind, (comp as { container?: string })?.container);
      step.healthDetail = h.detail;
      step.status = flags.force ? "recover" : !h.present ? "install" : h.healthy ? "skip" : "recover";
    }
    const state = step.status === "skip" ? "skip" : step.status === "recover" ? "warn" : step.status === "none" ? "skip" : "run";
    row(state, step.id, step.healthDetail);
  }
  for (const s of plan.skipped) row("skip", s.id, s.reason);

  // opt-in extras not in this lane's preset: visible, with the command to add them.
  // Suppressed when the user asked for specific ids (they know what they want).
  const presetIds = new Set(plan.steps.map((s) => s.id));
  const extras = flags.selected?.length ? [] : manifest.optional.filter(
    (c) => !presetIds.has(c.id) && c.id !== "desktop" &&
           !["opencode", "ocproxy"].includes(c.id) &&
           !(c.id === "claudedriver" && !chosenLane?.startsWith("b")) &&
           !(c.id === "codexdriver" && !chosenLane?.startsWith("b"))
  );
  for (const e of extras) {
    const how = e.id === "yabbe"
        ? "--id yabbe (NOTE: the ghcr image is private/unpublished - login alone won't grant access; see the YABBE repo)"
        : `--id ${e.id}`;
    row("skip", e.id, `opt-in extra — add with ${how}`);
  }

  const counts = plan.steps.reduce(
    (acc, s) => ({ install: 0, recover: 0, skip: 0, none: 0, ...acc, [s.status ?? "install"]: acc[s.status ?? "install"] + 1 }),
    { install: 0, recover: 0, skip: 0, none: 0 }
  );
  footer([
    `${counts.install} install`,
    `${counts.recover} recover`,
    counts.skip ? `${counts.skip} skip` : "",
    counts.none ? `${counts.none} n/a` : "",
  ]);

  let apply = Boolean(flags.yes) && !flags.dryRun;
  if (!apply && !flags.dryRun && isTTY()) {
    apply = await askConfirm(`Apply the plan (${counts.install + counts.recover} steps)?`);
    if (!apply) msg.info("cancelled");
  }
  if (!apply) {
    msg.info("dry-run — re-run with --yes to apply");
    return;
  }

  // ── apply: survive failures, ask to continue (TTY) / auto (--yes) ──
  section("applying");
  const autoYes = Boolean(flags.yes);
  const failed: Array<{ id: string; output: string }> = [];
  const failedSet = new Set<string>();
  for (const step of plan.steps) {
    if (step.status === "skip") {
      row("skip", step.id, step.healthDetail);
      continue;
    }
    if (step.actions.length === 0) {
      row("ok", step.id, "runtime-fetched on use");
      continue;
    }
    row("run", step.id, step.status ?? "install");
    let stepOk = true;
    let lastOut = "";
    for (const action of step.actions) {
      let r;
      if (step.kind === "docker" && action.type === "docker-run" && !daemonAlive()) {
        row("warn", step.id, "docker daemon not running");
        stepOk = false;
        lastOut = "Cannot connect to the Docker daemon";
        break;
      }
      if (step.kind === "docker" && action.type === "docker-run") {
        const comp = manifest.optional.find((c) => c.id === step.id) as
          { image?: string; port?: string; sourceRepo?: string; localTag?: string } | undefined;
        const image = comp?.image ?? action.pkg!;
        const runArgs: string[] = [];
        if (comp?.port) runArgs.push("-p", comp.port);
        runArgs.push("-v", "yabbe-data:/data");
        const dr = await dockerPullAndRun(image, runArgs);
        r = { ok: dr.ok, output: dr.output };
        // registry image unavailable/private -> offer a local build from source
        if (!r.ok && dr.diagnosis && !dr.diagnosis.daemon && comp?.sourceRepo && comp?.localTag) {
          const tag = comp.localTag;
          msg.warn("registry image unavailable - offer: build locally from source");
          const go = flags.yes || (isTTY() ? await (await import("../ui")).askConfirm(`Build ${tag} from ${comp.sourceRepo}? (can take minutes)`) : false);
          if (go) {
            const { buildFromSource } = await import("../engine/docker");
            const b = await buildFromSource(comp.sourceRepo, tag);
            if (b.ok) {
              const run2 = await (await import("../engine/docker")).dockerRun(tag, runArgs);
              r = { ok: run2.ok, output: run2.output };
            } else {
              lastOut = b.output;
            }
          }
        }
        if (!r.ok) diagnose(r.output);
      } else {
        r = await runAction(action, { pm });
        if (!r.ok && isLockError(r.output)) msg.warn(lockHint());
      }
      lastOut = r.output;
      if (!r.ok) stepOk = false;
    }
    if (stepOk) {
      row("ok", step.id, lastMeaningful(lastOut) || undefined);
    } else {
      failed.push({ id: step.id, output: lastOut });
      failedSet.add(step.id);
      row("fail", step.id);
      if (flags.yes) msg.warn(`${step.id} failed — auto-continuing (--yes)`);
    }
  }

  // after-loop: ask once about failed steps when not --yes
  if (failed.length && !flags.yes) {
    const go = await askConfirm(
      `${failed.map((f) => f.id).join(", ")} failed — continue to post-install steps?`
    );
    if (!go) {
      section("summary");
      msg.fail(`failed: ${failed.map((f) => f.id).join(", ")}`);
      msg.info("fix and re-run 'vidagent install' — healthy steps skip automatically");
      process.exit(1);
    }
  }

  section("summary");
  if (failed.length) msg.warn(`failed: ${failed.map((f) => f.id).join(", ")} — re-run to retry (healthy steps skip)`);
  else msg.ok(`all ${plan.steps.length} steps completed`);

  // MCP wiring: write the editing servers into the OpenCode config (lane A and B share it).
  // Rule: wire every MCP-capable component that SUCCEEDED (skip = already installed and
  // healthy - it still needs wiring). Failed components are excluded.
  const succeededIds = plan.steps.filter((s) => !failedSet.has(s.id)).map((s) => s.id);
  if (!succeededIds.includes("cuthol")) succeededIds.push("cuthol"); // core: always wired
  const mcpSpecs = mcpSpecsFor(new Set(succeededIds), platform);
  if (mcpSpecs.length) {
    const cfgPath = (await import("../engine/config")).OPENCODE_CONFIG_PATH();
    const bak = backupUserFile(cfgPath);
    if (bak.saved) row("ok", "backup", bak.path ?? "");
    else msg.info(`backup skipped: ${bak.reason}`);
    const cfg = readConfig();
    wireMcpServers(cfg, mcpSpecs);
    const w = writeUserConfigSafely(cfg);
    row("ok", "mcp", `${mcpSpecs.map((s) => s.id).join(", ")} wired into OpenCode config`);
    msg.info("start/restart OpenCode - the MCP tools appear in its roster");
  }

  // next-steps guidance per lane (so the user can continue right after install)
  section("next steps");
  const lane = flags.lane ?? (isTTY() ? "(chosen)" : null);
  const wireable = plan.steps.filter((s) => s.id === "claudedriver" || s.id === "codexdriver").map((s) => s.id);
  const steps: string[] = [];
  if (plan.steps.some((s) => s.id === "opencode")) {
    steps.push("run 'opencode' in a project folder — the MCP tools are in its roster");
    steps.push("talk: 'trim the first 10 seconds of <file> and add a title'");
  }
  if (wireable.length) {
    for (const w of wireable) {
      if (w === "claudedriver") steps.push("vidagent wire claude — connect Claude Code through the hub");
      if (w === "codexdriver") steps.push("vidagent wire codex — connect Codex through the hub");
    }
  }
  if (plan.steps.some((s) => s.id === "yabbe")) {
    steps.push("yabbe: the ghcr image is private/unpublished - ghcr login alone won't grant access. options: ask the YABBE author for package access, or build locally from github.com/natyavidhan/yabbe");
  }
  steps.push("vidagent doctor — verify everything");
  for (const st of steps) msg.info(st);

  footer([failed.length ? fmt.yellow("partial") : fmt.green("complete")], performance.now() - t0);
}

function detectDistro(): string | null {
  try {
    const r = Bun.spawnSync(["sh", "-c", "grep PRETTY_NAME /etc/os-release 2>/dev/null | cut -d'=' -f2 | tr -d '\"'"], { stdout: "pipe" });
    const pretty = String(r.stdout).trim();
    if (pretty) return pretty;
  } catch {}
  return null;
}

function platformLabel(platform: Platform, distro: string | null): string {
  const isWSL = (() => {
    try {
      const r = Bun.spawnSync(["sh", "-c", "grep -qi microsoft /proc/version 2>/dev/null && echo wsl"], { stdout: "pipe" });
      return String(r.stdout).trim() === "wsl";
    } catch {
      return false;
    }
  })();
  if (platform === "linux") return isWSL ? `WSL (${distro ?? "linux"})` : distro ?? "linux";
  return platform;
}
