// apps/cli/src/ui.ts - ocproxy-style CLI look: boxed banner, [ok]/[warn]/[error]
// prefixes, dim info lines, table renderer, and a two-level help system
// (help lists groups; help <group> shows one group's options). NO_COLOR wins.

const noColor = Boolean(process.env.NO_COLOR) || !process.stdout.isTTY;

function c(code: string, s: string): string {
  return noColor ? s : `\x1b[${code}m${s}\x1b[0m`;
}
const bold = (s: string) => c("1", s);
const dim = (s: string) => c("2", s);
const green = (s: string) => c("32", s);
const yellow = (s: string) => c("33", s);
const red = (s: string) => c("31", s);
const cyan = (s: string) => c("36", s);

// ── banner ──────────────────────────────────────────────────────────────────
export function banner(title: string): string {
  const inner = ` ⚡ ${title} `;
  const width = inner.length + 2;
  const top = `╭${"─".repeat(width)}╮`;
  const bottom = `╰${"─".repeat(width)}╯`;
  return [
    cyan(top),
    cyan("│") + bold(inner) + cyan("│"),
    cyan(bottom),
  ].join("\n");
}

// ── prefixed lines ──────────────────────────────────────────────────────────
export type Level = "ok" | "warn" | "error" | "info";

export function line(level: Level, msg: string): string {
  const tag = { ok: green("[ok]"), warn: yellow("[warn]"), error: red("[error]"), info: dim("[info]") }[level];
  return `${tag} ${msg}`;
}
export const ok = (m: string) => line("ok", m);
export const warn = (m: string) => line("warn", m);
export const error = (m: string) => line("error", m);
export const info = (m: string) => line("info", m);

// ── table ───────────────────────────────────────────────────────────────────
export function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length))
  );
  const sep = "  ";
  const head = headers.map((h, i) => h.padEnd(widths[i])).join(sep);
  const rule = widths.map((w) => "─".repeat(w)).join("  ");
  const body = rows.map((r) => r.map((cell, i) => (cell ?? "").padEnd(widths[i])).join(sep));
  return [bold(head), dim(rule), ...body].join("\n");
}

// ── key/value rows ──────────────────────────────────────────────────────────
export function kv(rows: Array<[string, string]>): string {
  const w = Math.max(...rows.map(([k]) => k.length));
  return rows.map(([k, v]) => `${dim(k.padEnd(w))}  ${v}`).join("\n");
}

// ── help subsystem ──────────────────────────────────────────────────────────
export interface CommandDoc {
  name: string;
  summary: string;
  options?: string[]; // rendered under the command
}

export function renderHelpIndex(cmds: CommandDoc[], version: string): string {
  const lines = [
    banner(`vidagent — ${version}`),
    "",
    bold("Commands:"),
  ];
  for (const cmd of cmds) lines.push(`  ${cyan(cmd.name.padEnd(12))}${cmd.summary}`);
  lines.push("", dim(`Run 'vidagent help <command>' for details on one command.`));
  return lines.join("\n");
}

export function renderCommandHelp(doc: CommandDoc, usage: string, detail?: string[]): string {
  const lines = [
    `Usage:`,
    `  ${usage}`,
    "",
    bold(doc.name),
  ];
  if (doc.summary) lines.push(`  ${doc.summary}`);
  if (detail?.length) {
    lines.push("", bold("Details:"));
    for (const d of detail) lines.push(`  ${d}`);
  }
  if (doc.options?.length) {
    lines.push("", bold("Options:"));
    for (const o of doc.options) lines.push(`  ${cyan(o)}`);
  }
  return lines.join("\n");
}

// ── summary footer (ocproxy-style "action · result · time") ─────────────────
export function footer(action: string, status: "ok" | "fail", ms: number): string {
  const tag = status === "ok" ? green("ok") : red("fail");
  return dim(`vidagent · ${action} · ${tag} · ${ms}ms`);
}

export const fmt = { bold, dim, green, yellow, red, cyan };

// aliases (ocproxy naming parity)
export const uiError = error;
export const uiOk = ok;
export const uiWarn = warn;
export const uiInfo = info;
