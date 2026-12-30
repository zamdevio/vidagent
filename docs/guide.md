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
vidagent install              # asks which lane in a picker, shows the plan, confirms
```

That's it. `vidagent install` is smart: it probes what's already healthy and skips it,
recovers broken installs, and only installs what your lane needs.

Requirements: [Bun](https://bun.sh) 1.1+ (standalone and npm paths don't need it for the binary, but the editing stack uses npm for tools).
Works on Linux, WSL, macOS, Windows.

## First edit (2 minutes)

1. Open your lane's client:
   - **Lane A**: run `opencode` in the repo/folder you want to work from
   - **Lane B**: open Claude Code or Codex (after `vidagent wire claude` / `wire codex`)
2. Paste a starter prompt (change the path):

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
Shows the manifest, tools, your active brain lane, MCP wiring, and drivers — with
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
| `vidagent install` | `i` | plan + install (lane-aware, health-aware) |
| `vidagent uninstall` | `uni` | plan + remove (data kept by default) |
| `vidagent doctor` | | health check |
| `vidagent upgrade` | `up` | self-update |
| `vidagent wire claude/codex` | | lane B: connect a driver through ocproxy |
| `vidagent config env list` | | inspect managed env (secrets masked) |

## Where things live

| Path | What |
|---|---|
| `~/.config/vidagent/` (linux/wsl) | managed config, env files, **backups of your configs before we touch them** |
| `~/Library/Application Support/vidagent/` (mac) | same, platform layout |
| `%APPDATA%\vidagent\` (win32) | same, platform layout |
| `~/.config/opencode/opencode.json` | OpenCode's own config — we only add our MCP entries, with backup + rollback |

## When something's off

`vidagent doctor` names the problem. Deeper digging: [troubleshooting.md](https://github.com/zamdevio/vidagent/blob/main/docs/troubleshooting.md).
