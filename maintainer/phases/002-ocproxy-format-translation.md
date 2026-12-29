# Phase 002 — ocproxy native format translation

**Status:** in-progress · translation SHIPPED in ocproxy (dc30aed..edabf6a), vidagent side pending
**Owner:** vidagent + ocproxy

## Smoke receipt (2026-12-29, dev build `pnpm cli:build`, isolated OCPROXY_HOME + port 7491)
- Full CLI suite: **468 pass / 0 fail** (incl. upstream control + translation units)
- Mock openai upstream (`openai:passed` via `upstream set --formats`) + client token **without `--protocol`** (optional confirmed)
- **Mode 1 native:** POST `/openai/v1/chat/completions` → routed, auth rewritten to upstream key ✅
- **Mode 2 IR conversion:** POST `/anthropic/v1/messages` → mock received openai-shaped
  `messages`+`max_tokens`+`model`; response encoded back to anthropic wire (`type:"message"`, `stop_reason`) ✅
- **Gemini wire:** POST `/gemini/...:generateContent` → gemini-shaped response (`candidates[].parts`, `usageMetadata`) ✅
- **`upstream probe mock1 --format openai`** → `passed` (HTTP 200, 1-token call), format earned ✅

## Findings for ocproxy
1. `upstream add --formats "openai:passed"` stores `openai:untested` — only `upstream set --formats` honors the probe value (help text also omits `--formats`)
2. **Gemini route auth: only `Authorization: Bearer` accepted** — real Gemini clients use
   `x-goog-api-key` / `?key=`; both rejected with "Invalid or missing token" (compat gap for real gemini SDKs)

## Remaining for vidagent (this repo)
1. Windows smoke: claude/codex drivers cross-matrix against `go` + `freeai` upstreams (env-wired, Studio chat)
2. Then: drop `--protocol` from driver wiring if probe-less inheritance is stable, simplify docs matrix
3. Tag v1.0.4 when drivers verified

## Original plan (kept for reference)

## Context
ocproxy's upcoming release adds stable end-to-end client-format translation: Claude Code CLI
or Codex can both speak **anthropic OR openai** formats regardless of the upstream. Today
vidagent wires drivers with `--protocol anthropic|openai` client tokens matched to the
upstream style.

## Plan (when the release lands)
1. `ocproxy upgrade --apply` (button 11 already runs it) on test machine
2. Re-run driver setup (claude + codex) against BOTH upstreams (`go`, `freeai`) — cross-matrix:
   - claude driver → openai upstream
   - codex driver → anthropic-style upstream
3. If translation is automatic, stop passing `--protocol` on token add entirely
   (feature-detect first: if `ocproxy help token` no longer advertises protocol, drop it)
4. Simplify docs/ocproxy.md driver matrix to "any driver, any upstream"
5. Bump vidagent VERSION, tag, let the pipeline ship it — installs self-upgrade

## Acceptance
- Both drivers open agentcut Studio chat through either upstream
- No `--protocol` flag needed anywhere
- Existing installs upgrade via button 12 with zero manual rewiring
