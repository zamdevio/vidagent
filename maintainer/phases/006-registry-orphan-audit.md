# Phase 006 — Registry orphan audit

**Status:** planned

## Context
We hit this live: OpenCode Desktop's uninstaller left an "OpenCode" registry uninstall key
behind (swept manually). The uninstaller now sweeps keys matching each removed app, but
orphans from OTHER tools (or pre-vidagent installs) linger invisibly.

## Plan
1. doctor.ps1: new "orphans" section — uninstall registry keys whose DisplayName matches
   vidagent-managed apps but whose install dir no longer exists
2. Uninstaller: an "Orphans" pseudo-item that lists + sweeps them on confirmation
3. Log to `%TEMP%\vidagent-audit.txt` for post-mortem

## Acceptance
- `doctor` reports zero orphaned entries on a clean machine
