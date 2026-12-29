# packages/manifest

The **cross-platform manifest contract** for both vidagent editions.

| File | Consumer | Status |
|---|---|---|
| `components.json` | Bun engine (`apps/cli`) — **canonical, edit this** | ✅ zod-validated |
| `platforms/win32/config/components.psd1` | win32 PowerShell edition | ⚙️ **GENERATED** — `bun run manifest:gen` |

## The one rule
Edit `components.json`, then run `bun run manifest:gen` to regenerate the psd1 mirror.
Never hand-edit the psd1. `bun run manifest:check` validates the contract.

## Tooling (stage 1 ✅)
| Tool | What | Verify |
|---|---|---|
| `src/schema.ts` | zod contract: shapes, kinds, per-section id uniqueness | `bun test packages/manifest/` |
| `src/validate.ts` | loads + validates + prints platform-gated summary | `bun run manifest:check` |
| `src/gen-psd1.ts` | JSON → PSD1 mirror generator (single-quote escaping, `$null`/`@()`/`@{}`) | round-tripped through `Import-PowerShellDataFile` — equivalent |

## Parity matrix (kind → portable status)

| Kind | Portable | Notes |
|---|---|---|
| `tool` | ✅ engine | installers: win32 uses winget/choco; **stage 2**: brew/apt entries |
| `npm` | ✅ | `pkg` + `setupArgs` |
| `opencode` | ✅ stage 2 | install chain differs per OS (npm/zip everywhere, no winget) |
| `uvx` | ✅ | uv is cross-platform |
| `docker` | ⚠️ partial | engine portable; **Docker Desktop auto-install is win32** (linux: docker engine pkg, stage 2) |
| `speech` | ✅ | cuthol-managed engines |
| `ocproxy` | ✅ | release binary: install.ps1 (win) / install.sh (linux+mac) both exist upstream |
| `claudedriver` / `codexdriver` | ✅ | npm + env/config files, no OS-specific surface |
| `desktop` | 🚧 | win32 Tauri NSIS done; linux .deb/AppImage + mac dmg exist upstream (stage 2) |
| `winget` / `nsis` / `occli` | 🔒 win32-only | registry/MSI domain |
| `winget-uninstall` / `uv-remove` | 🔒 win32-only | |

`_meta.platforms` in `components.json` encodes the gates; `isPortableKind()` enforces them
at runtime (doctor marks gated components `[win32-only]`).
