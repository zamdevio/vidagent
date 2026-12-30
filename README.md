<div align="center">

# 🎬 vidagent

**Free, native-Windows video editing with AI agents — no WSL, no paid APIs.**

*Your local proxy tokens drive the brain. FFmpeg does the cutting. Nothing leaves your PC.*

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-blue)](https://github.com/zamdevio/vidagent)
[![PowerShell](https://img.shields.io/badge/powershell-5.1%2B-blueviolet)](https://github.com/zamdevio/vidagent)
[![ocproxy](https://img.shields.io/badge/ocproxy-local%20proxy%20hub-blue?logo=npm)](https://theocproxy.pages.dev)
[![Powered by OpenCode](https://img.shields.io/badge/powered%20by-OpenCode%20V2-black?logo=github)](https://opencode.ai)

[Quick start](#-quick-start) · [**Which brain?**](docs/brain-lane.md) · [Examples](docs/examples.md) · [ocproxy guide](docs/ocproxy.md) · [Architecture](docs/architecture.md) · [Troubleshooting](docs/troubleshooting.md)

</div>

---

## What is this?

A one-folder toolkit that wires **your own free LLM lane** (ocproxy → freeai.com tokens) into
**OpenCode V2** and points it at **local MCP video-editing servers**. The result: you talk,
the agent edits real video files with FFmpeg + code-drawn motion graphics — exactly the
"agent-edited video" workflow, without any subscription.

| Layer | Tool | Cost |
|---|---|---|
| LLM brain | [**ocproxy**](https://theocproxy.pages.dev) → your upstreams (incl. OpenCode free-lane) | free (yours) |
| Agent harness | **OpenCode V2** — TUI / Web UI / Desktop | free |
| Editing engine | **Cuthol**, **agentcut**, **Kinocut** (+ optional **YABBE**) MCP servers | free, local |
| Media plumbing | **ffmpeg** + optional local speech (Parakeet) | free, local |

> **What's ocproxy?** A local proxy hub *you* run: OpenCode talks to it, and it routes to
> multiple upstream providers — including **OpenCode's free-lane** (yes, free coding-model
> access; ocproxy's README documents the free-lane setup). One endpoint, many backends,
> zero subscription. → <https://theocproxy.pages.dev>

> The MCP servers are local FFmpeg wrappers. They never touch the network, never see your
> tokens, and don't care which model drives them.

## 🚀 Quick start

```text
1. Download / clone this folder into  C:\Users\<you>\Documents\vidagent
2. Double-click  setup.bat            → pick components in the GUI (no terminal needed)
3. Paste your ocproxy URL + token when asked
4. Double-click  launcher.bat         → 10 buttons, everything from here
```

First run downloads tools (~5–15 min). Re-running `setup.bat` at any time is a **repair** —
it verifies everything and only fixes what's missing or broken.

## 🗂 Repo layout

```
package.json            bun workspaces (apps/* + packages/*)
apps/cli                Bun portable engine (phase 007)
apps/web                local dashboard UI (stage 3)
packages/manifest       cross-platform manifest contract (components.json)
platforms/win32         PowerShell edition, self-contained (setup/launcher/uninstall)
maintainer/             phases · shipped · agents · systems · decisions
docs/                   architecture · how-to-use · examples · ocproxy · troubleshooting
.github/workflows/      ci.yml (parse guard) · release.yml (v* tags)
```

Editions: **win32** (PowerShell, `platforms/win32`) and **portable** (Bun, in staging —
phase 007). Both read the same manifest contract.

## 🔘 The launcher

| # | Button | What it does |
|---|--------|--------------|
| 1 | Run setup / repair | Headless component chooser → live install log after Continue |
| 2 | agentcut Studio | Visual timeline in your browser (review window) |
| 3 | OpenCode TUI | Full-screen terminal agent |
| 4 | OpenCode Web UI | Agent in your browser (one-time pair link) |
| 5 | OpenCode Desktop | Native GUI app |
| 6 | ocproxy dashboard | Start ocproxy, open the dashboard (upstreams, tokens, requests) |
| 7 | Health check (doctor) | Verifies tools, config, MCP servers |
| 8 | Uninstall / clean up | Smart picker — only shows what's actually installed |
| 9 | Open config folder | ocproxy creds, MCP servers |
| 10 | How-to + examples | Beginner guide + graded prompts |
| 11 | Update tools | Pull latest upstream cuthol / agentcut / OpenCode / kinocut / ocproxy |
| 12 | Upgrade vidagent | Self-update from GitHub releases (config/token preserved) |
| 11 | ocproxy service + pair | Start ocproxy, open the dashboard (upstreams, tokens, requests) |

## ✨ Design highlights

- **Headless GUI phases** — setup & uninstall show only their GUI; the log terminal appears
  only after you click Continue. No blank/black windows behind forms.
- **Manifest-driven** — `config/components.psd1` is the single source of truth. The chooser,
  installer, doctor, config writer and uninstaller all read it. Add a component = one entry.
- **Self-healing installs** — every step verifies (`--version`) before acting; partial
  installs get repaired, not skipped. V1→V2 OpenCode upgrades are handled.
- **Windows-native fixes built in** — npm `allow-scripts`, `.ps1`-shim file associations,
  PATH staleness, Windows Terminal pseudo-consoles, registry uninstaller fallback.
- **Upstream-update friendly** — no brittle version pins (kinocut rides `uvx` latest),
  `update.ps1` refreshes everything, latest-NPM installs.

## 📚 Docs

| Doc | Read it when… |
|---|---|
| [`docs/how-to-use.md`](docs/how-to-use.md) | you (or your friend) have never touched a terminal |
| [`docs/examples.md`](docs/examples.md) | you want copy-paste prompts, from easy trims to heavy pipelines |
| [`docs/architecture.md`](docs/architecture.md) | you want the repo map, data flow and design decisions |
| [`docs/troubleshooting.md`](docs/troubleshooting.md) | something breaks — every bug we hit is documented |
| [`docs/ocproxy.md`](docs/ocproxy.md) | you want the multi-client setup: ocproxy + free-lane + Claude Code / Codex wiring |
| [`docs/about.md`](docs/about.md) | you want the story behind the project |

## 🔁 Share with a friend

```powershell
powershell -File scripts\sync-to-usb.ps1 E:
```
Copies the repo to a USB stick **without your token**. Friend pastes into their
`Documents`, runs `setup.bat`, enters their own token.

## 🧩 Add your own component

Everything reads `config/components.psd1` — add an entry with its install kind
(`tool` / `npm` / `opencode` / `uvx` / `docker` / `desktop` / `speech`), verify args and
MCP command, and the chooser, installer, config writer, doctor and uninstaller all pick it
up. See [architecture](docs/architecture.md#how-to-add-a-component-example-adding-revideo).

## ⚠️ Honest limits

- No cloud text-to-video (Sora/Veo style) — that's paid APIs. This stack **edits real
  footage** and generates **code-drawn motion graphics**.
- Roto/tracking on free local tools is decent, not After-Effects tier.
- Motion graphics render frame-by-frame — complex 60s animations take minutes of CPU.
- Output quality tracks your model — the guardrailed tools compensate a lot.

## 🔄 Self-upgrade (built-in)

vidagent updates **itself** — no git required on the target machine:

```powershell
core\upgrade.ps1            # check + apply (asks for confirmation)
core\upgrade.ps1 -CheckOnly # just report
```

Or launcher button 12. It reads the latest semver tag from GitHub, downloads the codeload
zip, syncs it into the folder, and **preserves `config\opencode.json`** (your token).

**Maintainer release flow** (automated pipeline — CI parse-checks, zips, and publishes):
```bash
# bump VERSION file, then:
git commit -am "release v1.0.2" && git tag v1.0.2 && git push && git push origin v1.0.2
```
The `release` workflow runs on every `v*` tag: parse-checks all scripts, builds
`vidagent-vX.Y.Z.zip`, and publishes a GitHub Release with auto-generated notes. Users can
then install from the Releases page **without git at all** — and existing installs upgrade
themselves via button 12.

## 📄 License

[MIT](LICENSE). Bundled tools (OpenCode, Cuthol, agentcut, Kinocut, ffmpeg, uv, YABBE)
keep their own licenses.

<div align="center">
<sub>Built for people who'd rather double-click than type. 🖱️</sub>
</div>
