// apps/cli/src/engine/agent-setup.ts - per-client skill + MCP wiring.
// One owner per config: OpenCode stays in config.ts; cuthol owns its own MCP
// entry via `cuthol setup --agent`; vidagent owns agentcut/kinocut/yabbe.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative } from "node:path";
import { loadManifest } from "../../../../packages/manifest/src/index";
import { AGENTS, ensureAgentHome, type AgentId } from "./agents";
import { mcpSpecFor } from "./config";
import { codexConfigPath } from "./drivers";
import { backupUserFile, backupUserText } from "./backup";
import { probeComponent } from "./health";
import { VIDAGENT_SKILL_FILES } from "../assets";
import { VERSION } from "../version";

// ── Codex TOML MCP block (pure) ─────────────────────────────────────────────
export const CODEX_MCP_BEGIN = "# >>> vidagent mcp servers >>>";
export const CODEX_MCP_END = "# <<< vidagent mcp servers <<<";

export interface McpEntrySpec {
  id: string;
  command: string[];
  env?: Record<string, string>;
}

function tomlString(v: string): string {
  return JSON.stringify(v);
}

/** Merge vidagent's marked [mcp_servers.*] block at the end of config.toml.
 * Preserves user tables and cuthol's own entry (never double-owns cuthol).
 * Skips any server name already defined outside our block to avoid duplicate
 * TOML tables. Pure + idempotent. */
export function codexMcpMerge(
  content: string,
  specs: McpEntrySpec[]
): { content: string; skipped: string[] } {
  const begin = content.indexOf(CODEX_MCP_BEGIN);
  const end = begin === -1 ? -1 : content.indexOf(CODEX_MCP_END, begin);
  let base = content;
  if (begin !== -1 && end !== -1) {
    const before = content.slice(0, begin);
    const after = content.slice(end + CODEX_MCP_END.length);
    base = `${before.replace(/\s+$/, "")}${after.replace(/^\s+/, "")}`;
  }
  base = base.replace(/\s+$/, "");

  const existing = new Set<string>();
  for (const m of base.matchAll(/^\s*\[mcp_servers\.([A-Za-z0-9_-]+)(?:\]|\.)/gm)) {
    existing.add(m[1]!);
  }

  const skipped: string[] = [];
  const blocks: string[] = [];
  for (const spec of specs) {
    if (spec.id === "cuthol" || existing.has(spec.id)) {
      skipped.push(spec.id);
      continue;
    }
    const cmd = spec.command[0];
    if (!cmd) continue;
    const args = spec.command.slice(1);
    const lines = [
      `[mcp_servers.${spec.id}]`,
      `command = ${tomlString(cmd)}`,
      `args = [${args.map(tomlString).join(", ")}]`,
    ];
    const env = Object.entries(spec.env ?? {});
    if (env.length) {
      lines.push(`env = { ${env.map(([k, v]) => `${k} = ${tomlString(v)}`).join(", ")} }`);
    }
    blocks.push(lines.join("\n"));
  }

  if (!blocks.length) return { content: base ? base + "\n" : content, skipped };
  const block = [CODEX_MCP_BEGIN, ...blocks.flatMap((b, i) => (i ? ["", b] : [b])), CODEX_MCP_END].join("\n");
  const out = `${base ? base + "\n\n" : ""}${block}\n`;
  return { content: out, skipped };
}

// ── helpers ─────────────────────────────────────────────────────────────────
export function ensureBackupRow(path: string): string | null {
  const b = backupUserFile(path);
  return b.saved ? b.path ?? null : null;
}

export function claudeUserConfigPath(): string {
  return join(homedir(), ".claude.json");
}

export function readClaudeMcpServers(): Record<string, { type?: string; command?: string; args?: string[]; env?: Record<string, string> }> {
  try {
    const p = claudeUserConfigPath();
    if (!existsSync(p)) return {};
    const cfg = JSON.parse(readFileSync(p, "utf8")) as { mcpServers?: Record<string, never> };
    return (cfg.mcpServers ?? {}) as Record<string, { type?: string; command?: string; args?: string[]; env?: Record<string, string> }>;
  } catch {
    return {};
  }
}

export function claudeMcpAddArgs(spec: McpEntrySpec): string[] {
  const args = ["mcp", "add", "--scope", "user", spec.id];
  for (const [k, v] of Object.entries(spec.env ?? {})) args.push("-e", `${k}=${v}`);
  args.push("--", ...spec.command);
  return args;
}

export function claudeMcpMatches(
  existing: { type?: string; command?: string; args?: string[]; env?: Record<string, string> } | undefined,
  spec: McpEntrySpec
): boolean {
  if (!existing) return false;
  if ((existing.type ?? "stdio") !== "stdio") return false;
  if (existing.command !== spec.command[0]) return false;
  const ea = existing.args ?? [];
  const wantA = spec.command.slice(1);
  if (ea.length !== wantA.length || ea.some((v, i) => v !== wantA[i])) return false;
  const ee = existing.env ?? {};
  const we = spec.env ?? {};
  const ek = Object.keys(ee).sort();
  const wk = Object.keys(we).sort();
  if (ek.length !== wk.length) return false;
  return ek.every((k, i) => k === wk[i] && String(ee[k]) === String(we[k]));
}

export function runCutholSetup(agent: AgentId): { ok: boolean; output: string; error?: string } {
  if (!Bun.which("cuthol")) return { ok: false, output: "", error: "cuthol not found on PATH" };
  const desc = AGENTS[agent];
  ensureAgentHome(agent);
  // Snapshot configs cuthol setup may touch; back up only if it changes them.
  const watched = agent === "claude" ? [claudeUserConfigPath()] : agent === "codex" ? [codexConfigPath()] : [];
  const before = new Map(watched.map((f) => [f, existsSync(f) ? readFileSync(f, "utf8") : null]));
  const p = Bun.spawnSync(["cuthol", "setup", "--agent", desc.cutholAgentId, "--apply"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  for (const f of watched) {
    const prev = before.get(f);
    const now = existsSync(f) ? readFileSync(f, "utf8") : null;
    if (prev !== null && now !== prev) backupUserText(f, prev);
  }
  const output = `${String(p.stdout)}${String(p.stderr)}`.trim();
  if (p.exitCode !== 0) {
    return { ok: false, output, error: output.split("\n").slice(-1)[0]?.slice(0, 120) || "cuthol setup failed" };
  }
  return { ok: true, output };
}

export function registerClaudeMcp(
  selected: Set<string>,
  platform: string,
  opts: { includeCuthol?: boolean } = {}
): {
  ok: boolean;
  added: string[];
  updated: string[];
  skipped: string[];
  backup?: string | null;
  errors: string[];
} {
  const specs = mcpSpecFor("claude", selected, platform, opts);
  const current = readClaudeMcpServers();
  const todo = specs.filter((s) => !claudeMcpMatches(current[s.id], { id: s.id, command: s.entry.command, env: s.entry.environment }));
  if (!todo.length) {
    return { ok: true, added: [], updated: [], skipped: specs.map((s) => s.id), backup: null, errors: [] };
  }
  if (!Bun.which("claude")) {
    return { ok: false, added: [], updated: [], skipped: [], backup: null, errors: ["claude CLI not found on PATH"] };
  }
  const backup = ensureBackupRow(claudeUserConfigPath());
  const added: string[] = [];
  const updated: string[] = [];
  const errors: string[] = [];
  for (const s of todo) {
    const spec: McpEntrySpec = { id: s.id, command: s.entry.command, env: s.entry.environment };
    if (current[s.id]) {
      Bun.spawnSync(["claude", "mcp", "remove", s.id, "-s", "user"], { stdout: "pipe", stderr: "pipe" });
    }
    const p = Bun.spawnSync(["claude", ...claudeMcpAddArgs(spec)], { stdout: "pipe", stderr: "pipe" });
    const out = `${String(p.stdout)}${String(p.stderr)}`.trim();
    if (p.exitCode === 0) {
      if (current[s.id]) updated.push(s.id);
      else added.push(s.id);
    } else {
      errors.push(`${s.id}: ${out.split("\n").slice(-1)[0]?.slice(0, 100) || "claude mcp add failed"}`);
    }
  }
  return { ok: errors.length === 0, added, updated, skipped: specs.filter((s) => !todo.some((t) => t.id === s.id)).map((s) => s.id), backup, errors };
}

export function registerCodexMcp(selected: Set<string>, platform: string): {
  ok: boolean;
  wrote: boolean;
  skipped: string[];
  backup?: string | null;
  error?: string;
} {
  const specs = mcpSpecFor("codex", selected, platform).map((s) => ({ id: s.id, command: s.entry.command, env: s.entry.environment }));
  const path = codexConfigPath();
  const existing = existsSync(path) ? readFileSync(path, "utf8") : "";
  let merged: { content: string; skipped: string[] };
  try {
    merged = codexMcpMerge(existing, specs);
  } catch (e) {
    return { ok: false, wrote: false, skipped: [], error: (e as Error).message };
  }
  if (merged.content === existing) {
    return { ok: true, wrote: false, skipped: merged.skipped, backup: null };
  }
  const backup = ensureBackupRow(path);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, merged.content);
  return { ok: true, wrote: true, skipped: merged.skipped, backup };
}

/** Seed the vidagent-owned playbook skill into an agent's skills dir. */
export function seedVidagentSkill(agent: AgentId): { ok: boolean; dir: string; changed: boolean; files: number } {
  const dir = join(AGENTS[agent].skillsDir(), "vidagent");
  const markerPath = join(dir, ".vidagent-skill.json");
  const desired = new Map<string, string>(VIDAGENT_SKILL_FILES.map((f) => [f.path, f.content]));
  const hash = new Bun.CryptoHasher("sha256");
  for (const [p, content] of [...desired.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    hash.update(p);
    hash.update("\0");
    hash.update(content);
  }
  const marker = JSON.stringify({ version: VERSION, hash: hash.digest("hex").slice(0, 16), files: [...desired.keys()].sort() }, null, 2) + "\n";

  let changed = false;
  mkdirSync(dir, { recursive: true });
  for (const [rel, content] of desired) {
    const target = join(dir, rel);
    if (!existsSync(target) || readFileSync(target, "utf8") !== content) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
      changed = true;
    }
  }
  // remove stale files inside our own skill dir that we previously owned
  const keep = new Set([...desired.keys(), ".vidagent-skill.json"]);
  const walk = (d: string): string[] => {
    if (!existsSync(d)) return [];
    const out: string[] = [];
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else out.push(full);
    }
    return out;
  };
  for (const file of walk(dir)) {
    const rel = relative(dir, file).replace(/\\/g, "/");
    if (!keep.has(rel)) {
      try { rmSync(file); changed = true; } catch {}
    }
  }
  if (!existsSync(markerPath) || readFileSync(markerPath, "utf8") !== marker) {
    writeFileSync(markerPath, marker);
    changed = true;
  }
  return { ok: true, dir, changed, files: desired.size };
}

export function skillsState(agent: AgentId): { cuthol: number; vidagent: boolean; dir: string } {
  const dir = AGENTS[agent].skillsDir();
  let cuthol = 0;
  try {
    if (existsSync(dir)) {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        if (existsSync(join(dir, ent.name, ".cuthol-skill.json"))) cuthol++;
      }
    }
  } catch {}
  const vidagent = existsSync(join(dir, "vidagent", ".vidagent-skill.json"));
  return { cuthol, vidagent, dir };
}

export function agentMcpNames(agent: AgentId): string[] {
  if (agent === "claude") return Object.keys(readClaudeMcpServers());
  if (agent === "codex") {
    const p = codexConfigPath();
    if (!existsSync(p)) return [];
    const content = readFileSync(p, "utf8");
    const names = new Set<string>();
    for (const m of content.matchAll(/^\s*\[mcp_servers\.([A-Za-z0-9_-]+)(?:\]|\.)/gm)) names.add(m[1]!);
    return [...names];
  }
  try {
    const p = join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "opencode", "opencode.json");
    if (!existsSync(p)) return [];
    const cfg = JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, "")) as { mcp?: { servers?: Record<string, unknown> } };
    return Object.keys(cfg.mcp?.servers ?? {});
  } catch {
    return [];
  }
}

/** MCP-capable components currently installed (for `wire` on existing setups). */
export function installedMcpComponents(): Set<string> {
  const manifest = loadManifest();
  const ids = new Set<string>(["cuthol"]);
  for (const id of ["agentcut", "kinocut", "yabbe"]) {
    const comp = manifest.optional.find((c) => c.id === id);
    if (!comp) continue;
    const h = probeComponent(id, comp.kind, (comp as { container?: string }).container);
    if (h.present) ids.add(id);
  }
  return ids;
}

export interface WireAgentResult {
  agent: AgentId;
  ok: boolean;
  skills?: string;
  mcp?: string;
  backup?: string | null;
  errors: string[];
}

/** Complete per-client wiring: cuthol setup -> marked MCP entries -> playbook skill. */
export function wireAgent(agent: AgentId, opts: { selected?: Set<string>; platform?: string } = {}): WireAgentResult {
  const platform = opts.platform ?? (process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux");
  const selected = opts.selected ?? installedMcpComponents();
  const errors: string[] = [];
  ensureAgentHome(agent);

  const setup = runCutholSetup(agent);
  if (!setup.ok) errors.push(`cuthol setup: ${setup.error ?? "failed"}`);

  let mcp = "";
  let backup: string | null | undefined;
  if (agent === "claude") {
    // cuthol setup owns its own Claude entry on POSIX, but 0.4.0 on Windows
    // reports G632 "manual registration" and writes nothing — fall back to
    // registering it through the same idempotent CLI path when it is missing.
    const hasCutholEntry = Boolean(readClaudeMcpServers().cuthol);
    const r = registerClaudeMcp(selected, platform, { includeCuthol: !hasCutholEntry });
    backup = r.backup;
    if (r.errors.length) errors.push(...r.errors);
    const parts = [...r.added.map((x) => `+${x}`), ...r.updated.map((x) => `~${x}`)];
    mcp = parts.length ? parts.join(", ") : "already registered";
  } else if (agent === "codex") {
    const r = registerCodexMcp(selected, platform);
    backup = r.backup;
    if (r.error) errors.push(r.error);
    mcp = r.wrote ? `wrote ${r.skipped.length ? "block (skipped existing: " + r.skipped.join(", ") + ")" : "block"}` : "already registered";
  } else {
    mcp = "owned by opencode config writer";
  }

  const skill = seedVidagentSkill(agent);
  return {
    agent,
    ok: errors.length === 0,
    skills: `${setup.ok ? "cuthol skills + " : ""}vidagent playbook${skill.changed ? " (updated)" : ""}`,
    mcp,
    backup,
    errors,
  };
}
