# Phase 002 — ocproxy native format translation

**Status:** in-progress · translation shipped in ocproxy (dc30aed..edabf6a) · request bugs found, fixes pending in ocproxy
**Owner:** vidagent + ocproxy

## Smoke receipt #2 (2026-12-29, dev build, isolated home @ 7491, mock gemini+anthropic upstreams)

### Full matrix — 3 client formats x 2 upstream types (6 cells)
Every cell: response shape matched the CLIENT format correctly (choices / message / candidates).
- gemini client -> gemini upstream (native) OK
- openai client -> gemini upstream OK shape
- anthropic client -> gemini upstream OK shape
- anthropic client -> anthropic upstream (native) OK
- openai client -> anthropic upstream OK shape
- gemini client -> anthropic upstream OK shape

### Credential hygiene: PASS
Upstream mocks received ONLY upstream creds (gem-key-123 / ant-key-123). Client tokens
(TGEM123/TANT123/S3CRETSMOKE) never leaked upstream-side. Model-prefix stripping
(`mockg/m` -> `m`) works in URL and body.

### BUGS found (request side) — fix in ocproxy
- **A: encode(gemini) drops `contents`.** Mode 2 requests into gemini upstreams arrive with
  `body_keys:["model"], contents:null` — all user text lost (repro: openai or anthropic client
  -> gemini upstream). URL model is correct (`/v1beta/models/m:generateContent`). Native
  gemini client -> gemini upstream passes through untouched (Mode 1) and works.
- **B: decode(gemini) doesn't lift `model` from the URL path into the IR.** gemini client ->
  anthropic upstream produced body `model:None` (messages/contents DID carry over).
  Real anthropic upstreams would 400 on missing model.
- **C: gemini route auth accepts only `Authorization: Bearer`.** `x-goog-api-key` and
  `?key=` rejected with "Invalid or missing token" — real Gemini SDKs use those.
- **D: `stream:true` ignored on converted routes** — client got a single JSON blob, not SSE.
  SSE translation (StreamEvent union) is unverified; needs a streaming mock to bisect
  (propagate vs translate).

### Also verified
- 468/468 CLI unit tests; `upstream probe` earns formats via real 1-token call (both mock types)
- token add WITHOUT `--protocol` works (protocol optional = inheritance confirmed)
- `--type gemini` is invalid: valid upstream types are `google|openai|anthropic|...` (naming
  inconsistency: type `google` vs format `gemini`)
- `upstream add --formats "x:passed"` silently stores `x:untested` — only `set --formats` honors it

## Remaining for vidagent (this repo)
1. Re-smoke after ocproxy fixes A-D (same harness: mock gemini+anthropic upstreams)
2. Windows cross-matrix: claude/codex drivers (Studio chat) vs `go` + `freeai`
3. Drop `--protocol` from driver wiring once inheritance is stable; simplify docs matrix
4. Tag v1.0.4

## Original plan (kept for reference)
