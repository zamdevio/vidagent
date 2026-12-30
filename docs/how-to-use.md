# How to use vidagent (beginner guide)

No terminal skills needed. If you can double-click, you can use this.

## First question: which brain? (see docs/brain-lane.md)
- **Lane A - OpenCode CLI** (default): free-lane built in, zero config. Just tick it.
- **Lane B - ocproxy hub**: for Claude Code / Codex users, or to share an opencode-go
  plan across clients. Tick it (+ the drivers you want).
Exactly one is required; both can coexist.

## First time (once per PC)
1. This folder lives in `C:\Users\<you>\Documents\vidagent`.
2. Double-click **`setup.bat`**.
3. A window asks which optional components you want. If unsure: keep the pre-checked
   ones (agentcut + Kinocut) and click **Continue**.
4. When it asks for the **LLM API base URL**, paste yours - either your ocproxy URL (`http://127.0.0.1:7410/v1`) or a provider's direct URL. New to ocproxy? It's a local proxy hub that routes your clients to multiple upstreams (including OpenCode's free-lane): https://theocproxy.pages.dev - full guide in `docs\ocproxy.md`.
   and your **freeai.com token**. (Press Enter to skip and add later.)
5. Wait until it prints **ALL GOOD**. First run downloads tools - 5 to 15 minutes.

## Daily use
Double-click **`launcher.bat`** — twelve buttons:

| # | Button | What it does |
|---|--------|--------------|
| 1 | Run setup / repair | GUI chooser (no terminal) → live log after Continue |
| 2 | agentcut Studio | Visual timeline - your review window |
| 3 | OpenCode TUI | Full-screen terminal agent |
| 4 | OpenCode Web UI | Agent in your browser |
| 5 | OpenCode Desktop | Native GUI app |
| 6 | ocproxy dashboard | Service start (port-aware) + pairing link with session token |
| 7 | Health check | Verifies everything, names what's broken |
| 8 | Uninstall / clean up | Smart picker - only shows what's installed |
| 9 | Open config folder | ocproxy URL, tokens, MCP servers |
| 10 | How-to + examples | This guide + ready-made prompts |
| 11 | Update tools | Pull the latest upstream versions |
| 12 | Upgrade vidagent | Self-update from GitHub releases (config/token preserved) |

The three OpenCode buttons (3/4/5) are the same brain in different clothes - pick the
one you like. Setup and Uninstall open **only their GUI** first; a terminal with the
live log appears only after you click Continue.

## Your first edit (2 minutes)
1. Click **3** (or 4/5). OpenCode opens.
2. Type this (change the path to a real video on your PC):

   ```
   Trim the first 10 seconds of C:\Users\abdizamed\Videos\pencil.mp4,
   add a centered title 'Hello', and save next to it.
   ```

3. Watch it call tools (trim, add text) and tell you the output file.
4. Play the output. Done - that's video editing with agents.

## agentcut Studio notes
- Studio (button 2) is a **visual review window**: timeline, preview, undo.
- Its **chat box** only works with Claude Code / Codex (paid) - **ignore it**.
- Your free brain is OpenCode. Edit via OpenCode; refresh the studio page to see
  changes land on the timeline.

## Good habits
- Keep source videos in `C:\Users\<you>\Videos`.
- If something errors: click **6** (Health check) first - it names the problem.
- Re-run **1** (setup) anytime - it repairs only what's missing.
- Ask OpenCode to save outputs with a new name; your original file stays untouched.

## Sharing with a friend
Run `scripts\sync-to-usb.ps1 D:` (PowerShell) - copies the repo to USB **without your
token**. Friend copies to their Documents, runs `setup.bat`, enters their own token.
Full guide: `docs\examples.md` for ready-made prompts.
