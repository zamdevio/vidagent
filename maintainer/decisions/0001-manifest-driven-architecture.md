# Decision 0001 — Manifest-driven architecture

**Date:** 2026-12-28 · **Status:** accepted

## Context
v1 setup scripts had component lists, install commands, verify steps and uninstall actions
copy-pasted across setup.ps1 / uninstall.ps1 / doctor. The `Ok`-function-missing bug proved
the copy-paste model fails silently.

## Decision
One `config/components.psd1` manifest + `core/lib/*` dot-sourced helpers. Every flow
(chooser, install, verify, config writer, doctor, uninstaller) reads the same entries.

## Consequences
- Adding a component = one manifest entry (+ one `kind` branch per new kind, only if truly new)
- Shared helpers exist once (bug class eliminated)
- PSD1 constraint: no `$env:` → `~` placeholder + `Expand-Home`
- Flows stay readable; the manifest is user-editable documentation too
