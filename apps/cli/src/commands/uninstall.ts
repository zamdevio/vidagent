// apps/cli/src/commands/uninstall.ts - clean, choice-driven uninstall.
// Default: apps only (user data kept). TTY shows a multiselect picker with
// app and data as separate choices. --delete-all includes data without asking.
// --data <path> adds extra user paths to consider.
import { existsSync, rmSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildUninstallPlan, type UninstallItem } from "../engine/uninstall";
import { section, row, msg, footer, fmt, askConfirm, askMulti, isTTY } from "../ui";
import { homedir } from "node:os";

export interface UninstallFlags {
  yes?: boolean;
  deleteAll?: boolean;
  dataPaths?: string[];
  selected?: string[];
}

function expand(p: string): string {
  return p.startsWith("~") ? join(homedir(), p.slice(1).replace(/^[\\/]/, "")) : p;
}

function sh(line: string): { ok: boolean; out: string } {
  const trimmed = line.trim();
  const optional = /\|\|\s*true\s*$/.test(trimmed);
  const core = trimmed.replace(/\s*2>\/dev\/null\s*(\|\|\s*true)?\s*$/, "").trim();

  // rm actions are executed with node fs (no shell, safe with spaces on win32)
  if (core.startsWith("rm -rf ")) {
    try {
      rmSync(expand(core.slice(7).trim()), { recursive: true, force: true });
      return { ok: true, out: "" };
    } catch (e) {
      return { ok: false, out: String(e) };
    }
  }
  if (core.startsWith("rm -f ")) {
    const errs: string[] = [];
    for (const raw of core.slice(5).trim().split(/\s+/)) {
      try { rmSync(expand(raw), { force: true }); } catch (e) { errs.push(String(e)); }
    }
    return { ok: errs.length === 0, out: errs.join("\n") };
  }

  if (core.startsWith("rmdir ")) {
    try {
      rmdirSync(expand(core.slice(6).trim()));
    } catch {
      /* not empty or already gone - keep user files */
    }
    return { ok: true, out: "" };
  }

  const known = /^(ocproxy|npm|uv|docker)\s/.test(core);
  if (known) {
    try {
      const ps = Bun.spawnSync(core.split(/\s+/), { stdout: "pipe", stderr: "pipe" });
      const out = `${String(ps.stdout)}${String(ps.stderr)}`.trim();
      const ok = (ps.exitCode ?? 1) === 0;
      return { ok: ok || optional, out };
    } catch (e) {
      return { ok: optional, out: String(e) };
    }
  }

  if (process.platform === "win32") return { ok: optional, out: `unsupported action on win32: ${line}` };
  const ps = Bun.spawnSync(["bash", "-c", line], { stdout: "pipe", stderr: "pipe" });
  const text = `${String(ps.stdout)}${String(ps.stderr)}`.trim();
  return { ok: (ps.exitCode ?? 1) === 0, out: text };
}

function sym2(s: string) { return s === "app" ? "app" : "data"; }

export async function uninstallCommand(args: string[]): Promise<void> {
  const t0 = performance.now();
  const yes = args.includes("--yes");
  const deleteAll = args.includes("--delete-all");
  const dataFlagIdx = args.indexOf("--data");
  const extraData: string[] = [];
  if (dataFlagIdx !== -1 && args[dataFlagIdx + 1]) extraData.push(args[dataFlagIdx + 1]);
  const ids = args.find((a) => !a.startsWith("--") && a !== (dataFlagIdx !== -1 ? args[dataFlagIdx + 1] : ""))?.split(",") ?? [];

  const m = loadManifest();
  const plan = buildUninstallPlan(m, ids);
  if (!plan.length) {
    msg.ok("nothing detected to remove");
    return;
  }

  // ── plan preview (app / data separated) ──
  section(`uninstall plan — ${deleteAll ? "apps + data" : "apps only (data kept)"}`);
  for (const item of plan) {
    if (item.kind === "unknown") {
      row("skip", item.id, "not found on this machine");
      continue;
    }
    const hasApp = !item.app.actions[0]?.startsWith("(nothing");
    row(hasApp ? "warn" : "skip", item.id, hasApp ? "app" : "nothing");
    for (const a of item.app.actions) console.log(`       ${fmt.dim(a.slice(0, 72))}`);
    if (item.data.paths.length) {
      console.log(`       ${fmt.dim(sym.skip)} ${fmt.dim(`data kept: ${item.data.paths.join(" · ")}`)}`);
    }
  }
  if (extraData.length) {
    for (const p of extraData) {
      const e = expand(p);
      console.log(`  ${fmt.yellow(sym.warn)} extra data ${e}${existsSync(e) ? "" : fmt.dim(" (absent)")}`);
    }
  }

  // ── what to remove: --delete-all selects everything; TTY picker otherwise ──
  interface Choice { id: string; part: "app" | "data"; actions: string[] }
  let choices: Choice[] = [];

  if (deleteAll) {
    for (const item of plan) {
      choices.push({ id: item.id, part: "app", actions: item.app.actions });
      if (item.data.actions.length) choices.push({ id: item.id, part: "data", actions: item.data.actions });
    }
    for (const p of extraData) {
      const e = expand(p);
      if (existsSync(e)) choices.push({ id: "extra", part: "data", actions: [`rm -rf ${e}`] });
    }
  } else if (isTTY()) {
    const options = [];
    for (const item of plan) {
      if (!item.app.actions[0]?.startsWith("(nothing"))
        options.push({ value: `app:${item.id}`, label: `${item.id} (app)`, hint: item.app.actions.join(" · ").slice(0, 60), selected: true });
      if (item.data.paths.length)
        options.push({ value: `data:${item.id}`, label: `${item.id} (data)`, hint: item.data.paths.join(" · "), selected: false });
    }
    for (const p of extraData) {
      const e = expand(p);
      if (existsSync(e))
        options.push({ value: "data:extra", label: "extra data paths", hint: e, selected: false });
    }
    if (options.length) {
      const picked = await askMulti("Select what to remove (data is kept unless you tick it)", options);
      choices = picked.map((v) => {
        const [part, id] = v.split(":");
        const item = plan.find((i) => i.id === id);
        if (id === "extra") return { id, part: "data" as const, actions: [`rm -rf ${expand(extraData[0])}`] };
        const src = part === "app" ? item?.app : item?.data;
        return { id, part: part as "app" | "data", actions: src?.actions ?? [] };
      });
    }
  } else {
    // non-TTY without --delete-all: apps only
    for (const item of plan) {
      if (!item.app.actions[0]?.startsWith("(nothing"))
        choices.push({ id: item.id, part: "app", actions: item.app.actions });
    }
    console.log(`\n${fmt.dim("non-interactive: apps only. use --delete-all for data too, or run in a TTY to choose.")}`);
  }

  if (!choices.length) {
    msg.info("nothing selected - your data and apps are untouched");
    return;
  }

  // ── confirm ──
  const appCount = choices.filter((c) => c.part === "app").length;
  const dataCount = choices.filter((c) => c.part === "data").length;
  const summary = `${appCount} app${appCount === 1 ? "" : "s"}${dataCount ? ` + ${dataCount} data folder${dataCount === 1 ? "" : "s"}` : ""}`;
  if (!yes) {
    if (isTTY()) {
      const go = await askConfirm(`Remove ${summary}?`);
      if (!go) {
        msg.info("cancelled - nothing was removed");
        return;
      }
    } else {
      console.log(`\n(dry-run - would remove ${summary}. re-run with --yes)`);
      return;
    }
  }

  // ── execute ──
  section("removing");
  let failed = 0;
  for (const c of choices) {
    if (!c.actions.length || c.actions[0].startsWith("(nothing")) continue;
    row("run", `${c.id}`, c.part);
    for (const a of c.actions) {
      const r = sh(a);
      if (r.out) console.log(`      ${fmt.dim(r.out.split("\n").slice(-2).join(" | "))}`);
      if (!r.ok) {
        failed++;
        msg.warn(`step failed (continuing): ${a.slice(0, 50)}`);
      }
    }
    row("ok", `${c.id}`, c.part);
  }
  footer(
    [failed ? fmt.red(`${failed} failed steps`) : fmt.green("clean"), "data kept" + (dataCount ? `: ${dataCount} folder(s) removed` : ": yes")],
    performance.now() - t0
  );
}
