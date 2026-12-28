# Phase 002 — ocproxy native format translation

**Status:** planned · waiting on ocproxy next release
**Owner:** vidagent + ocproxy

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
