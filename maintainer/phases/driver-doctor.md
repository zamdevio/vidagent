# Phase 004 — Doctor: driver wiring validity

**Status:** planned

## Problem
`doctor.ps1` verifies tools exist but not whether the Studio **drivers are correctly wired**:
env vars set? ocproxy token alive? upstream reachable? codex config.toml sane?

## Plan
Add a "drivers" section to doctor.ps1:
1. `claude`: `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` present at User scope → probe the
   URL (HTTP HEAD) → report token-less failure distinctly
2. `codex`: `~/.codex/config.toml` exists → parse `base_url` + `env_key` → env var present → probe
3. ocproxy: `service status` → `upstream list` (is `go`/`freeai` present + enabled) →
   `token list` (do the tokens vidagent minted still exist?)
4. agentcut: workspace exists? bridge reachable?
5. Summary table with [ok]/[warn]/[fail] + fix hints (which setup component re-runs what)

## Acceptance
- After doctor, a user knows exactly which single button fixes any broken wiring
