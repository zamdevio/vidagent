// apps/cli/src/commands/doctor.ts - compact health check with the brain-lane rule.
import { loadManifest } from "../../../../packages/manifest/src/index";
import { readConfig } from "../engine/config";
import { AGENTS, AGENT_IDS, probeAgent } from "../engine/agents";
import { agentMcpNames, skillsState } from "../engine/agent-setup";
import { embeddedExtensionState } from "../engine/extensions";
import { readCodexBaseUrls } from "../engine/drivers";
import { join } from "node:path";
import { homedir } from "node:os";
import { existsSync, readFileSync } from "node:fs";
import { section, row, footer, fmt, sym } from "../ui";
import { VERSION } from "../version";

function which(cmd: string): string | null {
  return Bun.which(cmd);
}

function version(cmd: string, args = ["--version"]): string {
  try {
    const r = Bun.spawnSync([cmd, ...args], { stdout: "pipe", stderr: "pipe" });
    const out = `${r.stdout}${r.stderr}`;
    // node internals leak into some CLI version outputs - strip them first
    const clean = out.replace(/node:internal[\s\S]*$/m, "").trim();
    const m = clean.match(/(^|\s)(\d+\.\d+\.\d+)/);
    return m ? m[2] : (clean.split("\n")[0] || "?").slice(0, 40);
  } catch {
    return "?";
  }
}

interface Row {
  state: "ok" | "fail" | "warn" | "skip";
  name: string;
  detail: string;
}

export async function doctorCommand(): Promise<void> {
  const t0 = performance.now();
  console.log(`vidagent doctor — ${VERSION}\n`);
  const rows: Row[] = [];
  const m = loadManifest();
  rows.push({ state: "ok", name: "manifest", detail: `${m.core.length} core · ${m.optional.length} optional · ${m.apps.length} uninstallable` });

  for (const c of m.core) {
    if (c.id === "opencode") continue;
    const path = which(c.id);
    rows.push(path
      ? { state: "ok", name: c.id, detail: version(c.id) }
      : { state: "fail", name: c.id, detail: "missing" });
  }

  // brain lanes (decision 0006)
  const laneA = which("opencode");
  const laneB = which("ocproxy");
  if (laneA) rows.push({ state: "ok", name: "lane A", detail: `opencode ${version("opencode")}` });
  else rows.push({ state: "skip", name: "lane A", detail: "not installed" });
  if (laneB) rows.push({ state: "ok", name: "lane B", detail: `ocproxy ${version("ocproxy", ["version"])}` });
  else rows.push({ state: "skip", name: "lane B", detail: "not installed" });
  if (!laneA && !laneB)
    rows.push({ state: "fail", name: "brain lane", detail: "none - install opencode (A, free) or ocproxy (B)" });
  else
    rows.push({ state: "ok", name: "brain lane", detail: laneA && laneB ? "both" : laneA ? "A active" : "B active" });

  const BIN: Record<string, string> = { claudedriver: "claude", codexdriver: "codex" };
  for (const c of m.optional) {
    if (["opencode", "ocproxy"].includes(c.id)) continue;
    if (c.id === "speech") {
      // engine marker: parakeet in the hyperframes cache (whisper: ~/.cuthol/local-speech)
      const installed = existsSync(join(homedir(), ".cache", "hyperframes", "parakeet")) ||
                        existsSync(join(homedir(), ".cuthol", "local-speech"));
      rows.push(installed
        ? { state: "ok", name: "speech", detail: "engine installed" }
        : { state: "skip", name: "speech", detail: "engine not downloaded" });
      continue;
    }
    if (c.kind === "extension") {
      const st = embeddedExtensionState(c.id);
      rows.push(st.healthy
        ? { state: "ok", name: c.id, detail: st.detail }
        : st.present
          ? { state: "warn", name: c.id, detail: `${st.detail} — fix: vidagent install --id ${c.id} --yes` }
          : { state: "skip", name: c.id, detail: "not installed — fix: vidagent install --yes" });
      continue;
    }
    if (c.kind === "uvx") {
      // uvx tools are runtime-fetched: healthy = uv present (fetch happens on use)
      rows.push(which("uv")
        ? { state: "ok", name: c.id, detail: "runtime-fetched via uv" }
        : { state: "skip", name: c.id, detail: "uv not installed" });
      continue;
    }
    if (c.kind === "docker") {
      // docker kind: container state is the truth (image built locally counts)
      if (!which("docker")) {
        rows.push({ state: "skip", name: c.id, detail: "docker not installed" });
        continue;
      }
      const container = (c as { container?: string }).container ?? c.id;
      const running = Bun.spawnSync(["docker", "ps", "--filter", `name=${container}`, "--format", "{{.Names}}"], { stdout: "pipe" });
      const all = Bun.spawnSync(["docker", "ps", "-a", "--filter", `name=${container}`, "--format", "{{.Names}}"], { stdout: "pipe" });
      if (String(running.stdout).includes(container))
        rows.push({ state: "ok", name: c.id, detail: "container running" });
      else if (String(all.stdout).includes(container))
        rows.push({ state: "ok", name: c.id, detail: "container exists (stopped) - start: docker start " + container });
      else {
        const img = Bun.spawnSync(["docker", "images", "-q", `${c.id}:local`], { stdout: "pipe" });
        rows.push(String(img.stdout).trim()
          ? { state: "ok", name: c.id, detail: "image built (container removed) - docker run" }
          : { state: "skip", name: c.id, detail: "not installed" });
      }
      continue;
    }
    const bin = BIN[c.id] ?? c.id;
    const path = which(bin);
    rows.push(path
      ? { state: "ok", name: c.id, detail: version(bin) }
      : { state: "skip", name: c.id, detail: "not installed" });
  }

  const cfg = readConfig();
  const servers = Object.keys(cfg.mcp?.servers ?? {});
  rows.push(servers.length
    ? { state: "ok", name: "mcp", detail: servers.join(", ") }
    : { state: "warn", name: "mcp", detail: "none wired - vidagent install --yes" });
  const provider = cfg.provider?.openai;
  rows.push(provider?.baseURL
    ? { state: "ok", name: "brain provider", detail: `${provider.baseURL}${provider.apiKey ? "" : " (no key)"}` }
    : { state: "skip", name: "brain provider", detail: "not set (lane A free-lane is fine)" });

  // per-client agent rows: CLI, skills (cuthol + vidagent playbook), MCP entries
  for (const id of AGENT_IDS) {
    const agent = AGENTS[id];
    const probe = probeAgent(id);
    if (!probe.present) {
      rows.push({ state: "skip", name: `${id} cli`, detail: "not installed" });
      continue;
    }
    rows.push({ state: "ok", name: `${id} cli`, detail: probe.version ?? "installed" });
    const sk = skillsState(id);
    const skillsOk = sk.cuthol >= 10 && sk.vidagent;
    const fix = id === "opencode" ? "vidagent install --yes" : `vidagent wire ${id}`;
    rows.push(skillsOk
      ? { state: "ok", name: `${id} skills`, detail: `${sk.cuthol} cuthol + vidagent playbook` }
      : { state: "warn", name: `${id} skills`, detail: `${sk.cuthol} cuthol${sk.vidagent ? " + vidagent playbook" : " (playbook missing)"} — fix: ${fix}` });
    const names = agentMcpNames(id);
    const hasCore = names.includes("cuthol") && (names.includes("agentcut") || names.includes("kinocut"));
    rows.push(names.length && hasCore
      ? { state: "ok", name: `${id} mcp`, detail: names.join(", ") }
      : { state: "warn", name: `${id} mcp`, detail: `${names.join(", ") || "none wired"} — fix: ${fix}` });
  }

  const codexUrls = readCodexBaseUrls();
  if (codexUrls.length) rows.push({ state: "ok", name: "codex driver", detail: codexUrls.join(", ") });
  if (which("claude")) {
    const live = process.env.ANTHROPIC_BASE_URL;
    const envFile = join(homedir(), ".config", "vidagent", "env.sh");
    const wired = live ? "active" : existsSync(envFile) && readFileSync(envFile, "utf8").includes("ANTHROPIC_BASE_URL") ? "wired (restart terminal to activate)" : "";
    rows.push(wired
      ? { state: "ok", name: "claude driver", detail: live ?? wired }
      : { state: "warn", name: "claude driver", detail: "installed, not wired - vidagent wire claude" });
  }

  section("health");
  for (const r of rows) row(r.state, r.name, r.detail);

  const n = (s: Row["state"]) => rows.filter((r) => r.state === s).length;
  footer([
    `${fmt.green(n("ok") + " ok")}`,
    n("skip") ? fmt.dim(`${n("skip")} skip`) : "",
    n("warn") ? fmt.yellow(`${n("warn")} warn`) : "",
    n("fail") ? fmt.red(`${n("fail")} fail`) : "",
  ].filter(Boolean), performance.now() - t0);
  void sym;
  if (n("fail")) process.exitCode = 1;
}
