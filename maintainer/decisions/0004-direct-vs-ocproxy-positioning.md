# Decision 0004 — Direct lane first, ocproxy optional

**Date:** 2026-12-28 · **Status:** accepted

## Context
Two ways to feed OpenCode a model: point it directly at a provider (freeai.com direct URL +
key), or route through ocproxy (local hub: multi-upstream, client tokens, dashboard,
multi-client support for Claude Code/Codex drivers).

## Decision
- Default lane = **direct provider URL** (simplest path for OpenCode-only users)
- ocproxy = optional component; when ticked, setup installs it, starts the service, and
  best-effort auto-wires (freeai upstream + client token + OpenCode provider at 7410/v1)
- Driver components (claude/codex) exist **for agentcut Studio**, which only supports those
  CLIs — recommendation: codex for openai-compatible lanes, claude for anthropic-style

## Consequences
- New users get a working brain without learning what a proxy is
- Power users (multi-client, token policies, dashboard) opt into ocproxy explicitly
- ocproxy's upcoming native format translation will collapse the driver matrix (phase 002)
- docs/ocproxy.md is the canonical guide; the setup provider prompt accepts either lane
