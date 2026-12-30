// apps/cli/src/engine/drivers.ts - lane-B driver wiring: claude code + codex CLIs.
// Parity target: platforms/win32 setup.ps1 'claudedriver'/'codexdriver' branches.
// Both drivers point at ocproxy (lane B); ocproxy's translation routes them to any lane.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
import { homedir } from "node:os";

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
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
      ANTHROPIC_AUTH_TOKEN: secret,
    },
    files: [],
    notes: [
      "anthropic wire format -> ocproxy -> your lane (free-lane / opencode-go / provider)",
      userEnvSet("ANTHROPIC_BASE_URL", `http://127.0.0.1:${port}`),
      userEnvSet("ANTHROPIC_AUTH_TOKEN", "<secret>"),
    ],
  };
}

// ── codex driver ────────────────────────────────────────────────────────────
export function codexConfigPath(): string {
  return join(homedir(), ".codex", "config.toml");
}

export function codexToml(port: number): string {
  return [
    'model_provider = "ocproxy"',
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

export function codexBlock(port: number): string {
  return [
    CODEX_MARK_BEGIN,
    'model_provider = "ocproxy"',
    "",
    "[model_providers.ocproxy]",
    'name = "ocproxy"',
    `base_url = "http://127.0.0.1:${port}/v1"`,
    'env_key = "OCPROXY_API_KEY"',
    CODEX_MARK_END,
    "",
  ].join("\n");
}

/** codex driver plan: create the file if absent; if present, APPEND our marked
 * block only when it isn't already there (idempotent, preserves user content). */
export function codexDriverPlan(port: number, secret: string): DriverEnv {
  const path = codexConfigPath();
  const existed = existsSync(path);
  const files: DriverEnv["files"] = [];
  if (!existed) {
    files.push({ path, content: codexToml(port), existed: false });
  } else {
    const content = readFileSync(path, "utf8");
    if (!content.includes("model_providers.ocproxy")) {
      files.push({ path, content: `${content.trimEnd()}\n\n${codexBlock(port)}`, existed: true });
    }
  }
  return {
    tokenName: "codex-studio",
    env: { OCPROXY_API_KEY: secret },
    files,
    notes: files.length
      ? [files[0].existed ? `appended ocproxy provider block to ${path} (marked, idempotent)` : `wrote ${path} (openai wire -> ocproxy -> your lane)`]
      : [`${path} already has the ocproxy provider - nothing to change`],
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
