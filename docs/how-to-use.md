# How to use vidagent (beginner guide)

No terminal skills needed. If you can double-click, you can use this.

## First time (once per PC)
1. This folder lives in `C:\Users\<you>\Documents\vidagent`.
2. Double-click **`setup.bat`**.
3. A window asks which optional components you want. If unsure: keep the pre-checked
   ones (agentcut + Kinocut) and click **Continue**.
4. When it asks for **ocproxy base URL**, paste yours (example: `http://127.0.0.1:8080/v1`)
   and your **freeai.com token**. (Press Enter to skip and add later.)
5. Wait until it prints **ALL GOOD**. First run downloads tools - 5 to 15 minutes.

## Daily use
Double-click **`launcher.bat`**. Nine buttons:

| # | Button | What it does |
|---|--------|--------------|
| 1 | Run setup / repair | Install or fix anything missing (safe to re-run anytime) |
| 2 | agentcut Studio | Browser visual timeline - your review window |
| 3 | OpenCode TUI | OpenCode in a terminal tab (full-screen) |
| 4 | OpenCode Web UI | OpenCode in your browser |
| 5 | OpenCode Desktop | OpenCode as a normal app window |
| 6 | Health check | Doctor: verifies everything, tells you what's broken |
| 7 | Uninstall / clean up | Pick exactly what to remove, with confirmations |
| 8 | Open config folder | Your OpenCode settings (ocproxy URL, tokens, MCP) |
| 9 | How-to + examples | This guide + ready-made video prompts |

The three OpenCode buttons (3/4/5) are the same brain in different clothes - pick the
one you like. Everything opens as a **tab** in Windows Terminal (no window spam).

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
