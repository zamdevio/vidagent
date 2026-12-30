// apps/cli/src/commands/doctor.ts - health check with the lane rule (decision 0006):
// at least one brain lane (opencode OR ocproxy) must be present.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { readConfig, OPENCODE_CONFIG_PATH } from "../engine/config";
import { readCodexBaseUrls } from "../engine/drivers";
import { fmt } from "../ui";
import { VERSION } from "../version";

interface Row { check: string; result: "ok" | "warn" | "fail" | "skip"; detail: string }

function which(cmd: string): string | null {
  try {
    const r = Bun.spawnSync(["which", cmd], { stdout: "pipe", stderr: "pipe" });
    const out = String(r.stdout).trim();
    return r.exitCode === 0 && out ? out : null;
  } catch {
    return null;
  }
}

function version(cmd: string, args = ["--version"]): string {
  try {
    const r = Bun.spawnSync([cmd, ...args], { stdout: "pipe", stderr: "pipe" });
    const out = `${r.stdout}${r.stderr}`;
    // semver-first extraction: immune to usage walls (ocproxy quirk) and banner noise
    const m = out.match(/\d+\.\d+\.\d+/);
    if (m) return `${cmd} ${m[0]}`;
    return (out.trim().split("\n")[0] || "?").slice(0, 60);
  } catch {
    return "?";
  }
}

export async function doctorCommand(): Promise<void> {
  const t0 = performance.now();
  console.log(`vidagent doctor — ${VERSION}`);
  const rows: Row[] = [];
  const m = loadManifest();

  // manifest contract
  rows.push({ check: "manifest", result: "ok", detail: `${m.core.length} core + ${m.optional.length} optional + ${m.apps.length} uninstallable` });

  // core tools
  for (const c of m.core) {
    if (c.kind === "opencode") continue; // lane check below
    const path = which(c.id);
    rows.push({
      check: c.id, result: path ? "ok" : "fail",
      detail: path ? version(c.id, c.kind === "tool" ? ["--version"] : ["--version"]) : "missing - vidagent install --yes",
    });
  }

  // BRAIN LANES (decision 0006): at least one required
  const laneA = which("opencode");
  const laneB = which("ocproxy");
  if (laneA) rows.push({ check: "lane A (opencode)", result: "ok", detail: version("opencode") });
  else rows.push({ check: "lane A (opencode)", result: "skip", detail: "not installed (optional)" });
  if (laneB) rows.push({ check: "lane B (ocproxy)", result: "ok", detail: version("ocproxy", ["version"]) });
  else rows.push({ check: "lane B (ocproxy)", result: "skip", detail: "not installed (optional)" });
  if (!laneA && !laneB) {
    rows.push({ check: "brain lane", result: "fail", detail: "NEITHER lane present - install opencode (A) or ocproxy (B)" });
  } else {
    rows.push({ check: "brain lane", result: "ok", detail: laneA && laneB ? "both lanes present" : laneA ? "lane A active" : "lane B active" });
  }

  // optional tools
  for (const c of m.optional) {
    if (["opencode", "ocproxy"].includes(c.id)) continue; // lanes above
    const path = which(c.id);
    if (path) rows.push({ check: c.id, result: "ok", detail: version(c.id) });
    else rows.push({ check: c.id, result: "skip", detail: "not installed (optional)" });
  }

  // opencode config + MCP wiring
  const cfg = readConfig();
  const servers = Object.keys(cfg.mcp?.servers ?? {});
  if (servers.length) rows.push({ check: "mcp servers", result: "ok", detail: servers.join(", ") });
  else rows.push({ check: "mcp servers", result: "warn", detail: "none wired - run vidagent install --yes (needs a lane)" });

  // provider
  const provider = cfg.provider?.openai;
  if (provider?.baseURL) {
    rows.push({ check: "provider", result: "ok", detail: `${provider.baseURL}${provider.apiKey ? " (key set)" : " (no key)"}` });
  } else {
    rows.push({ check: "provider", result: "warn", detail: "not configured - lane A users can skip (free-lane)" });
  }

  // drivers (lane B companions)
  const codexUrls = readCodexBaseUrls();
  if (codexUrls.length) rows.push({ check: "codex driver", result: "ok", detail: codexUrls.join(", ") });
  if (which("claude")) {
    const env = `${process.env.ANTHROPIC_BASE_URL ?? ""}`;
    rows.push({ check: "claude driver", result: env ? "ok" : "warn", detail: env || "installed but ANTHROPIC_BASE_URL not set" });
  }

  // render
  const color = { ok: fmt.green, warn: fmt.yellow, fail: fmt.red, skip: fmt.dim };
  for (const r of rows) {
    const tag = { ok: "[ok]", warn: "[warn]", fail: "[fail]", skip: "[skip]" }[r.result];
    console.log(`  ${color[r.result](tag.padEnd(6))} ${r.check.padEnd(20)} ${r.detail}`);
  }
  const fails = rows.filter((r) => r.result === "fail").length;
  console.log(`\n${fails ? fmt.red(`${fails} check(s) failed`) : fmt.green("ALL GOOD")} — vidagent · doctor · ${Math.round(performance.now() - t0)}ms`);
  void OPENCODE_CONFIG_PATH;
}
