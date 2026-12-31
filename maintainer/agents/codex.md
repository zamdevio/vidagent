# Codex CLI (agentcut Studio driver) — maintainer notes

## Facts
- npm: `@openai/codex` — **free install**
- agentcut Studio detects `codex` on PATH as its second built-in driver

## Free-lane wiring (what `vidagent wire codex` does)
1. ocproxy client token: `ocproxy token add codex-studio --providers <upstream> --json`
   (no `--protocol` — ocproxy 0.5.0 translates formats per request)
2. `~/.codex/config.toml`: root keys are inserted **before the first `[table]`**; the marked
   provider table is appended at the end (idempotent, user tables preserved):
   ```toml
   model = "<upstream>/<first sample model>"
   model_provider = "ocproxy"

   # ...user tables stay untouched...

   # >>> vidagent ocproxy provider >>>
   [model_providers.ocproxy]
   name = "ocproxy"
   base_url = "http://127.0.0.1:<port>/v1"
   env_key = "OCPROXY_API_KEY"
   # <<< vidagent ocproxy provider <<<
   ```
3. `model_catalog_json = "<managed dir>/codex-models.json"` root key (before tables).
   `wire codex` calls the token's `GET /v1/models` and generates the Codex-native catalog
   (`{"models":[{"slug":"<upstream>/<id>",...}]}`) in vidagent's managed dir
   (`~/.config/vidagent` on Linux, `%APPDATA%\vidagent` on win32, Library on macOS),
   so `/model` lists every model of the upstream and Codex knows their metadata.
4. User-scope env: `OCPROXY_API_KEY=<secret>`

## Quirks
- TOML rule: `model` and `model_provider` are root keys. Appending them after user tables
  puts them inside the last table and codex silently ignores them. `codexMerge` inserts them
  at the top and repairs old misplacements.
- Codex 0.180+ speaks the OpenAI **Responses** API and rejects `wire_api = "chat"`. Leave
  `wire_api` at its default (`responses`); ocproxy 0.5.0 accepts `/v1/responses`.
- Codex needs a model that exists on the chosen upstream. A bare default name (e.g.
  `gpt-5-codex`) gets rejected; `wire` queries `ocproxy models --json` and writes the first
  sample model prefixed with the upstream, e.g. `Venice/gemini-4-carbon`.
- Free upstreams can return 429/usage-limit errors (`opencode-free` free cap, `opencode-go`
  monthly cap). That is an upstream quota, not a wiring failure — switch upstream with
  `vidagent wire codex --upstream=<name>`.
- `env_key` means the API key lives in the env var, not in the toml — rotate by re-running
  `vidagent wire codex` (it re-mints the token) or editing the env var.
- `/model` does not read ocproxy's `/v1/models` directly; it uses `model_catalog_json`.
  Generated entries include `apply_patch_tool_type: "freeform"` (needed so Codex exposes
  the `apply_patch` tool), `shell_type: "unified_exec"`, and 128k context defaults.
  Verified on codex-cli 0.180.0: `codex debug models` shows the full catalog (147 Venice
  models), `codex exec` returns PONG with no metadata warning, and request capture shows
  `apply_patch` in the tool list.
- Re-run `vidagent wire codex` after changing upstreams or refreshing models to regenerate
  the catalog; the catalog file is rewritten only when its content changes.
