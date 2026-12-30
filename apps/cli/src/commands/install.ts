// apps/cli/src/commands/install.ts - plan always prints, then TTY confirm / --yes.
// Failure policy: each failed step asks continue/stop in a TTY; --yes auto-continues.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, type Platform } from "../engine/plan";
import { probeComponent } from "../engine/health";
import { runAction, handleFailure } from "../engine/runner";
import { section, row, footer, msg, askConfirm, isTTY, fmt } from "../ui";
import { VERSION } from "../version";

export interface InstallFlags {
  yes?: boolean;
  dryRun?: boolean;
  force?: boolean;
  selected?: string[];
}

export async function installCommand(flags: InstallFlags): Promise<void> {
  const t0 = performance.now();
  const platform: Platform =
    process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux";
  const manifest = loadManifest();
  const plan = buildInstallPlan(manifest, { platform, selected: flags.selected, force: flags.force });

  // ── plan (always printed, health-annotated) ──
  section(`plan — ${platform}`);
  const byId = new Map([...manifest.core, ...manifest.optional].map((c) => [c.id, c]));
  for (const step of plan.steps) {
    if (step.actions.length === 0) {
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

  const counts = plan.steps.reduce(
    (acc, s) => ({ install: 0, recover: 0, skip: 0, none: 0, ...acc, [s.status ?? "install"]: acc[s.status ?? "install"] + 1 }),
    { install: 0, recover: 0, skip: 0, none: 0 }
  );
  footer([
    `${counts.install} install`,
    `${counts.recover} recover`,
    counts.skip ? `${counts.skip} skip` : "",
    counts.none ? `${counts.none} n/a` : "",
  ].filter(Boolean));

  // ── apply gate ──
  let apply = Boolean(flags.yes) && !flags.dryRun;
  if (!apply && !flags.dryRun && isTTY()) {
    apply = await askConfirm(`Apply the plan (${counts.install + counts.recover} steps)?`);
    if (!apply) msg.info("cancelled");
  }
  if (!apply) {
    msg.info("dry-run — re-run with --yes to apply");
    return;
  }

  // ── apply with survive-and-ask failure policy ──
  section("applying");
  const failed: string[] = [];
  const autoYes = Boolean(flags.yes);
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
      const r = await runAction(action, { autoYes });
      lastOut = r.output;
      if (!r.ok) stepOk = false;
    }
    if (stepOk) {
      row("ok", step.id);
    } else {
      failed.push(step.id);
      row("fail", step.id);
      const verdict = await handleFailure(step.id, lastOut, { autoYes });
      if (verdict === "stop") {
        console.log(`\n  ${fmt.red("stopped")} at ${step.id} — ${failed.length} failed so far`);
        console.log(`  ${fmt.dim("fix the issue, then re-run 'vidagent install' — healthy steps are skipped automatically")}`);
        process.exit(1);
      }
      msg.warn(`${step.id} skipped — continuing`);
    }
  }

  // ── summary + MCP wiring note ──
  const okCount = plan.steps.length - failed.length;
  section("summary");
  if (failed.length) {
    msg.warn(`failed: ${failed.join(", ")} — re-run 'vidagent install' to retry (healthy steps skip)`);
  } else {
    msg.ok(`all ${okCount} steps completed`);
  }
  const selected = new Set(flags.selected?.length ? flags.selected : plan.steps.map((s) => s.id));
  if (selected.has("cuthol") || selected.size === 0) {
    msg.info("next: MCP servers are wired into OpenCode automatically by the lane setup (stage 2 slice 2)");
  }
  footer([failed.length ? fmt.yellow("partial") : fmt.green("complete")], performance.now() - t0);
}
