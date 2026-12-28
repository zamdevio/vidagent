# About vidagent

## The story

"Claude edits video" videos went around — agents trimming, captioning, grading, animating.
They looked like magic, but underneath it was never a Claude superpower: it was **an agent
driving FFmpeg and HTML-rendered motion graphics**. The recipe is public. The only things
standing between you and the same workflow were: a paid agent, a paid model, and scattered
setup steps.

**vidagent removes all three.**

- The brain is *your* model — OpenCode pointed at your own proxy lane. Your tokens,
  your rates (free), your rules. The recommended hub is [**ocproxy**](https://theocproxy.pages.dev):
  a local proxy you run yourself that OpenCode connects to, and which routes to **multiple
  upstreams** — including OpenCode's own **free-lane** (free model access, documented in
  ocproxy's repo). Swap upstreams anytime without touching the agent config.
- The harness is OpenCode V2 — open source, three interfaces (TUI, Web, Desktop).
- The hands are local MCP servers (Cuthol, agentcut, Kinocut, YABBE) — Apache/MIT-licensed
  FFmpeg wrappers that run 100% on your machine.

One folder, one manifest, double-click launchers, and a GUI for every decision point —
because the person you're setting this up for shouldn't need a terminal.

## Principles

1. **Free means free.** No API keys beyond your own proxy. No "free tier" that bills later.
2. **Local means local.** Footage never leaves the machine. MCP servers have no network.
3. **GUI for humans, code for the repo.** Every flow a non-terminal user touches has a
   form; every flow a maintainer touches is manifest-driven PowerShell.
4. **Re-running is always safe.** Setup is a repair loop, not an installer that bricks.
5. **Honest limits.** No fake promises: no Sora-style generation, and roto/tracking is
   decent-not-perfect. See the limits table in the README.

## The stack, credited

| Tool | Role | License |
|---|---|---|
| [OpenCode](https://opencode.ai) | agent harness (TUI/Web/Desktop) | open source |
| [Cuthol](https://github.com/HypeAITR/Cuthol) | editing MCP + HyperFrames motion graphics | open source |
| [agentcut](https://github.com/0xpasho/agentcut) | visual timeline studio + MCP | open source |
| [Kinocut](https://github.com/KyaniteLabs/kinocut) | 87 guardrailed FFmpeg tools | Apache-2.0 |
| [YABBE](https://github.com/natyavidhan/yabbe) | heavy editor (keyframes, tracking, roto) | open source, Docker |
| [ffmpeg](https://ffmpeg.org) | the actual cutting/encoding engine | LGPL/GPL |
| [uv](https://docs.astral.sh/uv/) | runs kinocut + yabbe MCP without env pain | Apache-2.0/MIT |

vidagent itself: MIT. See [LICENSE](../LICENSE).

## Where it runs

Windows 10/11, native. No WSL required for the editing stack (WSL2 *platform* gets enabled
automatically only if you opt into YABBE, because Docker Desktop needs it as its backend —
no Linux distro is installed, Docker brings its own).

## The name

**vid**eo + **agent**. It started life as `vidagent-windows`; when it went public at
[github.com/zamdevio/vidagent](https://github.com/zamdevio/vidagent) the suffix was dropped —
the scripts are Windows-native, but the manifest design doesn't care what OS you port it to.
