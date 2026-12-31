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

Two ways to run the CLIs through vidagent's ocproxy hub:

```bash
# 1) zero-write launcher for a session (does not touch ~/.claude or ~/.codex)
vidagent claude [claude args...]
vidagent codex  [codex args...]

# 2) persistent wiring (needed for agentcut Studio / bare `claude` / `codex`)
vidagent wire claude --upstream=Venice,FreeAI
vidagent wire codex  --upstream=Venice,FreeAI

# re-wiring updates providers in place and keeps the existing secret valid;
# force a new secret with --rotate (open sessions then need a restart)
vidagent wire codex --upstream=Venice,FreeAI --rotate

# manual equivalent: ocproxy token add <name> --providers <upstream> --json
# client base URL: http://127.0.0.1:7410/v1  (API key = the client token secret)
# Claude Code base URL: http://127.0.0.1:7410/anthropic
```

ocproxy 0.5.0 translates formats end-to-end (OpenAI chat, Anthropic messages, Gemini),
so any driver works with any upstream — there is no `--protocol` flag to set.

### `/model` uses the ocproxy catalog

- **Claude Code** — `wire claude` writes a `modelPicker` block into
  `~/.claude/settings.json` (with a backup in `~/.config/vidagent/backups/`) generated from
  the token's `/v1/models` catalog, so `/model` lists every model the token can use.
  Gateway discovery alone is not enough: Claude Code drops non-Anthropic model ids from
  `/model` even when `/v1/models` returns them, hence the generated picker.
  It also removes conflicting `ANTHROPIC_*` env overrides from that settings file; the
  managed env store remains the single source of truth for base URL/token/discovery.
  The base URL is `http://127.0.0.1:7410/anthropic` (ocproxy's Anthropic data plane).
- **Codex** — `wire codex` generates a Codex-format catalog in vidagent's managed dir
  (`~/.config/vidagent/codex-models.json`; `%APPDATA%\vidagent` on Windows,
  `~/Library/Application Support/vidagent` on macOS) and points
  `model_catalog_json` at it from `~/.codex/config.toml` (root key, before tables).
  Slugs are upstream-prefixed (`Venice/gemini-4-carbon`).
  If the Codex app-server daemon is running, `wire codex` restarts it with the fresh
  token/catalog so an open TUI doesn't keep the old bundled GPT picker or stale token.
  **Upstream caveat:** Codex sends `/v1/responses`; FreeAI's endpoint only serves
  `/chat/completions`, so the Codex catalog lists the primary upstream (e.g. Venice) even
  when the token also allows FreeAI. FreeAI works for Claude Code and chat/completions.
- **Launchers** — `vidagent claude` uses `claude --settings <managed session file>` and
  `vidagent codex` passes `-c` overrides for provider/model/catalog; both inject the managed
  env and refresh the catalog from ocproxy, leaving user config files untouched.
  For a fresh project use `vidagent new <name>`; open the project and paste `README.md`'s prompt.

### Skills + MCP for each agent

`vidagent install` and `vidagent wire claude|codex` (for existing users) install the editing
tooling for each selected/present agent. The agent CLI is ensured first (installed on demand
with `--yes` / TTY confirm; non-TTY prints the exact install command), then its home folder,
skills, MCP entries and provider wiring are set up in that order:

| Client | Skills | MCP servers |
|---|---|---|
| OpenCode | `cuthol setup --agent opencode --apply` + vidagent playbook | OpenCode config (`mcp.servers.*`, owned by vidagent) — cuthol, agentcut, kinocut, yabbe |
| Claude Code | `cuthol setup --agent claude-code --apply` (10 cuthol skills) + vidagent playbook | cuthol via cuthol setup; agentcut + kinocut (+ yabbe) via `claude mcp add --scope user` (idempotent; `~/.claude.json` backed up) |
| Codex | `cuthol setup --agent codex --apply` + vidagent playbook | cuthol via cuthol setup; agentcut + kinocut (+ yabbe) in `~/.codex/config.toml` under the marked `[mcp_servers.*]` block |

Configs are backed up under `~/.config/vidagent/backups/` before changes; re-running is
idempotent (identical files/skip). OpenCode config is only written when OpenCode is selected
and present — lane B installs do not touch it. `vidagent doctor` shows each client's CLI,
skills state and MCP entries with fix hints.

Claude Code and Codex get the editing MCP servers and skills wired automatically (see
the table above); no manual `~/.claude.json` / `~/.codex/config.toml` edits are needed.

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

## Claude Code / Codex as direct agents (+ Studio chat)

Claude Code and Codex are first-class direct editors: `vidagent install` installs the CLI
when selected (`--lane b-claude|b-codex|b-both` or `--agents claude|codex|opencode`), runs
`cuthol setup --agent ... --apply`, installs the vidagent playbook skill, registers
agentcut/kinocut/yabbe MCP servers, and wires the ocproxy provider/catalog. agentcut
Studio's chat box can also drive the same `claude`/`codex` CLIs.

| Driver | Wire format | Pick it when… | Setup writes |
|---|---|---|---|
| **Claude Code CLI** | anthropic | you prefer claude UX; works with Venice + FreeAI | managed env + `~/.claude/settings.json` modelPicker/backup + `~/.claude.json` MCP entries + skills |
| **Codex CLI** | openai (Responses) | you prefer codex UX; needs a Responses-capable upstream (Venice) | `~/.codex/config.toml` root keys/pointers + marked MCP block + managed catalog + `OCPROXY_API_KEY` env + skills |

Both drivers work with ocproxy-translated formats (anthropic ↔ openai ↔ gemini), but
Codex's `/v1/responses` wire needs an upstream that implements it; chat-only upstreams like
FreeAI are filtered out of the Codex catalog until ocproxy adds Responses→chat translation.
Both are free installs. Use `vidagent claude` / `vidagent codex` for zero-write sessions, or
bare `claude` / `codex` after `vidagent wire ...`; `vidagent doctor` checks per-client CLI,
skills, MCP entries and driver config.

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

Default port is **7410**. If it's busy (another process holds it), ocproxy can be configured
with `ocproxy config set port <n>` and restarted. vidagent reads the configured port with
`ocproxy config get port` for `wire`/`launch`/driver URLs/catalog base URLs, so a Windows
install can use e.g. **7421** while WSL stays on **7410** and both can run side by side. The chosen port is what OpenCode/driver configs are wired
to, so everything stays consistent.

## Troubleshooting

- Port busy: handled automatically (free port found + `config set port`). Manual: pick a
  port yourself with `ocproxy config set port 7411`, then `ocproxy service start`.
- Proxy "exited during startup": check `%LOCALAPPDATA%\ocproxy\logs\proxy.log` — usually
  the port (handled above) or a broken upstream.
- Pair link expired (5 min): re-run launcher button 6.
- Config/secrets: `%APPDATA%\ocproxy` (`config.json`, `secrets.json`) — secrets never
  leave the machine.
- Doctor: `ocproxy doctor` checks environment, dirs, cloudflared/Tailscale presence.
