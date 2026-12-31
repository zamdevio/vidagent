# vidagent guide

The one doc to read. Everything else is reference.

## What you're installing

vidagent sets up a **local video editing stack** (cuthol, agentcut, kinocut — MCP servers
that run FFmpeg and HTML motion graphics on your machine) and helps you pick a **brain
lane**: the AI agent client that drives those servers.

Two free ways to get the brain — details in [brain-lane.md](https://github.com/zamdevio/vidagent/blob/main/docs/brain-lane.md):

| Lane | What | Cost |
|---|---|---|
| **A** | OpenCode CLI — free-lane built in, drives the MCPs directly | $0 |
| **B** | ocproxy hub — also feeds Claude Code / Codex (protocol translation) | $0 |

## Install (60 seconds)

**Standalone (recommended — no bun needed):**

```bash
# linux / macOS / WSL
curl -fsSL https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.sh | bash

# windows (PowerShell)
irm https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.ps1 | iex
```

**npm (if you have bun already):**

```bash
npm install -g vidagent
```

**From source (dev / contributes):**

```bash
git clone https://github.com/zamdevio/vidagent ~/Tools/vidagent
cd ~/Tools/vidagent/apps/cli && bun link && cd ../..
```

Then:

```bash
vidagent install              # asks which lane in a picker; installs tools, skills, MCP + voiceover
vidagent new my-short         # creates a ready Cuthol project (template + SCRIPT.md + prompt)
```

That's it. `vidagent install` is smart: it probes what's already healthy and skips it,
recovers broken installs, installs the agent CLI(s) your lane needs, seeds the cuthol
skills + vidagent playbook skill + editing MCP servers for each selected agent, and
installs the bundled voiceover extension (edge-tts: free, keyless, **online**).

`vidagent new <name>` creates a project with `compositions/main/index.html` (light
editorial by default, or `--style dark` / `blank`), a karaoke caption engine, word-lock
helpers, `SCRIPT.md`, `README.md` with a paste-ready prompt, `tools/synth_assets.py`
(100 BPM bed + SFX), and sets the project TTS provider to `ext:tts-command`. Pick
`--aspect 9:16|16:9|1:1|4:5`, `--fps 30`, `--voice andrew` (or `vidagent voice list`).

Requirements: [Bun](https://bun.sh) 1.1+ (standalone and npm paths don't need it for the binary, but the editing stack uses npm for tools).
Works on Linux, WSL, macOS, Windows.

## First edit (2 minutes)

1. Open your lane's client in the project folder (`cd my-short`):
   - **Lane A**: `opencode` (MCP servers + skills are already in its roster)
   - **Lane B**: run `vidagent claude` / `vidagent codex` (zero-write launcher) or bare
     `claude` / `codex` after `vidagent wire claude` / `wire codex` — skills + MCP are
     installed for the selected agent too
2. Paste a starter prompt (from `README.md` for a new project, or change the path):

```
Trim the first 10 seconds of ~/Videos/pencil.mp4, add a centered title 'Hello',
and save next to the original.
```

3. Watch the agent call the editing tools. Output lands next to your source.

More prompts, easy → heavy: [examples.md](https://github.com/zamdevio/vidagent/blob/main/docs/examples.md).

## Check your setup anytime

```bash
vidagent doctor
```
Shows the manifest, tools, your active brain lane, per-client CLI + skills + MCP
entries (`opencode`, `claude`, `codex`), voiceover extension state, and drivers — with
counts and fix hints. Exit code is non-zero when something is broken (script-friendly).

## Adding YABBE (the browser editor, optional)

YABBE's image is on GitHub's container registry, which needs a one-time login:

```bash
# 1. create a Personal Access Token at github.com/settings/tokens (scope: read:packages)
# 2. login (username = your GitHub handle, password = the token)
docker login ghcr.io
# 3. then install normally
vidagent install --yes
```

YABBE runs at http://localhost:8000 and you can watch edits land live in the browser.

## Keep it fresh

```bash
vidagent upgrade              # vidagent itself (GitHub releases + SHA256 verify)
vidagent install              # re-run anytime: skips healthy, repairs broken
```

## Uninstall (nothing hidden)

```bash
vidagent uninstall            # apps only - your data (configs, projects) is KEPT
vidagent uninstall --delete-all --yes   # apps + data, after seeing the plan
```
In a TTY you get a picker: **app** and **data** are separate choices per component.
Protected tools (uv, docker, node) are never blanket-removed — they host other apps.

## Daily commands

| Command | Alias | What |
|---|---|---|
| `vidagent install` | `i` | plan + install (lane/agent-aware, skills + MCP + TTS) |
| `vidagent new <name>` | `n` | ready Cuthol project + template + script/prompt |
| `vidagent voice list` | | edge-tts voices (curated + online; `--lang`, `--json`) |
| `vidagent uninstall` | `uni` | plan + remove (data kept by default) |
| `vidagent doctor` | | health check (tools, agents, skills, MCP, TTS, drivers) |
| `vidagent upgrade` | `up` | self-update |
| `vidagent wire claude/codex` | | lane B: persist driver env/model picker/skills/MCP through ocproxy |
| `vidagent claude` / `vidagent codex` | | lane B zero-write session launchers |
| `vidagent config env list` | | inspect managed env (secrets masked) |

## Where things live

| Path | What |
|---|---|
| `~/.config/vidagent/` (linux/wsl) | managed config, env files, **backups of your configs before we touch them** |
| `~/Library/Application Support/vidagent/` (mac) | same, platform layout |
| `%APPDATA%\vidagent\` (win32) | same, platform layout |
| `~/.config/opencode/opencode.json` | OpenCode's own config — only written when OpenCode is selected/present, with backup + rollback |
| `~/.claude/settings.json` / `~/.claude.json` | Claude Code settings + user MCP entries — wire merges with backups in `~/.config/vidagent/backups/` |
| `~/.codex/config.toml` | Codex config — root keys + marked vidagent blocks only; user tables preserved |
| `~/.cuthol/extensions/tts-command/` | bundled edge-tts extension (managed files; free/keyless/online) |
| `~/.claude/skills/`, `~/.codex/skills/`, `~/.config/opencode/skills/` | cuthol's 10 skills + vidagent-owned playbook skill |

## When something's off

`vidagent doctor` names the problem. Deeper digging: [troubleshooting.md](https://github.com/zamdevio/vidagent/blob/main/docs/troubleshooting.md).
