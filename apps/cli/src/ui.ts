// apps/cli/src/ui.ts - compact, clean log system with hierarchy.
// TTY: unicode symbols + clack prompts. non-TTY: plain text, script-safe.
// Prompt helper: one locked read helper for ALL stdin reads (fixes
// "ReadableStream is locked" when multiple reads race).
import * as clack from "@clack/prompts";

export const noColor = Boolean(process.env.NO_COLOR) || !process.stdout.isTTY;

function c(code: string, s: string): string {
  return noColor ? s : `\x1b[${code}m${s}\x1b[0m`;
}
export const fmt = {
  bold: (s: string) => c("1", s),
  dim: (s: string) => c("2", s),
  green: (s: string) => c("32", s),
  yellow: (s: string) => c("33", s),
  red: (s: string) => c("31", s),
  cyan: (s: string) => c("36", s),
  magenta: (s: string) => c("35", s),
  head: (s: string) => c("1;36", s),   // bright cyan: component names
  cmd: (s: string) => c("90", s),      // bright-black: commands being run
  alias: (s: string) => c("2;33", s),  // dim amber: alias column
};

export const sym = { ok: "✓", fail: "✗", warn: "⚠", skip: "○", run: "→", wait: "◌", info: "·" };

const NAME_W = 14;

export function section(title = ""): void {
  const t = title ? ` ${title} ` : "  ";
  const rest = Math.max(4, 62 - t.length);
  console.log(fmt.dim(`──${t}${"─".repeat(rest)}`));
}

export type RowState = "ok" | "fail" | "warn" | "skip" | "run" | "wait" | "info";
const STATE_COLOR: Record<string, (s: string) => string> = {
  ok: fmt.green, fail: fmt.red, warn: fmt.yellow, skip: fmt.dim, run: fmt.cyan, wait: fmt.dim, info: fmt.dim,
};
const STATE_SYM: Record<string, string> = {
  ok: sym.ok, fail: sym.fail, warn: sym.warn, skip: sym.skip, run: sym.run, wait: sym.wait, info: sym.info,
};

export function row(state: RowState, name: string, detail = ""): void {
  const s = (STATE_COLOR[state] ?? fmt.dim)(STATE_SYM[state] ?? "?");
  console.log(`  ${s} ${fmt.head(name.padEnd(NAME_W))} ${detail ? fmt.dim(detail) : ""}`);
}

export function cmdLine(cmd: string): void {
  console.log(`    ${fmt.cmd("$ " + cmd.slice(0, 80))}`);
}
export function outLine(text: string): void {
  const t = text.trim();
  if (t) console.log(`    ${fmt.cmd(t.slice(0, 88))}`);
}

export const msg = {
  ok: (m: string) => console.log(`  ${fmt.green(sym.ok)} ${m}`),
  fail: (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`),
  warn: (m: string) => console.log(`  ${fmt.yellow(sym.warn)} ${m}`),
  info: (m: string) => console.log(`  ${fmt.dim(sym.info)} ${m}`),
  run: (m: string) => console.log(`  ${fmt.cyan(sym.run)} ${m}`),
};

export function footer(parts: string[], ms?: number): void {
  console.log(`\n  ${parts.filter(Boolean).join(fmt.dim(" · "))}${ms !== undefined ? fmt.dim(`  ${Math.round(ms)}ms`) : ""}`);
}

// ── stdin: single locked reader (fixes double-consume crashes) ───────────────
let stdinReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
async function readLineFromStdin(): Promise<string> {
  try {
    if (!stdinReader) stdinReader = process.stdin.getReader();
    const { value, done } = await stdinReader.read();
    if (done) return "";
    const text = new TextDecoder().decode(value);
    return text.replace(/\r?\n$/, "").trim();
  } catch {
    return "";
  }
}
export function releaseStdin(): void {
  try { stdinReader?.releaseLock(); } catch {}
  stdinReader = null;
}

export const isTTY = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);

export async function askConfirm(message: string): Promise<boolean> {
  if (!isTTY()) return false;
  const r = await clack.confirm({ message, active: "yes", inactive: "no" });
  if (clack.isCancel(r)) {
    clack.cancel("cancelled");
    process.exit(0);
  }
  return r === true;
}

export interface Choice { value: string; label: string; hint?: string; selected?: boolean }

export async function askMulti(message: string, choices: Choice[]): Promise<string[]> {
  if (!isTTY()) return choices.filter((x) => x.selected).map((x) => x.value);
  const r = await clack.multiselect({
    message,
    options: choices.map((x) => ({ value: x.value, label: x.label, hint: x.hint })),
    initialValues: choices.filter((x) => x.selected).map((x) => x.value),
    required: false,
  });
  if (clack.isCancel(r)) {
    clack.cancel("cancelled");
    process.exit(0);
  }
  return r as string[];
}

// raw prompt with the shared reader (arrow keys echo but Enter is what counts)
export async function askLine(message: string, fallback = ""): Promise<string> {
  if (!isTTY()) return fallback;
  process.stdout.write(`  ${message}${fallback ? fmt.dim(` [${fallback}]`) : ""}: `);
  const answer = await readLineFromStdin();
  return answer || fallback;
}

// legacy aliases
export const error = (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`);
export const uiError = error;
export const uiOk = (m: string) => msg.ok(m);
export const uiWarn = (m: string) => msg.warn(m);
export const uiInfo = (m: string) => msg.info(m);
export function banner(title: string): string { return fmt.bold(title); }
