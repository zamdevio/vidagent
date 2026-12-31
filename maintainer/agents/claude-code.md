# Claude Code CLI (agentcut Studio driver) — maintainer notes

## Facts
- npm: `@anthropic-ai/claude-code` — **free install**, no subscription required to install
- agentcut Studio detects `claude` on PATH and drives it as its editing agent

## Free-lane wiring (what vidagent's `claudedriver` component does)
1. ocproxy client token: `ocproxy token add claude-studio --providers <upstream> --json`
   (no `--protocol` — ocproxy 0.5.0 translates formats per request); `wire claude` defaults
   to the first enabled upstream, e.g. `opencode-free` / `opencode-go`
2. User-scope env vars:
   - `ANTHROPIC_BASE_URL=http://127.0.0.1:<ocproxy port>/anthropic`
   - `ANTHROPIC_AUTH_TOKEN=<secret>`
   - `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1` — Claude Code fetches
     `GET /v1/models` from ocproxy at startup and populates `/model` with the token's
     catalog (verified 2.1.357: request goes to `GET /v1/models?limit=1000`).
3. **`/model` picker:** Claude Code gateway discovery drops non-Anthropic model ids;
   `wire claude` therefore merges a generated `modelPicker` (all token models) into
   `~/.claude/settings.json` using a backup-and-merge (backups in
   `~/.config/vidagent/backups/`, deduped). It also strips conflicting `ANTHROPIC_*`
   env overrides from that file while keeping theme/statusline/other env.
   `vidagent claude` writes a separate session settings file (zero-write launcher).
4. With these env vars set, Claude Code skips its OAuth login and talks to ocproxy —
   Anthropic wire format in, free-lane upstream out.
5. **Skills + MCP (R1–R4):** `wire claude` / `install` ensure the CLI + `~/.claude`,
   run `cuthol setup --agent claude-code --apply` (cuthol MCP entry + 10 cuthol skills),
   seed the vidagent playbook skill in `~/.claude/skills/vidagent/` (marker
   `.vidagent-skill.json`), and register `agentcut`, `kinocut` (+ `yabbe` if installed)
   with `claude mcp add --scope user ...` (idempotent; compares `~/.claude.json`
   `mcpServers`; backs up before changes). cuthol owns the `cuthol` entry — vidagent
   never double-writes it. Verified live with Claude Code 2.1.357: `claude mcp list`
   shows browse/cuthol/agentcut/kinocut/yabbe; doctor shows 10 cuthol + playbook.

## Quirks
- Env vars are User-scope → **new terminals only**; running terminals keep old env
- If Anthropic ever changes the CLI's auth env names, check `claude --help` / docs and update
  the component (feature-detect nothing here — it's plain env)
- Uninstall: npm uninstall + `SetEnvironmentVariable(..., $null, 'User')` for both vars
