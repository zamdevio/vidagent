# packages/manifest

The **cross-platform manifest contract** for both vidagent editions.

| File | Consumer | Status |
|---|---|---|
| `components.json` | Bun engine (`apps/cli`, phase 007) | canonical going forward |
| `platforms/win32/config/components.psd1` | win32 PowerShell edition | mirror during transition |

## Rules
- `components.json` is **canonical**. The psd1 mirror exists because the win32 flows read
  PSD1 today; keep both in sync until the PS edition is retired (phase 007 stage 4).
- Add/change components in `components.json` first, then mirror to the psd1
  (same shape: `core`, `optional`, `apps`, `data`).
- Paths use the `~` prefix convention (expanded per-platform at runtime).
- `_meta.platforms` gates kinds per OS — `winget`/`nsis`/`occli`/`desktop` kinds are
  win32-only; the engine kinds (npm/uvx/docker/speech/ocproxy/tool) are portable.

## Stage 1 next steps (phase 007)
- [ ] zod/schema validation of `components.json` (+ `bun test` for the contract)
- [ ] psd1→json automated converter (replaces the one-time mechanical copy)
- [ ] parity matrix: every win32 kind → portable equivalent (or explicit win32 gate)
- [ ] `apps/cli` reads only `components.json` for doctor/install/uninstall
