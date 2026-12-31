# Phase — ocproxy native format translation

**Status: implemented in ocproxy 0.5.0 + vidagent; awaiting WSL/Windows validation before v1.0.4 tag**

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
1. WSL + Windows native validation: `install.ps1`, `vidagent install --yes`,
   `vidagent doctor`, and the claude/codex `/model` pickers against the ocproxy catalog
2. Confirm the release pipeline end-to-end on the `v1.0.4` tag, then move this phase to
   `maintainer/shipped/v1.0.4.md`

## Original plan (kept for reference)
1. `ocproxy upgrade --apply` on test machine
2. Re-run driver setup (claude + codex) against BOTH upstreams (`go`, `freeai`)
3. Drop `--protocol` on token add (feature-detect first)
4. Simplify docs/ocproxy.md driver matrix
5. Bump vidagent VERSION, tag, let the pipeline ship it

## Live receipt (2026-12-31, ocproxy 0.5.0 on 127.0.0.1:7410)
- Claude Code CLI: `claude -p "Reply with exactly: PONG"` -> `PONG`
- Codex CLI (`codex-cli 0.180.0`): `codex exec` -> `PONG` via `wire codex --upstream=Venice`
  (`model = "Venice/gemini-4-carbon"` + generated `model_catalog_json`); no metadata warning.
- Codex driver fixes: root TOML keys before first table, old misplacement repair, valid
  upstream model selection, no `wire_api = "chat"`.
- `/model` catalogs: Claude Code uses `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`
  (`GET /v1/models`); Codex uses managed `codex-models.json` via `model_catalog_json`.
- Before tagging: validate on WSL and Windows native (install.ps1 + `vidagent install/doctor`,
  codex/claude `/model` pickers) and confirm release pipeline on the tag.
