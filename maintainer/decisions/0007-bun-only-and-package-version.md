# Decision 0007 — Bun-only workspace; version lives in apps/cli/package.json

**Date:** 2026-12-30 · **Status:** accepted

## Context
pnpm run auto-generated pnpm-workspace.yaml from the bun-style "workspaces" field —
two package managers would fight over node_modules. Separately, the root VERSION file
duplicated apps/cli/package.json version (self-upgrade wrote one, pipeline read both).

## Decision
1. **Bun-only.** bun.lock is the lockfile; no pnpm/yarn files in the repo. The workspace
   is dev ergonomics only — shipped artifacts are the compiled binary (bun build
   --compile) and the npm package.
2. **Version source = apps/cli/package.json.** Root VERSION retired. upgrade.ts rewrites
   the package version on apply; release pipeline verifies tag == package version
   (ocproxy sync.mjs model).
3. Shared behavior lives in **packages/core** (@vidagent/core) — one control layer that
   apps/cli and apps/web both call; handlers return Result objects, never print.

## Consequences
- `pnpm run` in this repo is meaningless; use `bun run` (scripts: cli, check, test,
  manifest:gen, manifest:check)
- The win32 edition's upgrade.ps1 still writes root VERSION until stage-4 parity —
  it's self-contained in platforms/win32 and is updated by the next win32 pass
- VERSION-based self-upgrade on the portable CLI is replaced by package-version reads
