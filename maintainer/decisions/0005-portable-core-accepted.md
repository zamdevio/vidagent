# Decision 0005 — Portable core accepted (Bun engine + win32 edition split)

**Date:** 2026-12-29 · **Status:** accepted · **Supersedes:** the "proposed" status of phase 007

## Context
vidagent was Windows-only PowerShell with the repo living in `Documents\` on the Windows
side. Need: cross-platform reach (Linux/WSL/macOS) + a dedicated CLI, without abandoning
the battle-tested win32 flows.

## Decision
- **Canonical repo:** `~/Tools/vidagent` (WSL). The `Documents\vidagent` working copy was
  archived to `~/Tools/vidagent-win-backup-20261229.zip` and removed (live OpenCode config
  lives at `%USERPROFILE%\.config\opencode\opencode.json`, outside the repo, unaffected).
- **Monorepo (ocproxy-shaped):** `apps/cli` (Bun engine), `apps/web` (dashboard, stage 3),
  `packages/manifest` (cross-platform contract).
- **win32 edition:** the entire PowerShell bundle moved to `platforms/win32/` self-contained
  (its internal `$ROOT` math still resolves: `platforms/win32/config/components.psd1`).
  It stays functional as the win32 edition; engine parity retires it (stage 4).
- **Manifest:** `packages/manifest/components.json` is canonical going forward; the psd1 is
  a transition mirror. `_meta.platforms` gates kinds per OS.

## Consequences
- One repo on the machine (`~/Tools/vidagent`); Windows entrypoints (.bat) return as
  installed artifacts from the repo when the win32 edition is re-provisioned
- TS/Bun rationale: same language as ocproxy, single-binary compile, `bun test`, and the
  dashboard GUI becomes cross-platform (no WinForms dependency outside win32)
- Phase 007 status: proposed → **in progress** (stage 1 scaffold landed)
- Stale-VERSION quirk during transition: the win32 `upgrade.ps1` `$ROOT` now resolves to
  `platforms/win32` — its self-sync writes there; the Bun core owns repo-root releases
  (stage 2 replaces the PS self-upgrade path)
