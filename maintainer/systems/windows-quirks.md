# System: Windows quirks catalog (the scars)

Every gotcha we hit live, with the cure. If a new bug appears, check here first, then add it.

## PowerShell 5.1 language traps
- `-trim` is NOT an operator in any PS version → `$_.Trim()`
- `Join-String` is PS7+ → use `(... | ForEach-Object x) -join ', '`
- Non-empty **arrays are truthy**: `if ($e.paths)` is true even when every path is missing →
  presence checks must test membership, not existence (caused the ffmpeg/docker/speech
  false-detection bug)
- `PSObject.Properties.Remove()` throws "name is not valid" on ConvertFrom-Json objects →
  **rebuild** the object instead of removing properties
- Native stderr + `2>&1` becomes `ErrorRecord`s (NativeCommandError walls) → wrap native CLIs
  in `cmd /d /c "... 2>&1"` for clean text (see `Invoke-OCPlain`)
- `Read-Host -AsSecureString` → BSTR marshal for plain use

## Shims, PATH, associations
- npm makes 3 shims: bare + `.cmd` + `.ps1`. `Get-Command` returns the `.ps1` first, and
  `cmd /c foo.ps1` opens **Notepad** via file association → `Get-ToolExe` prefers
  `.exe > .cmd > .bat`, `.ps1` only via `powershell -File`
- Installs that write to PATH don't refresh running sessions → `Refresh-Path` re-reads
  Machine+User registry PATH after every install; npm/uv bin dirs are force-added at setup
- `%SystemDrive%\ProgramData\...` litter appears when a tool runs with a broken env + CWD
  inside the repo → every entry script does `Set-Location $env:TEMP`

## Consoles
- Windows Terminal's `GetConsoleWindow` handle is a **PseudoConsoleWindow** — `ShowWindow(HIDE)`
  on it blanks the whole WT window → only hide class `ConsoleWindowClass` (real conhost)
- `wt -w 0 nt` from a hidden console-less parent can take the entire terminal app down →
  NEVER use wt.exe; rely on Windows 11 default-terminal handoff (`Start-Process powershell`)
- Phase-split pattern: GUI phase runs `-WindowStyle Hidden`; log console appears only after Continue

## Installers
- npm `allow-scripts` (Node 26+): postinstall blocked by default → `--allow-scripts="@opencode/cli"`
  or npm config; OpenCode V2 REQUIRES its postinstall
- NSIS/Tauri silent = `/S`; must **kill the app first** or the uninstaller no-ops silently;
  verify afterwards (`Find-DesktopApp`), then sweep leftover dir + `.lnk` + registry uninstall key
- `UninstallString` may be `"C:\path\app.exe" --uninstall` → parse quoted exe + args, never
  wrap the whole string in another quote layer
- winget uninstall can silently fail → always verify with checkCmd/registry after
- Node/MSI uninstalls may need UAC → surface "check winget window" messaging

## Processes / locks
- A process's CWD doesn't show in `Win32_Process.CommandLine` → directory-locked mysteries
  need Sysinternals `handle64.exe -nobanner <path>` (download from live.sysinternals.com)
- Killing by cmdline match kills YOUR OWN powershell if the search string appears in the
  script text → exclude `$PID` first
- `\\wsl.localhost\...` CWD + cmd.exe → "UNC paths not supported" warnings (harmless; we
  Set-Location $env:TEMP anyway)

## Misc
- GitHub API requires a User-Agent header
- codeload.github.com zip = the tag content without a Release object
- ocproxy `--version` may print a usage wall → `Get-OCProxyVersion` (version cmd → flag → regex → first line)

## Post-v1.0.4 lane B findings (2027-01-01, Windows native via PowerShell)

- **Port collision WSL vs Windows:** both share loopback; a WSL service on 7410 blocks
  Windows `ocproxy service start` on 7410. Configure one side persistently with
  `ocproxy config set port <n>` (Windows test setup uses **7421**; 7420 was held by a WSL
  `@domora` process). vidagent reads `ocproxy config get port` for wire/launch/driver URLs
  and Codex provider `base_url`; don't hardcode 7410.
- **cuthol setup + Claude on Windows:** cuthol 0.4.0 prints
  `[CUTHOL-G632] Agent tool 'claude-code' has no writable config; registration is manual`
  and writes nothing for Claude. vidagent's `wireAgent` now detects a missing `cuthol` entry
  and adds it via `claude mcp add --scope user cuthol -- node <npm>/cuthol/dist/mcp_bin.js`
  (idempotent; cuthol setup's G632 message is otherwise harmless). Codex setup writes its
  own `[mcp_servers.cuthol]` fine.
- **Bun.spawn Windows shims:** async `Bun.spawn(["claude", ...])` fails with
  `ENOENT: uv_spawn 'claude'` on Windows even though `Bun.spawnSync`/`where.exe` find the
  `.cmd` shim — resolve with `Bun.which()` first and spawn the resolved path. For `codex`,
  npm's `codex.cmd` rejects `-c key="value"` args containing quotes (`The argument ...
  contains a cmd.exe special character`); run the npm package's `bin/codex.js` with `node`
  instead (fallback to resolved `codex.exe`/shim). Always `Set-Location $env:TEMP` before
  invoking the CLI from PowerShell-over-WSL to avoid UNC cwd warnings from `cmd.exe`.
- **doctor env path:** managed dir on Windows is `%APPDATA%\vidagent`, not
  `~/.config/vidagent`; use `envShPath()`/`MANAGED_DIR()` for `env.sh` and backups.
- **PowerShell 5.1 web/config quirks:** `Invoke-WebRequest` returns `.Content` as
  `byte[]` for text/plain without charset (decode UTF-8 before parsing `SHA256SUMS`), and
  Windows PowerShell writes UTF-8 **BOM** to JSON files (strip `^\uFEFF` before JSON.parse;
  fixed for `opencode.json` and agent MCP probe).
