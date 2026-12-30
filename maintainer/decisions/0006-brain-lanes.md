# Decision 0006 — Brain lanes: OpenCode (A) vs ocproxy (B)

**Date:** 2026-12-30 · **Status:** accepted

## Context
vidagent wires the MCP editing servers, but the servers don't think — an **AI agent client**
drives them. Two free ways to get that brain, and users were confused about which they need:

- **OpenCode CLI** has the free-lane built in, plus native opencode-go support. MCPs are
  wired to it directly. One install, zero extra moving parts.
- **ocproxy** is a local hub: the free-lane is an opt-in **built-in upstream**
  (`opencode-free`, second-class by product rule — present but disabled until opted in,
  never a default; verified in ocproxy `packages/core/src/config.ts`), `opencode-go` is a
  first-class upstream type, and client tokens translate lanes to **Claude Code / Codex**
  (anthropic/openai protocols) — clients that otherwise can't touch those lanes at all.

## Decision
Two **brain lanes**, documented as a choice, exactly one required:

| | Lane A — OpenCode | Lane B — ocproxy hub |
|---|---|---|
| Free-lane | built-in | built-in `opencode-free` upstream, opt-in |
| opencode-go | native | `--type opencode-go` upstream |
| Other providers | via OpenCode providers | any openai/anthropic/gemini upstream |
| Feeds | OpenCode (TUI/Web/Desktop) | OpenCode **and** Claude Code / Codex |
| Extra moving parts | none | one local service (port 7410) |
| MCP wiring | direct | direct (same servers, same config) |

- `opencode` moves from core → **optional**, first position, `default: true` (lane A).
- `ocproxy` stays optional, labeled lane B.
- Drivers (claudedriver/codexdriver) are lane-B companions — they exist to feed
  non-OpenCode clients and only make sense with ocproxy.
- Users who want zero-cost testing: lane A (free-lane is built into OpenCode itself).
- Users who want $10 opencode-go shared across OpenCode + Claude + Codex: lane B.
- Users can run **both** (OpenCode direct + ocproxy for the other clients) — lanes are
  not exclusive; exactly one is *required*.

## Consequences
- Installer planner treats `opencode` and `ocproxy` kinds as peers (both scripted installs)
- Doctor must verify "at least one lane present" — neither lane alone is an error
- win32 edition unchanged (it already had this shape)
- Docs lead with the lane table; "which brain?" is the first question answered
