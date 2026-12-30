# Decision 0008 — Install plan UX + global install story

**Date:** 2026-12-30 · **Status:** accepted

## Plan vs install
No separate `plan` verb. `vidagent install` carries planning (single surface):
- non-TTY / default → print plan (safe, scriptable)
- TTY without --yes → interactive y/N confirm on the plan
- `--yes` → apply, `--dry-run` → force print, `--json` → machine envelope
  (`install.plan`, consumed by apps/web + scripts via packages/core)

## Global install (parity with ocproxy's `pnpm add -g .`)
- Dev/this-PC: `cd apps/cli && npm install -g .` — works with the bin field
  (shebang `#!/usr/bin/env bun`), shim lands on PATH, verified live
- Iteration: `bun link`
- End users (releases): compiled binaries via install.sh/ps1 (phase 008) —
  bun has no `add -g <path>`, so npm-from-dir or compile are the real paths
- pnpm not required anywhere in vidagent (bun-only workspace, decision 0007)

## win32 bundle dropped
platforms/win32 removed: the portable CLI is the edition. Any still-useful win32
knowledge lives in maintainer/systems/windows-quirks.md; the shell-toolbox patterns
(register, NSIS) are re-derivable from receipts if a win32 CLI target is ever wanted.
