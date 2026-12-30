// apps/cli/src/ui.ts - compact, clean log system.
// TTY: unicode symbols + clack prompts. non-TTY: plain text, script-safe.
// Handlers print via these helpers only - no raw process dumps.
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
};

export const sym = {
  ok: "✓",
  fail: "✗",
  warn: "⚠",
  skip: "○",
  run: "→",
  wait: "◌",
  info: "·",
};

const NAME_W = 10; // aligned column for component names

// ── sections ────────────────────────────────────────────────────────────────
export function section(title = ""): void {
  const t = title ? ` ${title} ` : "  ";
  const rest = Math.max(4, 62 - t.length);
  console.log(fmt.dim(`──${t}${"─".repeat(rest)}`));
}

// ── rows ────────────────────────────────────────────────────────────────────
export type RowState = "ok" | "fail" | "warn" | "skip" | "run" | "wait" | "info";

const SYM_COLOR: Record<string, (s: string) => string> = {
  ok: fmt.green, fail: fmt.red, warn: fmt.yellow, skip: fmt.dim, run: fmt.cyan, wait: fmt.dim, info: fmt.dim,
};

export function row(state: RowState, name: string, detail = ""): void {
  const s = SYM_COLOR[state] ? SYM_COLOR[state](sym[state]) : sym[state];
  const line = `  ${s} ${name.padEnd(NAME_W)}${detail ? "  " + detail : ""}`;
  console.log(line);
}

// compact footer with counts
export function footer(parts: string[], ms?: number): void {
  const body = parts.join(fmt.dim(" · "));
  const time = ms !== undefined ? fmt.dim(` ${Math.round(ms)}ms`) : "";
  console.log(`\n  ${body}${time}`);
}

// ── messages ────────────────────────────────────────────────────────────────
export const msg = {
  ok: (m: string) => console.log(`  ${fmt.green(sym.ok)} ${m}`),
  fail: (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`),
  warn: (m: string) => console.log(`  ${fmt.yellow(sym.warn)} ${m}`),
  info: (m: string) => console.log(`  ${fmt.dim(sym.info)} ${m}`),
  run: (m: string) => console.log(`  ${fmt.cyan(sym.run)} ${m}`),
};

// ── TTY prompts (clack) with non-TTY fallbacks ──────────────────────────────
export const isTTY = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);

export async function askConfirm(message: string): Promise<boolean> {
  if (!isTTY()) return false;
  const r = await clack.confirm({ message });
  return r === true;
}

export interface Choice {
  value: string;
  label: string;
  hint?: string;
  selected?: boolean;
}

export async function askMulti(message: string, choices: Choice[]): Promise<string[]> {
  if (!isTTY()) return choices.filter((x) => x.selected).map((x) => x.value);
  const r = await clack.multiselect({
    message,
    options: choices.map((x) => ({
      value: x.value,
      label: x.label,
      hint: x.hint,
    })),
    initialValues: choices.filter((x) => x.selected).map((x) => x.value),
    required: false,
  });
  if (clack.isCancel(r)) {
    clack.cancel("cancelled");
    process.exit(0);
  }
  return r as string[];
}

// keep legacy aliases (doctor/upgrade still use fmt.*; msg.* is the new path)
export const error = (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`);
export const uiError = error;
export const uiOk = (m: string) => msg.ok(m);
export const uiWarn = (m: string) => msg.warn(m);
export const uiInfo = (m: string) => msg.info(m);
export function banner(title: string): string {
  return fmt.bold(title);
}
