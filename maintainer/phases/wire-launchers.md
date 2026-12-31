# Phase — wire hardening + zero-write launchers

**Status: implemented (2026-12-31); verify on Windows before v1.0.4 tag**

## Why
Live testing showed three failure modes that hurt strangers too:
1. Re-running `wire` rotated tokens, silently breaking already-open terminals/daemons.
2. Claude Code gateway discovery drops non-Anthropic model ids from `/model`; a stale
   `modelPicker` or `ANTHROPIC_MODEL` in `~/.claude/settings.json` overrides managed env.
3. Codex's managed app-server daemon caches its token + model catalog at startup; open
   TUIs kept bundled GPT models / stale tokens even after config was fixed.

## What `vidagent wire` does now
- **Tokens:** existing token -> `ocproxy token update --providers ...` in place (secret
  unchanged, open sessions stay valid). `--rotate` forces remove + re-mint; new tokens still
  rotate.
- **Claude:** managed env (`/anthropic`, token, discovery flag) + generates `modelPicker`
  from the token's `/v1/models` into `~/.claude/settings.json` via a backup-and-merge
  (deduped backups under `~/.config/vidagent/backups/`). Removes conflicting provider env
  keys; preserves theme/statusline/other env. Default model is kept if still in the
  catalog, else replaced by the first catalog model.
- **Codex:** managed catalog (primary upstream only; FreeAI is chat-only and 404s on
  `/v1/responses`), `model_catalog_json` root key before tables, drops stale
  `model_reasoning_effort = "none"` (Venice requires reasoning enabled), catalog entries
  declare low/medium/high reasoning levels, and the managed app-server daemon is restarted
  with the fresh token/catalog when running.
- Multi-upstream tokens: `--upstream=Venice,FreeAI` (comma-separated or repeated).

## What `vidagent claude` / `vidagent codex` do
- Zero writes to user config files. Both refresh the catalog from ocproxy at launch.
- `vidagent claude` writes `~/.config/vidagent/claude-session-settings.json` (env +
  modelPicker) and runs `claude --settings <file> ...` (verified: `--settings` overrides
  user settings env). Passes args through.
- `vidagent codex` runs `codex -c model_provider=... -c model=... -c model_catalog_json=...
  -c model_providers.ocproxy.* ...` with `OCPROXY_API_KEY` from managed env (verified with
  an empty CODEX_HOME: 154-model catalog loads).
- Persistent `wire` remains for Studio chat / bare CLI usage.

## Verification receipt
- Claude: generated modelPicker has 154 models (Venice 147 + FreeAI 7); `claude -p` PONG
  with both Venice default and FreeAI `auto/coding:free`; `/anthropic/v1/messages` base URL
  confirmed.
- Codex: catalog 147 Venice models; `codex exec` PONG direct + via launcher; daemon env
  token matches env.sh after wire; stale daemon token reproduced 401 before fix.
- FreeAI caveat: `/v1/chat/completions` and `/anthropic/v1/messages` work; `/v1/responses`
  returns 404 HTML — needs ocproxy Responses→chat translation for Codex+FreeAI later.

## Cross-note after turnkey-setup R1–R4
`wire claude|codex` now also ensures the agent CLI, runs `cuthol setup --agent ...`,
seeds the vidagent playbook skill, and registers agentcut/kinocut(+yabbe) MCP entries
(Claude via `claude mcp add --scope user`, Codex via marked TOML block). `vidagent
claude|codex` launchers stay **zero-write** to `~/.claude` / `~/.codex` (managed
session settings / `-c` overrides only). `install` gates OpenCode config writes on
OpenCode being selected/present and accepts `--agents opencode|claude|codex`.
