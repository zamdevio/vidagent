// apps/cli/src/commands/install.ts - portable install command.
// Behavior: non-TTY or default -> print plan (safe). --yes applies. --json -> envelope.
// In TTY without --yes: interactive y/N confirm before applying.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, planToText, type Platform } from "../engine/plan";
import { runAction } from "../engine/runner";

export interface InstallFlags {
  yes?: boolean;
  dryRun?: boolean;
  force?: boolean;
  json?: boolean;
  selected?: string[];
}

const isTTY = () => Boolean(process.stdout.isTTY);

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

  // --json: machine envelope (dashboard/scripts consume this; no prose)
  if (flags.json) {
    console.log(JSON.stringify({
      ok: true,
      kind: "install.plan",
      data: plan,
      meta: { platform, version: (await import("../version")).VERSION },
    }, null, 2));
    return;
  }

  console.log("=== vidagent install plan ===");
  console.log(planToText(plan));
  if (plan.skipped.length) {
    console.log(`\n${plan.skipped.length} component(s) skipped (see above).`);
  }

  let apply = Boolean(flags.yes) && !flags.dryRun;
  if (!apply && !flags.dryRun) {
    if (isTTY()) {
      apply = await confirm("\nApply this plan?");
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
    if (step.actions.length === 0) {
      console.log(`  [ok] ${step.id} (nothing to install - runtime-fetched on use)`);
      continue;
    }
    console.log(`\n>>> ${step.id}`);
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
