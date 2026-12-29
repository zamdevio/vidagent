# Phase 007 — vidagent portable core (Bun CLI) + cross-platform GUI

**Status: IN PROGRESS (stage 1 COMPLETE 2026-12-29; see decision 0005). Stages 2+
gated on ocproxy translation release + phases 002/004/005/006 closure.**

## Context
vidagent today is Windows-native PowerShell: WinForms choosers, winget, registry,
Windows Terminal handoff. That is the right tool for THAT platform and it works.
The open question: dedicated cross-platform CLI (`vidagent` on Linux/macOS/Windows) —
and if so, in bash or Bun/TS.

## Options considered

### A. Bash port — REJECTED
No single-binary story, weak JSON/config handling, no GUI path, zero code sharing with
ocproxy (which is Bun/TS), and every platform quirk becomes a shellif branch. Bash earns
one job only: the `install.sh` bootstrap (already ocproxy's pattern).

### B. Full Bun rewrite — REJECTED (for now)
Throws away ~1.5k lines of battle-tested Windows logic (registry, NSIS, WT handoff,
allow-scripts scars) that took a session of live fire to earn. Big-bang rewrites are the
drift trap at project scale.

### C. Bun "portable core" + PowerShell stays as the Windows native edition — RECOMMENDED
The engine (manifest, install/repair, config writing, doctor, upgrade, MCP wiring) is
platform-neutral. Only the *surfaces* differ per platform:
- Windows: winget, registry, NSIS, WinForms/WT — PowerShell is the native comfort layer
- All platforms: the engine + a **local web dashboard** as the GUI (ocproxy already proved
  the dashboard pattern beats WinForms for cross-platform)

## The manifest migration (the actual keystone)
`components.psd1` → `components.json`. JSON is native to Bun, kills the PSD1 `~`
placeholder hack, and lets one manifest drive both editions. The `kind` dispatchers stay
as the platform-gate boundary:
- cross-platform kinds: npm, uvx, docker, opencode, speech (engine)
- windows-only kinds: winget, nsis, occli/registry paths, desktop (PS layer, `platforms: ["win32"]` tag)

## Staged plan
1. **Stage 0 (gates):** ocproxy translation shipped; phases 002/004/005/006 closed; PS repo green
2. **Stage 1:** `components.json` schema + converter (psd1 → json one-time) + parity matrix doc
   (every PS kind → bun equivalent or "windows-only")
3. **Stage 2:** `vidagent` Bun CLI: `install / uninstall / doctor / update / upgrade / mcp wiring`
   reading the JSON manifest — parity with the PS engine, `bun test` port of the quirks
   (shim resolution, allow-scripts, stale PATH equivalents per platform)
4. **Stage 3:** local web dashboard GUI (chooser, uninstaller picker, doctor view, pair flow)
   replacing WinForms — served by the CLI, like ocproxy's dashboard
5. **Stage 4:** Windows PS edition slims to thin wrappers (launcher.bat → dashboard; registry/winget
   helpers stay PS, invoked by the CLI where needed)
6. **Stage 5:** install scripts per platform (`install.ps1` exists, add `install.sh`) +
   release binaries via `bun build --compile` (ocproxy pattern) —
   **expanded into phase 008-distribution-pipeline.md (npm `vidagent`, 5-target
   artifacts, SHA256SUMS, install.sh/ps1, CLI-native upgrade)**

## Risks
- **Two brains:** during transition, the JSON manifest + parity matrix doc is the single
  source of truth; PS flows read the JSON (converter) so there is never two manifests
- **GUI regression on Windows mid-transition:** stage 3 lands BEFORE stage 4 slims PS
- **Linux/mac upstream diffs:** winget absent → per-platform installers in the manifest
  (brew/apt entries per kind), registry kinds are win32-gated
- **Scope creep:** stages are separate releases; a stage that stalls parks, doesn't block

## Non-goals
- Dropping Windows as first-class (it stays the flagship)
- A bash edition
- Big-bang rewrite

## Acceptance (per stage, gated)
1. Bun CLI performs a complete install/uninstall/doctor cycle on Linux from the same manifest
2. Dashboard chooser drives the same engine with zero terminal
3. Windows behavior byte-for-byte unchanged during transition (doctor is the referee)
