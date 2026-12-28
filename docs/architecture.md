# Architecture

How vidagent is put together, why it is shaped this way, and how to extend it.

## The stack (runtime view)

```
+--------------------------------------------------------------+
|  YOU / your boy                                              |
|    talks in plain language                                   |
+------------------------------+-------------------------------+
                               |
+------------------------------v-------------------------------+
|  LLM BRAIN (free)                                            |
|    OpenCode provider -> ocproxy -> freeai.com tokens          |
|    (model decides WHICH tool calls to make)                  |
+------------------------------+-------------------------------+
                               |
+------------------------------v-------------------------------+
|  AGENT HARNESS                                               |
|    OpenCode V2 - TUI / Web UI / Desktop                      |
|    loads MCP servers from %USERPROFILE%\.config\opencode\... |
+----+------------------+------------------+------------------+
     |                  |                  |
+----v-----+     +------v------+    +------v------+
| cuthol   |     | agentcut    |    | kinocut     |   (+ yabbe via Docker)
| MCP      |     | MCP         |    | MCP         |
+----+-----+     +------+------+    +------+------+
     |                  |                  |
+-----v------------------v------------------v------+
|  LOCAL EDITING ENGINE                            |
|    ffmpeg + ffprobe (on PATH)                    |
|    HyperFrames / HTML motion graphics            |
|    optional local speech (parakeet)              |
|    Everything runs on YOUR machine. No cloud.    |
+--------------------------------------------------+
```

Key insight: the MCP servers are **local FFmpeg wrappers**. They cost nothing, touch
no network, and don't care which model drives them. Your money (zero) is only in the
LLM tokens, which come from your own ocproxy.

## Repo map

```
vidagent/
├── setup.bat / launcher.bat / uninstall.bat   # double-click entrypoints (root, on purpose)
├── VERSION                     # installed-version marker (self-upgrade feed)
├── core/                       # the engine
│   ├── setup.ps1               # installer + repairer (manifest-driven, -ChoicesFile phase 2)
│   ├── uninstall.ps1           # uninstaller (manifest-driven, -ChoicesFile phase 2)
│   ├── doctor.ps1              # health check
│   ├── update.ps1              # upstream tool updates + self-upgrade check
│   ├── upgrade.ps1             # vidagent SELF-upgrade (tags API → codeload zip)
│   ├── ocproxy-pair.ps1        # ocproxy service + dashboard pairing
│   └── lib/                    # shared PowerShell library, dot-sourced by all entries
│       ├── common.ps1          # logging, PATH add/remove, console hide/show, download progress
│       ├── tools.ps1           # Get-ToolExe, Ensure-*, Test-ItemPresent, Invoke-VidDownload
│       ├── config.ps1          # opencode.json read/write/migrate (V2 mcp.servers), provider
│       ├── gui.ps1             # WinForms: choosers, confirm dialogs
│       ├── terminal.ps1        # Open-InTerminal (defterm handoff), Start-Tool, WebUI pair
│       └── ocproxy.ps1         # plain capture, flag feature-detection, port handling, pair links
├── apps/
│   ├── launcher.ps1            # the GUI hub (12 buttons)
│   ├── select-setup.ps1        # headless phase 1: setup chooser → choices JSON
│   └── select-uninstall.ps1    # headless phase 1: uninstall picker → choices JSON
├── config/
│   ├── components.psd1         # SINGLE SOURCE OF TRUTH for components
│   └── opencode.json.template  # reference (no secrets; real one is gitignored)
├── maintainer/                 # phases / shipped / agents / systems / decisions
├── docs/                       # this folder
├── scripts/
│   └── sync-to-usb.ps1         # copy repo to USB for a friend (secrets skipped by default)
└── .github/workflows/          # ci.yml (parse guard) + release.yml (auto-release on v* tags)
```

## Design decisions (and the bugs that caused them)

| Decision | Because |
|---|---|
| `core/lib/*` dot-sourced helpers | The `Ok` command-not-found bug: helpers were copy-pasted between scripts and one version lost the function. One definition now, dot-sourced everywhere. |
| Manifest `config/components.psd1` | Setup chooser, install steps, config writer and uninstaller all describe components ONCE. Adding YABBE = one entry, every flow picks it up. |
| Entrypoints (.bat) stay at repo root | Non-terminal users live in File Explorer; their habit must not change. The .bat files are 3-liners that call `core/*.ps1`. |
| `Get-ToolExe` prefers `.exe` > `.cmd` > `.ps1` | npm makes 3 shims. `Get-Command` returns the `.ps1` first; handing it to `cmd /c` opened Notepad via file association. |
| Windows Terminal tabs (`wt -w 0 nt`) | Buttons used to spawn a new window per action. `-w 0 nt` attaches to the existing window as a tab. `-EncodedCommand` avoids quoting hell (wt treats `;` as a command separator). |
| Non-blocking Desktop installer | `Start-Process installer -Wait` froze setup until the user clicked through; now it launches and continues. |
| npm `--allow-scripts=@opencode/cli` | Node 26+ npm blocks postinstall scripts by default; `@opencode/cli` NEEDS its postinstall to pick the native binary. Chain: flag -> config -> standalone zip fallback. |
| V2 config shape `mcp.servers.*` | OpenCode V2 moved MCP servers under `mcp.servers` and replaced `enabled` with `disabled`. Old V1-style entries are migrated/removed on every setup run. |
| Re-running setup = repair | Every step verifies before acting ("already installed" -> skip). Idempotent by design; no separate repair mode needed. |
| `.gitignore` excludes `config/opencode.json` | The real config carries your freeai.com token. Only the template is committed. |

## Config model

Global config: `%USERPROFILE%\.config\opencode\opencode.json`

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "provider": { "openai": { "baseURL": "http://127.0.0.1:<ocproxy>/v1", "apiKey": "..." } },
  "mcp": {
    "servers": {
      "cuthol":  { "type": "local", "command": ["node", "C:\\...\\cuthol\\dist\\mcp_bin.js"] },
      "agentcut":{ "type": "local", "command": ["cmd", "/c", "agentcut", "mcp"] },
      "kinocut": { "type": "local", "command": ["uvx", "--from", "kinocut==2.4.0", "kino", "--mcp"] }
    }
  }
}
```

- `provider.openai.baseURL` points OpenCode at ocproxy (OpenAI-compatible endpoint).
- MCP `command` arrays avoid raw `.cmd` shims where possible (`node + abs path`, `cmd /c` wrap).
- Config changes apply live in OpenCode V2; no restart needed after edits.

## PATH model

Installs add to the **persistent User PATH** (`Ensure-UserPathEntry`), then `Refresh-Path`
re-reads Machine+User PATH into the running session. This fixes the classic
"installed but command not found" partial state. Uninstall removes entries
(`Remove-UserPathEntry`).

## Component lifecycle (all manifest-driven)

1. **Chooser** (`gui.ps1`) -> picks optional components (core is always installed).
2. **Install** (`setup.ps1`) -> per `kind`: tool/npm/opencode/uvx/docker/desktop/speech.
3. **Verify** -> run `--version` or the manifest's `verify` args; unhealthy = reinstall.
4. **Config** -> MCP entries written for kept components; unselected ones REMOVED (self-heal).
5. **Remove** (`uninstall.ps1`) -> per `kind`: npm-uninstall/winget/nsis/docker/paths...
   with checkbox selection + confirm dialogs (double-confirm for Node.js).

## How to add a component (example: adding "Revideo")

1. Add to `optional` in `config/components.psd1` with its `kind`, install info, and `mcp` entry.
2. If it needs a new `kind`, add one `switch` branch in `core/setup.ps1` + one in `core/uninstall.ps1`.
3. Done - chooser, installer, config writer, doctor and uninstaller all pick it up.

## Known limits

- No cloud text-to-video (Sora/Veo) - that's paid APIs. This stack edits real footage +
  code-drawn motion graphics.
- Roto/tracking on free local tools (YABBE) is decent, not After-Effects tier.
- HTML motion graphics render frame-by-frame; complex 60s animations take minutes of CPU.
- Output quality ceiling = your ocproxy model. Cuthol/Kinocut guardrails compensate a lot.
