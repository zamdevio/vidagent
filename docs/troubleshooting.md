# Troubleshooting - every bug we actually hit, and how it's fixed

The self-healing setup handles most of these automatically now. This doc explains
them so you know what happened if you ever see one again.

## Setup / install

### `Ok : The term 'Ok' is not recognized...`
**Was:** helper functions were copy-pasted between script versions; one version lost
the `Ok` function definition.
**Fixed:** all helpers live in `core\lib\common.ps1` and every script dot-sources it.

### `[FAIL] opencode v2 install failed`
**Was:** Node 26+ npm blocks package postinstall scripts by default (`allow-scripts`
security). `@opencode/cli` NEEDS its postinstall to pick the native binary.
**Fixed:** setup tries `npm install -g @opencode/cli --allow-scripts="@opencode/cli"`,
then the npm config route, then falls back to the standalone binary zip.
**Manual fix:** `npm install -g @opencode/cli --allow-scripts="@opencode/cli"`

### Installed but "command not found"
**Was:** installs added files but the running session kept a stale PATH.
**Fixed:** every install ends with `Refresh-Path` (re-reads Machine+User PATH) and
npm/uv bin dirs are added to the persistent User PATH on every setup run.

### OpenCode 1.x installed instead of V2
**Was:** V1's npm package was `opencode-ai`; V2 is `@opencode/cli`.
**Fixed:** setup detects V1 (`opencode --version` starts with `1.`), uninstalls
`opencode-ai`, installs V2.

### Desktop installer "stuck"
**Was:** setup did `Start-Process installer -Wait` - blocked until the user finished
clicking through the installer.
**Fixed:** installer launches without waiting; setup continues and prints where to
find the app (launcher button 5).

## Launcher / GUI

### Button opened the file in Notepad (`file:///...agentcut.ps1`)
**Was:** npm creates 3 shims (`agentcut`, `.cmd`, `.ps1`). `Get-Command` returned the
`.ps1`; handing it to `cmd /c` made Windows open it with the file association.
**Fixed:** `Get-ToolExe` prefers `.exe` > `.cmd` > `.bat`, and runs `.ps1` via
`powershell -File` as a last resort.

### Launcher window wouldn't close with X
**Was:** button actions ran synchronously on the UI thread (`-Wait` on setup); the
form froze and the X click was queued forever.
**Fixed:** no blocking calls on the UI thread - setup/uninstall/doctor open in
terminal tabs, the Web UI link is fetched by a hidden background process.

### New window per button (window spam)
**Fixed:** `Open-InTerminal` uses `wt -w 0 nt` - a new TAB in the existing Windows
Terminal window. Commands are passed Base64-encoded (`-EncodedCommand`) because
Windows Terminal treats `;` as a command separator (quoting hell avoided).

## MCP / OpenCode

### `[CUTHOL-G632] Agent tool 'opencode' has no writable config; registration is manual`
**Was:** cuthol couldn't auto-write the OpenCode config - not fatal, just noisy.
**Fixed:** our config writer registers cuthol itself (as `node + absolute path to
mcp_bin.js`, the exact command cuthol recommends).

### MCP servers not loading in OpenCode
- Check: launcher button 6 shows `opencode mcp list`.
- Config must use **V2 shape**: servers under `mcp.servers.<name>` (NOT `mcp.<name>`),
  and `disabled` (NOT `enabled`). Old entries are migrated/removed on every setup run.
- Config changes apply live in OpenCode V2 - no restart needed after edits.

### kinocut slow on first use
**Normal:** `uvx` fetches the kinocut environment on first call, then it's cached.

### `[FAIL] opencode v2` - all attempts failed
The setup now SHOWS the real error (npm error tail + registry + current version) instead
of swallowing it. The repair chain, in order:
1. V1's built-in `opencode upgrade --major` (cross-major upgrade, no npm needed)
2. `npm install -g @opencode/cli --allow-scripts="@opencode/cli"`
3. npm config `allow-scripts` + install
4. standalone binary zip from opencode.ai
**If you see a registry URL in the error that is NOT `https://registry.npmjs.org/`**, a
mirror is in use that may not carry `@opencode/cli` - fix with:
`npm config set registry https://registry.npmjs.org/`
**Manual check:** `opencode --version` should start with `2.`

### "No MCP servers configured" from `opencode mcp list`
Usually means the `opencode` on PATH is still **V1**: V1 reads `mcp.<name>` directly,
V2 reads `mcp.servers.<name>`. The config file is fine - install V2 (see above), then
`opencode mcp list` again.

## Docker / YABBE

### YABBE needs Docker - can it be automated?
Yes, as far as Windows allows. With YABBE ticked and Docker missing, setup now:
1. enables WSL2 if needed (`wsl --install --no-distribution` - needs admin, maybe reboot)
2. installs Docker Desktop via winget (`Docker.DockerDesktop`)
3. tells you: **reboot if asked, start Docker Desktop once** (first launch needs a
   license-accept click - not automatable), **then re-run setup** - the YABBE step
   detects Docker, starts the container, and writes the MCP entry automatically.

### `wsl --install` fails
Run setup as Administrator (right-click `setup.bat` > Run as administrator). WSL2 +
Virtual Machine Platform need elevation; a reboot is usually required once.

## Agentcut Studio

### "No coding agent is installed on this computer"
**Expected for us:** the studio chat only drives Claude Code / Codex (paid agents).
Your free brain is OpenCode via MCP - edit in OpenCode, use the Studio as the visual
review window. Don't type in the studio chat box.

## Still broken?
Run launcher button **6** (Health check) and paste the red lines. Every step is
idempotent - re-running **1** (setup) is always safe and repairs only what's missing.
