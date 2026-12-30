// apps/cli/src/commands/uninstall.ts - portable uninstall command.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildUninstallPlan } from "../engine/uninstall";

export async function uninstallCommand(args: string[]): Promise<void> {
  const yes = args.includes("--yes");
  const ids = args.find((a) => !a.startsWith("--"))?.split(",") ?? [];
  const m = loadManifest();
  const plan = buildUninstallPlan(m, ids);

  if (!plan.length) {
    console.log("[vidagent] [ok] nothing detected to remove");
    return;
  }

  console.log("=== vidagent uninstall plan ===");
  for (const item of plan) {
    console.log(`  ${item.present ? "-" : "o"} ${item.id} (${item.kind})${item.confirm ? " [asks]" : ""}`);
    for (const a of item.actions) console.log(`      ${a}`);
  }
  const dangerous = plan.filter((p) => p.confirm);
  if (dangerous.length && !yes) {
    console.log(`\n[vidagent] [warn] ${dangerous.map((d) => d.id).join(", ")} affect other apps - re-run with --yes after reviewing`);
    return;
  }
  if (!yes) {
    console.log("\n(dry-run - re-run with --yes to apply)");
    return;
  }

  console.log("\n=== removing ===");
  for (const item of plan) {
    console.log(`\n>>> ${item.id}`);
    for (const a of item.actions) {
      if (a.startsWith("(already absent")) {
        console.log(`      ${a}`);
        continue;
      }
      // actions are shell lines; run via sh -c (documented in plan output)
      const proc = Bun.spawn(["bash", "-c", a], { stdout: "pipe", stderr: "pipe" });
      const out = [await new Response(proc.stdout).text(), await new Response(proc.stderr).text()]
        .map((s) => s.trim()).filter(Boolean).join("\n");
      const code = await proc.exited;
      if (out) console.log(`      ${out.split("\n").slice(-3).join("\n      ")}`);
      if (code !== 0) console.log(`      [warn] exit ${code} (continuing)`);
    }
    console.log(`  [ok] ${item.id}`);
  }
  console.log("\nDONE. 'vidagent doctor' verifies what remains.");
}
