# Phase — ocproxy native format translation

**Status: smoke-tested, ocproxy-side fixes pending (A–D in ocproxy translation-hardening.md)**

## Smoke receipt #2 (2026-12-30, dev build, isolated home @ 7491, mock gemini+anthropic upstreams)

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

### Bugs found (request side) — tracked in ocproxy translation-hardening.md
- **A: encode(gemini) drops `contents`.** Mode 2 requests into gemini upstreams arrive with
  `body_keys:["model"], contents:null` — all user text lost
- **B: decode(gemini) doesn't lift `model` from the URL path into the IR.**
- **C: gemini route auth accepts only `Authorization: Bearer`.**
- **D: `stream:true` ignored on converted routes.**

### Also verified
- 468/468 CLI unit tests; `upstream probe` earns formats via real 1-token call (both mock types)
- token add WITHOUT `--protocol` works (protocol optional = inheritance confirmed)
- `--type gemini` is invalid: valid upstream types are `google|openai|anthropic|...`
- `upstream add --formats "x:passed"` silently stores `x:untested` — only `set --formats` honors it

## Root cause of smoke failures (2026-12-30)
The running ocproxy **service** is the release binary (v0.4.0) — the translation code
lives in the dev build but `ocproxy service start` runs the system-installed release.
To test the dev build directly: `cd ~/Tools/ocproxy && bun apps/cli/dist/cli.js serve --port 7492`.
Or release the new version so `ocproxy upgrade --apply` deploys it system-wide.

## Wire verification (2026-12-30)
- `vidagent wire claude --yes` → minted claude-studio token through the real hub (opencode-free)
- `vidagent wire codex --yes` → minted codex-studio token
- Both tokens visible in `ocproxy token list` (hash-stored, prefixes confirmed)
- Managed env store at `~/.config/vidagent/config.json` (managedEnv section) holds both
  OCPROXY_API_KEY + ANTHROPIC_BASE_URL/AUTH_TOKEN
- codex config.toml: appended-with-marker (idempotent), never clobbers user content
- env merge: wiring codex preserves claude's vars and vice versa

## Remaining for vidagent (this repo)
1. Re-smoke after ocproxy fixes A-D (same harness)
2. Windows cross-matrix: claude/codex drivers (Studio chat) vs `go` + `freeai`
3. Drop `--protocol` from driver wiring once inheritance is stable; simplify docs matrix
4. Tag v1.0.4

## Original plan (kept for reference)
1. `ocproxy upgrade --apply` on test machine
2. Re-run driver setup (claude + codex) against BOTH upstreams (`go`, `freeai`)
3. Drop `--protocol` on token add (feature-detect first)
4. Simplify docs/ocproxy.md driver matrix
5. Bump vidagent VERSION, tag, let the pipeline ship it
