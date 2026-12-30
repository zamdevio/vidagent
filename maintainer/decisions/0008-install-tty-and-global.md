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

## Amendment (2026-12-30, same day)
- `--json` dropped from install: the plan is ALWAYS printed (health-annotated), then
  TTY confirm, then apply; --yes skips the confirm. Machine plans can be re-derived
  from packages/core later if the dashboard needs them.
- **Smart install:** every step is probed before apply - healthy -> [skip],
  present-but-broken -> [recover] (reinstall), absent -> [install]; --force reworks all.
  (Ensure-Tool parity; no duplicate work on stable builds.)
- **Global install:** `bun link` from apps/cli (shim at ~/.bun/bin) is the dev-global.
  The earlier `npm install -g .` experiment was removed - its shim shadowed the bun-link
  one and went stale (npm copies on install; bun link symlinks, so edits are live).
  pnpm is not used anywhere (decision 0007).
