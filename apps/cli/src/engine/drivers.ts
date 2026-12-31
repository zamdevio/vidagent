// apps/cli/src/engine/drivers.ts - lane-B driver wiring: claude code + codex CLIs.
// Cross-platform: works on linux, macOS, win32 (env vars and config.toml).
// Both drivers point at ocproxy (lane B); ocproxy's translation routes them to any lane.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
import { homedir } from "node:os";
import { MANAGED_DIR } from "./config";

export interface DriverEnv {
  env: Record<string, string>;
  files: Array<{ path: string; content: string; existed: boolean }>;
  tokenName: string;
  notes: string[];
}

function userEnvSet(name: string, value: string): string {
  // note: real persistence uses the platform user-env (setx / launchctl);
  // the runner applies this and reports it. Returns the shell line for transparency.
  if (process.platform === "win32") return `setx ${name} ${JSON.stringify(value)}`;
  return `export ${name}=${JSON.stringify(value)} # (persist via shell profile)`;
}

// ── claude code driver ──────────────────────────────────────────────────────
export function claudeDriverPlan(port: number, secret: string): DriverEnv {
  return {
    tokenName: "claude-studio",
    env: {
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}/anthropic`,
      ANTHROPIC_AUTH_TOKEN: secret,
      CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: "1",
    },
    files: [],
    notes: [
      "anthropic wire format -> ocproxy -> your lane (free-lane / opencode-go / provider)",
      "claude /model picker reads your ocproxy catalog via /v1/models",
      userEnvSet("ANTHROPIC_BASE_URL", `http://127.0.0.1:${port}/anthropic`),
      userEnvSet("ANTHROPIC_AUTH_TOKEN", "<secret>"),
    ],
  };
}

// ── codex driver ────────────────────────────────────────────────────────────
export function codexConfigPath(): string {
  return join(homedir(), ".codex", "config.toml");
}

/** Managed Codex model catalog generated from ocproxy's /v1/models. */
export function codexCatalogPath(): string {
  return join(MANAGED_DIR(), "codex-models.json");
}

/** Build a Codex-native model catalog (codex >= 0.160 `model_catalog_json`).
 * Slugs are upstream-prefixed so ocproxy routes every picker selection
 * unambiguously even when model ids collide across providers. */
export function codexModelCatalog(
  models: Array<{ id: string; upstream?: string } | string>,
  fallbackUpstream: string
): string {
  const seen = new Set<string>();
  const entries: Array<{ slug: string; id: string; upstream: string }> = [];
  for (const m of models) {
    const id = typeof m === "string" ? m : m.id;
    const upstream = typeof m === "string" ? fallbackUpstream : (m.upstream || fallbackUpstream);
    if (!id || !upstream) continue;
    const slug = `${upstream}/${id}`;
    if (seen.has(slug)) continue;
    seen.add(slug);
    entries.push({ slug, id, upstream });
  }
  const out = entries.map((e, i) => ({
    slug: e.slug,
    display_name: e.id,
    description: `via ocproxy · ${e.upstream}`,
    base_instructions: "You are a coding assistant.",
    supported_reasoning_levels: [],
    shell_type: "unified_exec",
    visibility: "list",
    supported_in_api: true,
    priority: i + 1,
    support_verbosity: false,
    truncation_policy: { mode: "bytes", limit: 10000 },
    experimental_supported_tools: [],
    apply_patch_tool_type: "freeform",
    context_window: 128000,
    max_context_window: 128000,
  }));
  return JSON.stringify({ models: out }, null, 2) + "\n";
}

/** Conflicts in ~/.claude/settings.json that override or hide vidagent's
 * managed env / gateway model discovery. Returns human-readable warnings. */
export function claudeSettingsConflicts(): string[] {
  const p = join(homedir(), ".claude", "settings.json");
  if (!existsSync(p)) return [];
  try {
    const cfg = JSON.parse(readFileSync(p, "utf8")) as {
      modelPicker?: { replaceBuiltInOptions?: boolean };
      env?: Record<string, string>;
    };
    const out: string[] = [];
    if (cfg.modelPicker?.replaceBuiltInOptions === true) {
      out.push("~/.claude/settings.json has modelPicker.replaceBuiltInOptions=true - it hides ocproxy models in /model");
    }
    const env = cfg.env ?? {};
    for (const k of ["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_MODEL", "ANTHROPIC_DEFAULT_OPUS_MODEL", "ANTHROPIC_DEFAULT_SONNET_MODEL", "ANTHROPIC_DEFAULT_HAIKU_MODEL", "CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY"]) {
      if (k in env) out.push(`~/.claude/settings.json env.${k} overrides vidagent managed env`);
    }
    return out;
  } catch {
    return [];
  }
}

export function codexToml(port: number, model?: string, catalogPath?: string): string {
  return [
    ...(model ? [`model = ${JSON.stringify(model)}`] : []),
    'model_provider = "ocproxy"',
    ...(catalogPath ? [`model_catalog_json = ${JSON.stringify(catalogPath)}`] : []),
    "",
    "[model_providers.ocproxy]",
    'name = "ocproxy"',
    `base_url = "http://127.0.0.1:${port}/v1"`,
    'env_key = "OCPROXY_API_KEY"',
    "",
  ].join("\n");
}

export const CODEX_MARK_BEGIN = "# >>> vidagent ocproxy provider >>>";
export const CODEX_MARK_END = "# <<< vidagent ocproxy provider <<<";

// TOML rule: root keys (model, model_provider) must appear BEFORE any [table].
// The table block itself is appended at the end.
export function codexBlock(port: number): string {
  return [
    CODEX_MARK_BEGIN,
    "[model_providers.ocproxy]",
    'name = "ocproxy"',
    `base_url = "http://127.0.0.1:${port}/v1"`,
    'env_key = "OCPROXY_API_KEY"',
    CODEX_MARK_END,
    "",
  ].join("\n");
}

function ensureCodexRootKeys(lines: string[], model?: string, catalogPath?: string): { root: string[]; tables: string[] } {
  const firstTable = lines.findIndex((l) => /^\s*\[/.test(l));
  const rootEnd = firstTable === -1 ? lines.length : firstTable;
  const rootLines = lines.slice(0, rootEnd);
  const tableLines = lines.slice(rootEnd);

  // drop root keys we manage, then re-emit them in canonical order
  const cleanedRoot = rootLines.filter((l) => {
    if (/^\s*model_provider\s*=/.test(l)) return false;
    if (model && /^\s*model\s*=/.test(l)) return false;
    if (catalogPath && /^\s*model_catalog_json\s*=/.test(l)) return false;
    return true;
  });
  while (cleanedRoot.length && cleanedRoot[0].trim() === "") cleanedRoot.shift();

  const root: string[] = [];
  if (model) root.push(`model = ${JSON.stringify(model)}`);
  root.push('model_provider = "ocproxy"');
  if (catalogPath) root.push(`model_catalog_json = ${JSON.stringify(catalogPath)}`);
  if (cleanedRoot.length) root.push("", ...cleanedRoot);

  // repair old buggy writes: a "model_provider = ..." emitted between the begin
  // marker and the [model_providers.ocproxy] table header (i.e. inside a user table)
  const cleanedTables: string[] = [];
  let inMarkedPrelude = false;
  for (const l of tableLines) {
    if (l.trim() === CODEX_MARK_BEGIN) { inMarkedPrelude = true; cleanedTables.push(l); continue; }
    if (inMarkedPrelude && /^\s*\[/.test(l)) inMarkedPrelude = false;
    if (inMarkedPrelude && /^\s*model_provider\s*=/.test(l)) continue;
    cleanedTables.push(l);
  }
  return { root, tables: cleanedTables };
}

/** Pure TOML merge: root keys (model, model_provider) go before the first
 * table; our marked [model_providers.ocproxy] block is appended once. */
export function codexMerge(content: string, port: number, model?: string, catalogPath?: string): string {
  const hasProviderTable = content.includes("[model_providers.ocproxy]");
  const { root, tables } = ensureCodexRootKeys(content.split("\n"), model, catalogPath);
  const body = tables.join("\n").trim();
  const out = [...root, ...(body ? ["", body] : [])];
  if (!hasProviderTable) out.push("", codexBlock(port).trimEnd());
  return `${out.join("\n")}\n`;
}

/** codex driver plan: create the file if absent; if present, insert root keys at
 * the TOP and append the marked provider table at the end (idempotent). */
export function codexDriverPlan(port: number, secret: string, model?: string, catalogContent?: string): DriverEnv {
  const path = codexConfigPath();
  const catalogPath = codexCatalogPath();
  const existed = existsSync(path);
  const files: DriverEnv["files"] = [];
  const notes: string[] = [];

  if (catalogContent !== undefined) {
    const prev = existsSync(catalogPath) ? readFileSync(catalogPath, "utf8") : undefined;
    if (prev !== catalogContent) {
      files.push({ path: catalogPath, content: catalogContent, existed: prev !== undefined });
      notes.push(`${prev !== undefined ? "refreshed" : "wrote"} codex /model catalog -> ${catalogPath}`);
    }
  }

  if (!existed) {
    const cfg = codexToml(port, model, catalogContent !== undefined ? catalogPath : undefined);
    files.push({ path, content: cfg, existed: false });
    notes.push(`wrote ${path}`);
  } else {
    const content = readFileSync(path, "utf8");
    const merged = codexMerge(content, port, model, catalogContent !== undefined ? catalogPath : undefined);
    if (merged !== content) {
      files.push({ path, content: merged, existed: true });
      notes.push(`wired ocproxy provider in ${path} (marked, idempotent)`);
    }
  }
  return {
    tokenName: "codex-studio",
    env: { OCPROXY_API_KEY: secret },
    files,
    notes: notes.length ? notes : [`${path} already wired - nothing to change`],
  };
}

// ── apply ───────────────────────────────────────────────────────────────────
export function applyDriverFiles(plan: DriverEnv): void {
  for (const f of plan.files) {
    mkdirSync(dirname(f.path), { recursive: true });
    writeFileSync(f.path, f.content);
  }
  // env vars persist at user scope (win32: setx-equivalent via registry is stage-2b;
  // POSIX: we append to profile only when explicitly asked - printed as notes meanwhile)
}

export function readCodexBaseUrls(): string[] {
  const p = codexConfigPath();
  if (!existsSync(p)) return [];
  const toml = readFileSync(p, "utf8");
  return [...toml.matchAll(/base_url\s*=\s*"([^"]+)"/g)].map((m) => m[1]);
}
