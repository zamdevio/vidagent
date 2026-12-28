# Decision 0002 — Never launch terminals via wt.exe

**Date:** 2026-12-28 · **Status:** accepted

## Context
Buttons opened log consoles via `wt -w 0 nt ...`. When the caller was a hidden,
console-less PowerShell (phase-1 GUI), the wt.exe single-instance handshake could **close
the user's entire terminal app** — all tabs gone. Also `ShowWindow(HIDE)` on WT's
pseudo-console handle blanks the window (separate bug, same area).

## Decision
`Open-InTerminal` uses plain `Start-Process powershell -NoExit -EncodedCommand` and relies
on Windows 11 default-terminal handoff (lands as a WT tab when WT is the default terminal).
Console hide/show is guarded by window-class detection (`ConsoleWindowClass` only).

## Consequences
- No wt.exe dependency; works identically on WT/conhost/other defaults
- Tab-into-existing-window is best-effort (handoff), not guaranteed — acceptable trade
- `-EncodedCommand` (Base64) everywhere: wt treated `;` as a command separator, quoting
  hell eliminated
