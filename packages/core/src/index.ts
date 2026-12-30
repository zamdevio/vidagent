// packages/core - shared behavior for apps/cli and apps/web.
// One control layer, two surfaces: the CLI renders Result objects as text/ui;
// the dashboard renders them as JSON/HTTP responses. Handlers never print.
import { z } from "zod";

// ── envelope (ocproxy-style) ────────────────────────────────────────────────
export interface Envelope<T = unknown> {
  ok: boolean;
  kind: string;            // e.g. "install.plan", "doctor.report"
  data: T | null;
  issues: string[];
  meta: { command: string; version: string; durationMs: number };
}

export function envelope<T>(kind: string, command: string, version: string, t0: number): Envelope<T> {
  return { ok: true, kind, data: null, issues: [], meta: { command, version, durationMs: 0 } };
}

export function seal<T>(env: Envelope<T>, data: T, durationMs: number, issues: string[] = []): Envelope<T> {
  return { ...env, data, issues, meta: { ...env.meta, durationMs } };
}

// ── shared input schemas (CLI flags and web forms validate the same way) ────
export const InstallInput = z.object({
  ids: z.array(z.string()).default([]),
  yes: z.boolean().default(false),
  force: z.boolean().default(false),
});
export type InstallInput = z.infer<typeof InstallInput>;

export const UninstallInput = z.object({
  ids: z.array(z.string()).default([]),
  yes: z.boolean().default(false),
});
export type UninstallInput = z.infer<typeof UninstallInput>;

// ── controls: pure handlers returning Result data (no side effects on stdout) ──
export interface ControlContext {
  platform: string;
  version: string;
  cwd: string;
}

export type ControlResult<T> =
  | { ok: true; kind: string; data: T }
  | { ok: false; kind: string; errors: string[] };

export function ok<T>(kind: string, data: T): ControlResult<T> {
  return { ok: true, kind, data };
}
export function fail(kind: string, errors: string[]): ControlResult<never> {
  return { ok: false, kind, errors };
}
