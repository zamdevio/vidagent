# vidagent

**Free, native-Windows video editing with AI agents - no WSL, no paid APIs.**

Stack: **ocproxy → freeai.com** (LLM brain, your own tokens) + **OpenCode V2** (harness:
TUI / Web UI / Desktop) + **local MCP video servers** (editing engine). Everything runs
on your PC; your footage never leaves it.

Built for people who are **not** terminal-savvy: double-click launchers, a GUI hub with
9 buttons, component chooser, and a checkbox uninstaller.

## Quick start
1. Double-click **`setup.bat`** → pick components → paste your ocproxy URL + token.
2. Double-click **`launcher.bat`** → use the buttons.

```
1  Run setup / repair        6  Health check (doctor)
2  agentcut Studio           7  Uninstall / clean up
3  OpenCode TUI (tab)        8  Open config folder
4  OpenCode Web UI           9  How-to + example prompts
5  OpenCode Desktop app
```

Buttons open as **tabs** in Windows Terminal (no window spam).

## What you get
- OpenCode **V2** (`@opencode/cli`) with automatic V1→V2 upgrade and repair chain
- MCP servers wired into OpenCode: **Cuthol** (core), **agentcut** (visual timeline),
  **Kinocut** (87 guardrailed tools), optional **YABBE** (heavy editing via Docker)
- Self-healing installs: re-running setup repairs only what's missing
- Manifest-driven: add a component by editing one file (`config/components.psd1`)

## Repo layout
```
setup.bat / launcher.bat / uninstall.bat   double-click entrypoints (root)
core/            setup.ps1, uninstall.ps1, doctor.ps1  (the engine)
core/lib/        common, tools, config, gui, terminal  (shared library)
apps/            launcher.ps1 (GUI hub)
config/          components.psd1 (manifest), opencode.json.template
docs/            architecture, how-to-use, examples, troubleshooting, quickstart
scripts/         sync-to-usb.ps1 (share with a friend, token-free)
```

## Docs
- **`docs/how-to-use.md`** - beginner guide (for non-terminal users)
- **`docs/examples.md`** - graded prompts: easy trims → heavy full pipelines
- **`docs/architecture.md`** - how it all fits together, design decisions
- **`docs/troubleshooting.md`** - every bug we hit + fixes

## Requirements
- Windows 10/11 (no WSL needed)
- Internet for first-run downloads only
- ~4 GB disk
- Your own ocproxy endpoint + freeai.com token (never committed - see `.gitignore`)

## License
MIT. Bundled tools (OpenCode, Cuthol, agentcut, Kinocut, ffmpeg, uv) keep their own licenses.
