# Claude Code CLI (agentcut Studio driver) — maintainer notes

## Facts
- npm: `@anthropic-ai/claude-code` — **free install**, no subscription required to install
- agentcut Studio detects `claude` on PATH and drives it as its editing agent

## Free-lane wiring (what vidagent's `claudedriver` component does)
1. ocproxy client token: `ocproxy token add claude-studio <secret> --upstream go --protocol anthropic`
   (`go` = the OpenCode free-lane upstream; needs `oc_sk_...` key from OpenCode's free-lane auth)
2. User-scope env vars:
   - `ANTHROPIC_BASE_URL=http://127.0.0.1:<ocproxy port>`
   - `ANTHROPIC_AUTH_TOKEN=<secret>`
3. With both env vars set, Claude Code skips its OAuth login and talks to ocproxy —
   Anthropic wire format in, free-lane upstream out

## Quirks
- Env vars are User-scope → **new terminals only**; running terminals keep old env
- If Anthropic ever changes the CLI's auth env names, check `claude --help` / docs and update
  the component (feature-detect nothing here — it's plain env)
- Uninstall: npm uninstall + `SetEnvironmentVariable(..., $null, 'User')` for both vars
