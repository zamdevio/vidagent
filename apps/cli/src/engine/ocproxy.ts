// apps/cli/src/engine/ocproxy.ts - ocproxy CLI interop for lane-B wiring.
// Uses the CURRENT ocproxy surface: `token add NAME --providers UP --json` (token
// shown once in data.token), `upstream add NAME --type T --base-url U --api-key K`,
// `upstream list --json`, `service start|status`. No --protocol (translation handles it).
import { section, row, msg, fmt } from "../ui";

export interface OcResult {
  ok: boolean;
  envelope?: { ok: boolean; kind: string; data: unknown; issues?: string[] };
  text: string;
}

export function oc(args: string[]): OcResult {
  const p = Bun.spawnSync(["ocproxy", ...args], { stdout: "pipe", stderr: "pipe" });
  const text = `${String(p.stdout)}${String(p.stderr)}`.trim();
  let envelope: OcResult["envelope"];
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && "ok" in parsed) envelope = parsed;
  } catch {}
  return { ok: p.exitCode === 0, envelope, text };
}

export function ocproxyInstalled(): boolean {
  return Boolean(Bun.which("ocproxy"));
}

export function serviceUp(): boolean {
  const r = oc(["service", "status"]);
  return r.ok || /http:\/\/127\.0\.0\.1/.test(r.text);
}

export function ensureService(): boolean {
  if (serviceUp()) return true;
  const r = oc(["service", "start"]);
  if (!r.ok) {
    msg.fail(`ocproxy service start failed: ${r.text.split("\n")[0]?.slice(0, 80)}`);
    return false;
  }
  msg.ok("ocproxy service started");
  return true;
}

export function enabledUpstreams(): string[] {
  const r = oc(["upstream", "list", "--json"]);
  if (r.envelope?.data) {
    const data = r.envelope.data as Array<{ name?: string; enabled?: boolean | string }> | { upstreams?: Array<{ name?: string; enabled?: boolean | string }> };
    const rows = Array.isArray(data) ? data : (data.upstreams ?? []);
    return rows
      .filter((u) => u.enabled === true || u.enabled === "yes" || u.enabled === "true")
      .map((u) => u.name!)
      .filter(Boolean);
  }
  // human fallback: table rows "name  ...  yes"
  return r.text
    .split("\n")
    .map((l) => l.trim().split(/\s{2,}/)[0])
    .filter((n) => n && !/^[─│|+-]/.test(n) && !/name|upstream/i.test(n));
}

export function tokenRemove(name: string): boolean {
  return oc(["token", "remove", name]).ok;
}

export function tokenExists(name: string): boolean {
  const r = oc(["token", "list", "--json"]);
  const data = r.envelope?.data as Array<{ name?: string }> | { tokens?: Array<{ name?: string }> } | null;
  const rows = Array.isArray(data) ? data : ((data as { tokens?: Array<{ name?: string }> })?.tokens ?? []);
  const inJson = rows.some((t) => t.name === name);
  return inJson || new RegExp(`(^|\\s)${name}(\\s|$)`).test(r.text);
}

export interface MintResult {
  ok: boolean;
  secret?: string;
  error?: string;
  exists?: boolean; // token name already on the hub - removable
}

// mint a client token; let ocproxy generate the secret (shown once) and capture it
export function mintToken(name: string, upstreams: string | string[]): MintResult {
  if (tokenExists(name)) {
    return { ok: false, exists: true, error: `token '${name}' already exists` };
  }
  const providers = (Array.isArray(upstreams) ? upstreams : [upstreams]).join(",");
  const r = oc(["token", "add", name, "--providers", providers, "--json"]);
  const data = r.envelope?.data as { token?: string } | null;
  if (data?.token) return { ok: true, secret: data.token };
  // human fallback: "token  <secret>" row
  const m = r.text.match(/token\s+([A-Za-z0-9_.\-]{16,})/);
  if (m) return { ok: true, secret: m[1] };
  return { ok: false, error: r.text.split("\n").slice(-2).join(" | ").slice(0, 120) };
}

/** Update an existing token's providers in place, preserving its secret. */
export function updateToken(name: string, upstreams: string | string[]): { ok: boolean; error?: string } {
  const providers = (Array.isArray(upstreams) ? upstreams : [upstreams]).join(",");
  const r = oc(["token", "update", name, "--providers", providers, "--json"]);
  if (!r.ok) return { ok: false, error: r.text.split("\n").slice(-2).join(" | ").slice(0, 160) };
  return { ok: true };
}

export function addUpstream(name: string, type: string, baseUrl: string, apiKey: string): { ok: boolean; error?: string } {
  if (enabledUpstreams().includes(name)) return { ok: true }; // idempotent
  const r = oc(["upstream", "add", name, "--type", type, "--base-url", baseUrl, "--api-key", apiKey]);
  if (!r.ok) return { ok: false, error: r.text.split("\n").slice(-1)[0]?.slice(0, 120) };
  return { ok: true };
}

// first sample model of an upstream (from `ocproxy models --json`), for driver model defaults
export function sampleModel(upstream: string): string | null {
  const r = oc(["models", "--json"]);
  const data = r.envelope?.data as { models?: Array<{ upstream?: string; sample?: string }> } | null;
  const rows = data?.models ?? [];
  const row = rows.find((m) => m.upstream === upstream);
  const first = row?.sample?.split(",")[0]?.trim();
  return first ? `${upstream}/${first}` : null;
}

export interface ProxyModelEntry {
  id: string;
  upstream?: string;
}

/** Full model catalog for a client token from ocproxy's /v1/models (the token
 * sees only the providers it can use). Each entry carries `owned_by` (the
 * upstream name) so multi-provider tokens can build unambiguous model ids.
 * Returns [] when the hub is unreachable. */
export async function fetchProxyModels(port: number, secret: string): Promise<ProxyModelEntry[]> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/models`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as {
      data?: Array<{ id?: string; owned_by?: string; upstream?: string }>;
      models?: Array<{ id?: string; name?: string; owned_by?: string; upstream?: string }>;
    };
    const rows = body.data ?? body.models ?? [];
    const out: ProxyModelEntry[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const id = row.id ?? row.name?.replace(/^models\//, "");
      if (!id) continue;
      const upstream = row.owned_by ?? row.upstream;
      const key = `${upstream ?? ""}\0${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id, upstream });
    }
    return out;
  } catch {
    return [];
  }
}

/** Parse ocproxy's configured port from `config get port [--json]` output. */
export function parseConfiguredPort(text: string): number | null {
  try {
    const j = JSON.parse(text) as { data?: { value?: unknown }; value?: unknown; port?: unknown };
    const raw = j.data?.value ?? j.value ?? j.port;
    const n = Number(raw);
    if (Number.isInteger(n) && n > 0 && n < 65536) return n;
  } catch {}
  for (const re of [/^\s*value\s+(\d{1,5})\s*$/m, /^\s*port\s+(\d{1,5})\s*$/m]) {
    const m = re.exec(text);
    if (m) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n > 0 && n < 65536) return n;
    }
  }
  return null;
}

/** The port ocproxy is configured to use (Windows can run on e.g. 7420 alongside WSL 7410). */
export function configuredPort(): number {
  const r = oc(["config", "get", "port", "--json"]);
  return parseConfiguredPort(r.text) ?? parseConfiguredPort(oc(["config", "get", "port"]).text) ?? 7410;
}
