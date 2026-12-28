# Phase 003 — Progress coverage for every long step

**Status:** planned

## Current state
- `Invoke-VidDownload`: % + MB every 5% (Desktop installer, ffmpeg zip, self-upgrade zip)
- winget: shows its own progress bar (seen with Docker Desktop 591 MB)
- cuthol speech: streamed via Tee-Object, spinner junk filtered, envelope parsed on failure

## Gaps
1. **npm global installs** — silent with `| Out-Null`. Try `npm install -g pkg --loglevel info`
   streamed through a compactor, or at minimum print "downloading ~N MB..." estimates per package
2. **uvx first fetch** (kinocut) — uv's progress goes to stderr; test `uvx -v` streaming or
   pre-warm with `uv tool install kinocut` showing its progress
3. **ocproxy install.ps1** — streams its own lines already (kept); verify its internal
   release download reports progress on slow links
4. **winget** — investigate `--disable-interactivity` + winget's progress plumbing for
   packages that stall silently

## Acceptance
- No silent step longer than ~30s without output on a 20 Mbit link
