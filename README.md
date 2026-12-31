<div align="center">

# 🎬 vidagent

**Free local video editing with AI agents — one CLI, your machine, your lanes.**

*Install a local editing stack (cuthol · agentcut · kinocut MCP servers), pick a brain
lane (OpenCode free-lane, or ocproxy feeding Claude Code / Codex), and edit by talking.*

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-linux%20%7C%20wsl%20%7C%20mac%20%7C%20windows-blue)](https://github.com/zamdevio/vidagent)
[![Bun](https://img.shields.io/badge/runtime-bun-f9f1e1?logo=bun)](https://bun.sh)
[![ocproxy](https://img.shields.io/badge/brain%20lane%20B-ocproxy-blue?logo=npm)](https://theocproxy.pages.dev)
[![Powered by OpenCode](https://img.shields.io/badge/lane%20A-OpenCode%20V2-black?logo=github)](https://opencode.ai)

[Guide](docs/guide.md) · [Which brain?](docs/brain-lane.md) · [Playbook](docs/playbook.md) · [Examples](docs/examples.md) · [Styles](docs/styles.md) · [ocproxy](docs/ocproxy.md) · [Architecture](docs/architecture.md) · [Troubleshooting](docs/troubleshooting.md)

</div>

---

## What is this?

A Bun CLI that installs and wires a **local video editing stack** and connects it to an
AI agent client. The MCP servers are local FFmpeg wrappers + HTML motion-graphics
engines — they never touch the network, never see your tokens, and don't care which
model drives them.

<div align="center">

<a href="assets/vidagent-showcase.mp4"><img src="assets/vidagent-showcase.gif" width="100%" alt="vidagent showcase — animated preview"></a>

▶ **[Watch the full 66s promo with sound](https://github.com/zamdevio/vidagent/blob/main/assets/vidagent-showcase.mp4)** · ⬇ **[Download MP4](https://raw.githubusercontent.com/zamdevio/vidagent/main/assets/vidagent-showcase.mp4)**

<sub>This promo was made by the stack itself — spoken voice, script fragments, code-drawn scenes, captions, synth music.
Style recipes: [docs/styles.md](docs/styles.md) · [playbook](docs/playbook.md). Voiceover uses edge-tts (free, keyless, online).</sub>

</div>

**You need exactly one brain lane** ([which brain?](docs/brain-lane.md)):

| | Lane A — OpenCode | Lane B — ocproxy hub |
|---|---|---|
| Free-lane | built in | opt-in built-in upstream |
| opencode-go ($10/mo) | native | upstream type |
| Feeds | OpenCode (TUI/Web/Desktop) | OpenCode **+ Claude Code + Codex** |
| Extra parts | none | one local hub service |

## 🚀 Quick start

**Standalone (recommended — no bun needed):**

```bash
# linux / macOS / WSL
curl -fsSL https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.sh | bash

# windows (PowerShell)
irm https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.ps1 | iex
```

**npm (if you have bun):**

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
vidagent install        # asks your lane, installs deps + skills + MCP + voiceover
vidagent new my-short   # ready-to-edit project (template, script, default TTS voice)
```

Full walk-through: [docs/guide.md](docs/guide.md).

## 🔘 Commands

| Command | Alias | What |
|---|---|---|
| `vidagent install` | `i` | lane-aware install: tools, agent skills, MCP servers, voiceover extension (`--agents` / `--lane`) |
| `vidagent new <name>` | `n` | create a Cuthol project (light/dark/blank template, SCRIPT.md, README prompt, TTS default) |
| `vidagent voice list` | | list edge-tts voices (curated aliases + online full list; `--lang`, `--json`) |
| `vidagent wire claude\|codex` | | lane B: wire a driver persistently (token/env/model picker + skills + MCP) |
| `vidagent claude` / `vidagent codex` | | zero-write session launchers through ocproxy (no user config edits) |
| `vidagent uninstall` | `uni` | apps removed, **data kept by default**, TTY picker |
| `vidagent doctor` | | health: manifest, tools, lane, per-client CLI/skills/MCP, TTS, drivers |
| `vidagent upgrade` | `up` | self-update (GitHub releases + SHA256) |
| `vidagent config env` | | managed env vars, cross-shell activation |
| `vidagent about` | | what this is |

## ✨ Design highlights

- **Turnkey setup** — agents are installed and wired with editing MCP servers + a vidagent
  playbook skill; voiceover (edge-tts, free/keyless, online) works out of the box
- **Lane presets** — install exactly what your brain lane needs, not everything
- **`vidagent new`** — ready project in seconds: template scene + karaoke captions,
  SCRIPT.md, paste-ready prompt, default TTS provider, synth music/SFX script
- **Health-aware install** — probes before acting: healthy skips, broken recovers
- **Data-safe uninstall** — app/data split in the manifest, protected package
  managers (uv/docker/node) never blanket-removed
- **Safe config writes** — your opencode.json gets a timestamped backup in the
  managed dir before every touch, with auto-rollback
- **Cross-shell env** — one managed store, generated `env.sh` (sh/bash/zsh) +
  `env.fish` (fish) + `setx` on Windows
- **Self-upgrade** — install-method-aware (bun link blocked, npm → package manager, standalone → artifact swap)
- **Release pipeline** — CI: 5-target compile + SHA256SUMS + GitHub release + npm trusted publishing

## 📚 Docs

| Doc | Read it when… |
|---|---|
| [`docs/guide.md`](docs/guide.md) | you're starting — the one doc |
| [`docs/brain-lane.md`](docs/brain-lane.md) | choosing between OpenCode and ocproxy |
| [`docs/examples.md`](docs/examples.md) | you want copy-paste prompts, easy → heavy |
| [`docs/playbook.md`](docs/playbook.md) | you want the exact agent production recipe (script → VO → word-locked scenes → captions → mix → render) |
| [`docs/styles.md`](docs/styles.md) | you want to make a video from scratch — style recipes, free vs AI-gen lanes |
| [`docs/ocproxy.md`](docs/ocproxy.md) | you're on lane B and want the hub details |
| [`docs/architecture.md`](docs/architecture.md) | you want the repo map and design decisions |
| [`docs/troubleshooting.md`](docs/troubleshooting.md) | something breaks — every bug we hit is documented |

## 🔁 Share / self-update

```bash
vidagent upgrade                  # self-update (tags API + SHA256 verify)
```

## 🧩 Extending

Components live in one manifest (`packages/manifest/components.json`, zod-validated).
Add an entry — the chooser, installer, doctor and uninstaller all pick it up.
Shared behavior lives in `packages/core` — the CLI and the future console
(`apps/ui`) both call it. See [architecture](docs/architecture.md).

## ⚠️ Honest limits

- No cloud text-to-video (Sora/Veo style) — this edits real footage + code-drawn
  motion graphics
- Voiceover uses edge-tts: free and keyless, but **online** at synthesis time (offline piper is parked)
- Roto/tracking on free local tools is decent, not After-Effects tier
- Motion graphics render frame-by-frame — complex 60s animations take minutes of CPU
- Output quality tracks your brain lane's model; the guardrailed tools compensate

## 📄 License

[MIT](LICENSE). Bundled tools (OpenCode, Cuthol, agentcut, Kinocut, ffmpeg, uv,
ocproxy) keep their own licenses.

<div align="center">
<sub>built for people who'd rather talk than type 🖱️</sub>
</div>
