# ocproxy guide — one local port for every upstream

[ocproxy](https://theocproxy.pages.dev) ([GitHub](https://github.com/zamdevio/ocproxy),
npm: `@zamdevio/ocproxy`) is a **local proxy hub**: your AI clients talk to one local
endpoint (`http://127.0.0.1:7410/v1`), and ocproxy routes each request to whichever
upstream you configured — freeai.com, OpenCode's **free lane**, OpenCode Go/Console, or any
OpenAI/Anthropic/Gemini-compatible provider.

## Why you'd want it (and when you don't)

| Setup | How it works | For you if… |
|---|---|---|
| **Direct** (default in vidagent) | OpenCode provider → your provider URL + API key | you only use OpenCode |
| **Through ocproxy** | OpenCode / Claude Code / Codex → ocproxy → upstreams | you want **multiple clients** on the same lane, token rotation, the dashboard, or the free lane in clients that don't support it natively |

vidagent works fully without ocproxy. Tick it in setup only for the multi-client story.

## Install (what setup does)

- Release binary via `install.ps1 -Yes` (no Bun needed) → `%LOCALAPPDATA%\ocproxy`, added to PATH
- Fallback: `npm install -g @zamdevio/ocproxy` (needs Bun 1.1+)
- Then: `ocproxy service start` (default port **7410**) and `ocproxy doctor`

## Setup auto-wiring (when you tick ocproxy + paste a freeai key)

```powershell
# upstream = your freeai.com key
ocproxy upstream add freeai --type openai --base-url https://freeai.com/v1 --api-key <KEY>
# client token for OpenCode (vidagent generates the secret and wires OpenCode to it)
vidagent wire claude   # or: wire codex — mints the client token + wires the driver
```

Result: OpenCode's provider becomes `http://127.0.0.1:7410/v1` with the generated client
key — requests flow OpenCode → ocproxy → freeai.com.

## Add the OpenCode free lane

The free-lane upstream needs your OpenCode API key (from OpenCode's free-lane login):

```powershell
ocproxy upstream add go --type opencode-go --api-key oc_sk_...
```

Then any client with a token allowing `--upstream go` can use the free models —
including Claude Code or Codex, which normally can't touch the free lane.

## Other clients (Claude Code / Codex)

Mint a client token, then point the client at ocproxy:

```bash
vidagent wire claude   # mints claude-studio token + writes ANTHROPIC_* env + /model discovery
vidagent wire codex    # mints codex-studio token + wires ~/.codex/config.toml + /model catalog
# multiple providers on one token (comma-separated, order = default model first):
vidagent wire codex --upstream=Venice,FreeAI
vidagent wire claude --upstream=Venice,FreeAI
# manual equivalent: ocproxy token add <name> --providers <upstream> --json
# client base URL: http://127.0.0.1:7410/v1  (API key = the client token secret)
```

ocproxy 0.5.0 translates formats end-to-end (OpenAI chat, Anthropic messages, Gemini),
so any driver works with any upstream — there is no `--protocol` flag to set. `wire codex`
also picks a valid model from the chosen upstream (e.g. `Venice/gemini-4-carbon`) and writes
it into `~/.codex/config.toml` alongside the ocproxy provider.

### `/model` uses the ocproxy catalog

Both CLIs get their `/model` picker from the ocproxy catalog of the token's upstream — no
manual model list to maintain:

- **Claude Code** — `wire claude` points `ANTHROPIC_BASE_URL` at
  `http://127.0.0.1:7410/anthropic` and sets
  `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`. At startup Claude Code fetches
  `GET /v1/models` from ocproxy and lists every model the token can use.
  If `~/.claude/settings.json` contains a hand-written `modelPicker` with
  `"replaceBuiltInOptions": true`, it hides the discovered list — delete that `modelPicker`
  block to let gateway discovery drive `/model`.
- **Codex** — `wire codex` fetches the same `/v1/models` list and writes a Codex-format
  catalog to vidagent's managed dir (`~/.config/vidagent/codex-models.json`; `%APPDATA%\vidagent`
  on Windows, `~/Library/Application Support/vidagent` on macOS). One root key in
  `~/.codex/config.toml` points at it: `model_catalog_json = "<abs path>"`. Slugs are
  upstream-prefixed (`Venice/gemini-4-carbon`) so ocproxy routes them unambiguously.
  Re-run `vidagent wire codex` after you add/refresh models in ocproxy to regenerate it.

vidagent's MCP servers stay wired to **OpenCode** regardless — but you can register the
same MCP config in Claude Code / Codex (`~/.claude.json` / `~/.codex/config.toml`) if you
want the editing tools there too.

## Dashboard + pairing (launcher button 6)

`vidagent ocproxy` button: starts the service, runs `ocproxy pair start`, opens the
**local** pairing link in your browser (fallback dialog with copy/open if it doesn't).
From the dashboard: add/edit upstreams, mint tokens, inspect live requests, try a model.

Pairing facts the scripts respect:

- `pair start` (or `pair rotate`) emits a link containing `?pair=ocpair_...` — that **is**
  the session token. Without it the dashboard stays locked. Links work once and expire in
  ~5 minutes; just re-run button 6 for a fresh one.
- If Tailscale is detected you'll also get a **tailnet** link (for your phone/other
  devices) — the scripts print it as a secondary option and open the local one.
- `pair rotate` / `pair logout` (= revoke all sessions) invalidate old links/sessions.

## The agentcut Studio chat, powered by your free lane (optional component)

The Studio's chat box only drives `claude` / `codex` CLIs — OpenCode edits projects via
the agentcut **MCP** instead (talk in OpenCode, watch the Studio timeline). To get the
"chat right inside the Studio" experience with your free lane, tick
**"Claude Code CLI driver"** in setup. It:

1. installs the Claude Code CLI (free install — vidagent never touches Anthropic billing)
2. mints an ocproxy client token: `ocproxy token add claude-studio --providers go --json`
3. writes the driver env into the managed store and activates it cross-shell

Restart terminals → agentcut Studio detects `claude` → its chat drives edits **through
your OpenCode free lane via ocproxy**. Requires the `go` upstream (free-lane key from
OpenCode auth).

## Which Studio driver? (claude vs codex)

agentcut's Studio chat drives `claude` or `codex` CLIs. vidagent wires either to ocproxy:

| Driver | Wire format | Pick it when… | Setup writes |
|---|---|---|---|
| **Claude Code CLI** | anthropic | your upstream lane is anthropic-style, or you just prefer claude UX | `ANTHROPIC_BASE_URL` + `ANTHROPIC_AUTH_TOKEN` env vars |
| **Codex CLI** | openai | your lane is **freeai.com / openai-compatible**, or you just prefer codex UX | `~/.codex/config.toml` + `OCPROXY_API_KEY` env |

Both drivers work with any upstream through ocproxy 0.5.0 translation (anthropic ↔ openai
↔ gemini), so pick by workflow preference rather than upstream format. Both are free
installs; `vidagent doctor` checks the driver env and config it wrote.

## Upgrades

```powershell
ocproxy upgrade          # check
ocproxy upgrade --apply  # install newer release + restart the running service
```

Launcher button 10 (`Update tools`) runs this automatically and skips tools that are
already current.

## Uninstall

Launcher button 8 → tick "ocproxy": stops the service, removes `%APPDATA%\ocproxy`,
`%LOCALAPPDATA%\ocproxy` (binary + dashboard files), and the npm package if present.

## Ports (no hacks)

Default port is **7410**. If it's busy (another process holds it), vidagent detects the
failed startup and moves ocproxy to the first free port **7410–7419 using the official
`ocproxy config set port <n>`** — then restarts the service. Nothing is killed, nothing is
forced. The chosen port is what OpenCode gets wired to, so everything stays consistent.

## Troubleshooting

- Port busy: handled automatically (free port found + `config set port`). Manual: pick a
  port yourself with `ocproxy config set port 7411`, then `ocproxy service start`.
- Proxy "exited during startup": check `%LOCALAPPDATA%\ocproxy\logs\proxy.log` — usually
  the port (handled above) or a broken upstream.
- Pair link expired (5 min): re-run launcher button 6.
- Config/secrets: `%APPDATA%\ocproxy` (`config.json`, `secrets.json`) — secrets never
  leave the machine.
- Doctor: `ocproxy doctor` checks environment, dirs, cloudflared/Tailscale presence.
