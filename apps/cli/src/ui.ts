// apps/cli/src/ui.ts - compact, clean log system with hierarchy.
// TTY: unicode symbols + clack prompts. non-TTY: plain, script-safe.
// Hierarchy: cyan component name > dim command lines > gray detail.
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
  // log hierarchy colors
  head: (s: string) => c("1;36", s),   // bright cyan: component names
  cmd: (s: string) => c("90", s),      // bright-black: commands being run
  detail: (s: string) => c("90", s),   // detail/notes
};

export const sym = {
  ok: "✓", fail: "✗", warn: "⚠", skip: "○", run: "→", wait: "◌", info: "·",
};

const NAME_W = 14;

// ── sections ────────────────────────────────────────────────────────────────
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

// command line shown while executing (dim, truncated)
export function cmdLine(cmd: string): void {
  console.log(`    ${fmt.cmd("$ " + cmd.slice(0, 80))}`);
}

// output line from a running command (dim, last-meaningful only)
export function outLine(text: string): void {
  const t = text.trim();
  if (!t) return;
  console.log(`    ${fmt.cmd(t.slice(0, 88))}`);
}

// ── messages ────────────────────────────────────────────────────────────────
export const msg = {
  ok: (m: string) => console.log(`  ${fmt.green(sym.ok)} ${m}`),
  fail: (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`),
  warn: (m: string) => console.log(`  ${fmt.yellow(sym.warn)} ${m}`),
  info: (m: string) => console.log(`  ${fmt.dim(sym.info)} ${m}`),
  run: (m: string) => console.log(`  ${fmt.cyan(sym.run)} ${m}`),
};

// compact footer with counts
export function footer(parts: string[], ms?: number): void {
  console.log(`\n  ${parts.filter(Boolean).join(fmt.dim(" · "))}${ms !== undefined ? fmt.dim(`  ${Math.round(ms)}ms`) : ""}`);
}

// ── TTY prompts (clack) with non-TTY fallbacks ──────────────────────────────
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

// legacy aliases (older imports)
export const error = (m: string) => console.log(`  ${fmt.red(sym.fail)} ${m}`);
export const uiError = error;
export const uiOk = (m: string) => msg.ok(m);
export const uiWarn = (m: string) => msg.warn(m);
export const uiInfo = (m: string) => msg.info(m);
export function banner(title: string): string {
  return fmt.bold(title);
}
