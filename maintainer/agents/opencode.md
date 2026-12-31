# OpenCode (agent harness) — maintainer notes

## Facts we build against
- **V2 npm package:** `@opencode/cli` (V1 was `opencode-ai` — different product line!)
- **Versions seen:** V1 1.19.6 (via opencode-ai), V2 2.6.7
- V1 has `opencode upgrade --major` — its built-in cross-major upgrade path (used by our repair chain)
- npm package needs its **postinstall script** (picks the native binary). Node 26+ npm blocks
  postinstalls by default → must pass `--allow-scripts="@opencode/cli"` or set npm config
- **Windows package managers NOT supported** by upstream — npm (or standalone zip) is the lane
- Standalone binary: `https://opencode.ai/update/api/latest/cli/opencode/opencode-windows-x64.zip`
- `--version` prints to stdout "opencode v2.6.7" on V2

## Config (V2)
- Global: `%USERPROFILE%\.config\opencode\opencode.json` (yes, `.config` even on Windows)
- MCP servers: `mcp.servers.<name>` with `{ type: "local", command: [...], environment?, cwd? }`
  - V2 does NOT use `enabled:` — it's `disabled: true` to keep one disconnected
  - V1 shape was `mcp.<name>` — our config writer migrates V1 entries away on every run
- Provider: `provider.openai.{ baseURL, apiKey }` — what we point at ocproxy/freeai
- Config changes apply **live** (file watcher) — no restart needed; `/reload` forces it
- MCP tool names: `<server>_<tool>`; Code Mode groups them as `tools.<server>.<tool>(...)`

## Runtime model
- Shared background service per user (owns sessions/config/plugins/permissions)
- `opencode service status` prints the URL; Windows default port **28894**
- Web UI: `opencode pair` → one-time link (5 min expiry) → browser session cookie (400 days)
- `opencode mini` = minimal TUI; `opencode --standalone` = private server (debugging)

## Quirks hit in the wild
- npm `allow-scripts` blocking postinstall (see above) — main cause of "install failed"
- Registry mirrors may not carry `@opencode/cli` → 404 on install; check `npm config get registry`
- V1 presence on PATH after "upgrade" → verify `opencode --version` starts with `2.`
- Desktop app (Tauri, `ai.opencode.desktop`) bundles its own `opencode-cli.exe` — our
  `Find-DesktopApp` excludes `*cli*|*crashpad*|*updater*` when hunting the GUI exe
- Its NSIS uninstaller may not exist → registry `UninstallString` fallback
  (`opencode-desktop.exe --uninstall` + `/S`), and it leaves the uninstall registry key +
  Start Menu `.lnk` behind → we sweep both

## vidagent wiring (R1–R4)
- component id `opencode`; selected via lane-a or `--agents opencode`; CLI is checked
  with `Bun.which("opencode")` + `opencode --version` and installed on demand.
- config dir: `$XDG_CONFIG_HOME/opencode` else `~/.config/opencode`; skills live in
  `<config dir>/skills` (`vidagent` skill at `<config dir>/skills/vidagent/` with
  `.vidagent-skill.json` marker). `ensureAgentHome` creates the parent before cuthol setup.
- skills: `cuthol setup --agent opencode --apply` installs the 10 cuthol skills; vidagent
  copies the playbook skill itself. OpenCode has no writable MCP config for cuthol, so
  vidagent's `config.ts` remains the sole owner of `mcp.servers.*` (cuthol, agentcut,
  kinocut, yabbe) and only writes it when OpenCode is selected and present.
- verified: `HOME=<temp>` wiring wrote skills + `mcp.servers` V2 shape idempotently; doctor
  reports `opencode cli`, `opencode skills`, `opencode mcp` rows.
