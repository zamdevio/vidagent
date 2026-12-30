// apps/cli/src/commands/install.ts - portable install command.
// Always prints the plan (health-annotated). Then: --yes applies; a TTY asks y/N;
// non-TTY without --yes stops after printing (safe, scriptable).
// Smart: healthy installs are SKIPPED; present-but-broken builds are RECOVERED;
// --force reworks everything regardless.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, planToText, type Platform } from "../engine/plan";
import { probeComponent } from "../engine/health";
import { runAction } from "../engine/runner";

export interface InstallFlags {
  yes?: boolean;
  dryRun?: boolean;
  force?: boolean;
  selected?: string[];
}

const isTTY = () => Boolean(process.stdin.isTTY);

async function confirm(prompt: string): Promise<boolean> {
  if (!isTTY()) return false;
  process.stdout.write(`${prompt} [y/N] `);
  const it = Bun.stdin.stream()[Symbol.asyncIterator]();
  const first = await it.next();
  const answer = (first.value ? new TextDecoder().decode(first.value) : "").trim().toLowerCase();
  return answer === "y" || answer === "yes";
}

export async function installCommand(flags: InstallFlags): Promise<void> {
  const platform: Platform =
    process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux";
  const manifest = loadManifest();
  const plan = buildInstallPlan(manifest, {
    platform,
    selected: flags.selected,
    force: flags.force,
  });

  // health-probe annotate: skip healthy, recover broken, install absent
  const m = manifest;
  const byId = new Map([...m.core, ...m.optional].map((c) => [c.id, c]));
  for (const step of plan.steps) {
    if (step.actions.length === 0) {
      step.status = "none";
      step.healthDetail = "runtime-fetched on use";
      continue;
    }
    const comp = byId.get(step.id);
    const h = probeComponent(step.id, comp?.kind ?? step.kind, (comp as { container?: string })?.container);
    step.healthDetail = h.detail;
    if (flags.force) step.status = "recover";
    else if (!h.present) step.status = "install";
    else if (h.healthy) step.status = "skip";
    else step.status = "recover";
  }

  console.log("=== vidagent install plan ===");
  console.log(planToText(plan));
  for (const s of plan.skipped) console.log(`  - ${s.id}: ${s.reason}`);

  const counts = plan.steps.reduce(
    (acc, s) => ({ install: 0, recover: 0, skip: 0, none: 0, ...acc, [s.status ?? "install"]: acc[s.status ?? "install"] + 1 }),
    { install: 0, recover: 0, skip: 0, none: 0 }
  );
  console.log(
    `\n${counts.install} to install, ${counts.recover} to recover, ${counts.skip} healthy (skipped), ${counts.none} nothing-needed`
  );

  let apply = Boolean(flags.yes) && !flags.dryRun;
  if (!apply && !flags.dryRun) {
    if (isTTY()) {
      apply = await confirm("Apply the plan?");
      if (!apply) console.log("[vidagent] [info] cancelled (plan printed)");
    }
    if (!apply) {
      console.log("\n(dry-run - re-run with --yes to apply)");
      return;
    }
  }
  if (!apply) {
    console.log("\n(dry-run - re-run with --yes to apply)");
    return;
  }

  console.log("\n=== applying ===");
  let failed = 0;
  for (const step of plan.steps) {
    if (step.status === "skip") {
      console.log(`  [skip] ${step.id} (${step.healthDetail})`);
      continue;
    }
    if (step.actions.length === 0) {
      console.log(`  [ok] ${step.id} (runtime-fetched on use)`);
      continue;
    }
    console.log(`\n>>> ${step.id} (${step.status})`);
    for (const action of step.actions) {
      const r = await runAction(action);
      if (r.output) console.log(`      ${r.output.split("\n").slice(-4).join("\n      ")}`);
      if (!r.ok) {
        failed++;
        console.error(`  [FAIL] ${step.id} - continuing with remaining steps`);
      }
    }
    console.log(`  [ok] ${step.id}`);
  }
  if (failed) {
    console.error(`\n${failed} step(s) failed. Re-run 'vidagent install --yes' to retry.`);
    process.exit(1);
  }
  console.log("\nALL GOOD. Run 'vidagent doctor' to verify.");
}
