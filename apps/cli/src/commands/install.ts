// apps/cli/src/commands/install.ts - plan always prints, then TTY confirm / --yes.
// Optional --lane preset: installs exactly the deps that lane needs.
// Failure policy: failed steps ask continue/stop (TTY) or auto-continue with --yes.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, type Platform } from "../engine/plan";
import { probeComponent } from "../engine/health";
import { runAction, lastMeaningful } from "../engine/runner";
import { runDockerComponent, daemonAlive, diagnose } from "../engine/docker";
import { readConfig, writeUserConfigSafely, wireMcpServers, mcpSpecsFor } from "../engine/config";
import { backupUserFile } from "../engine/backup";
import { detectPM, isLockError, lockHint } from "../engine/pm";
import { pickLane, presetComponents } from "./lane";
import { laneById } from "../../../../packages/core/src/index";
import { section, row, footer, msg, askConfirm, isTTY, fmt } from "../ui";
import { existsSync, readFileSync } from "node:fs";
import { VERSION } from "../version";
import { AGENTS, parseAgentList, componentsForAgents, defaultComponentsForAgents, agentIdsFromComponents, ensureAgent, probeAgent } from "../engine/agents";
import { wireAgent } from "../engine/agent-setup";

export interface InstallFlags {
  yes?: boolean;
  dryRun?: boolean;
  force?: boolean;
  lane?: string;
  selected?: string[];
  agents?: string[];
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
  const agentSel = parseAgentList(flags.agents);
  if (agentSel.invalid.length) {
    msg.fail(`unknown agent '${agentSel.invalid.join(", ")}' - use opencode|claude|codex`);
    return;
  }
  if (agentSel.agents.length) {
    const extra = componentsForAgents(agentSel.agents);
    if (!selected?.length) selected = defaultComponentsForAgents(agentSel.agents);
    else selected = [...new Set([...selected, ...extra])];
  }
  const hasSelection = Boolean(selected && selected.length);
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
      if (step.kind === "docker" && action.type === "docker-run") {
        const comp = manifest.optional.find((c) => c.id === step.id);
        r = await runDockerComponent(comp, { autoYes: Boolean(flags.yes) });
        if (!r.ok && isLockError(r.output)) msg.warn(lockHint());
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

  // Ensure selected agent homes exist (R1) and gate OpenCode config writes on
  // OpenCode actually being selected + present (lane B must not touch it).
  const selectedIds = hasSelection ? selected! : plan.steps.map((s) => s.id);
  const selectedAgentIds = agentIdsFromComponents(selectedIds);
  for (const id of selectedAgentIds) {
    if (failedSet.has(AGENTS[id].componentId)) continue;
    const ensured = await ensureAgent(id, { yes: Boolean(flags.yes) });
    if (!ensured.ok) msg.warn(`${id}: ${ensured.error ?? "not available"}`);
  }

  // Skills + MCP for every selected agent CLI (cuthol owns its own entry;
  // vidagent owns agentcut/kinocut/yabbe; OpenCode MCP config stays below).
  const wantsOpencode = hasSelection ? selectedIds.includes("opencode") : true;
  const succeededIds = plan.steps.filter((s) => !failedSet.has(s.id)).map((s) => s.id);
  if (!succeededIds.includes("cuthol")) succeededIds.push("cuthol"); // core: always wired

  for (const id of selectedAgentIds) {
    if (failedSet.has(AGENTS[id].componentId)) continue;
    if (!probeAgent(id).present) continue;
    const res = wireAgent(id, { selected: new Set(succeededIds), platform });
    row(res.ok ? "ok" : "fail", `${id} agent`, `${res.skills ?? ""}${res.skills && res.mcp ? " · " : ""}${res.mcp ?? ""}`);
    if (res.backup) msg.info(`backup: ${res.backup}`);
    for (const err of res.errors) msg.warn(`${id}: ${err}`);
  }

  // MCP wiring for OpenCode: only when OpenCode is selected/present.
  // Rule: wire every MCP-capable component that SUCCEEDED (skip = already installed and
  // healthy - it still needs wiring). Failed components are excluded.
  if (!wantsOpencode) {
    msg.info("OpenCode not selected — skipping OpenCode config");
  } else if (!Bun.which("opencode")) {
    msg.warn("OpenCode not found on PATH — skipping OpenCode config");
  } else {
    const mcpSpecs = mcpSpecsFor(new Set(succeededIds), platform);
    if (mcpSpecs.length) {
      const cfgPath = (await import("../engine/config")).OPENCODE_CONFIG_PATH();
      const cfg = readConfig();
      wireMcpServers(cfg, mcpSpecs);
      const candidate = structuredClone(cfg);
      candidate.$schema = candidate.$schema ?? "https://opencode.ai/config.json";
      const preview = JSON.stringify(candidate, null, 2) + "\n";
      const existing = existsSync(cfgPath) ? readFileSync(cfgPath, "utf8") : "";
      if (existing === preview) {
        row("skip", "mcp", `already wired: ${mcpSpecs.map((s) => s.id).join(", ")}`);
      } else {
        const bak = backupUserFile(cfgPath);
        if (bak.saved) row("ok", "backup", bak.path ?? "");
        else if (bak.reason) msg.info(`backup skipped: ${bak.reason}`);
        writeUserConfigSafely(cfg);
        row("ok", "mcp", `${mcpSpecs.map((s) => s.id).join(", ")} wired into OpenCode config`);
        msg.info("start/restart OpenCode - the MCP tools appear in its roster");
      }
    }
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
