# System: the component manifest (`config/components.psd1`)

The manifest is the **single source of truth**. Five flows read it: setup chooser, installer,
config writer, doctor, uninstaller. Adding a component = one entry (plus a `kind` branch if new).

## Sections
| Section | Purpose |
|---|---|
| `core` | Always installed: node, uv, ffmpeg, opencode (V2), cuthol (+ their MCP entries) |
| `optional` | Chooser items: speech, agentcut, kinocut, yabbe, desktop, ocproxy, claudedriver, codexdriver |
| `apps` | Uninstaller items (tools) |
| `data` | Uninstaller items (user data — configs, workspaces) |

## Fields
| Field | Used by | Meaning |
|---|---|---|
| `id` / `label` | all | identity + display |
| `kind` | all | dispatch key (see below) |
| `installers` | tool | ordered fallback list: `winget` / `choco` / `uvscript` / `ffmpegzip` |
| `verifyArgs` / `verify` | tool/npm/uvx | post-install health probe |
| `pkg` + `setupArgs` | npm | npm package + post-install command (e.g. cuthol setup) |
| `mcp` | core/optional | `{ command, env }` written into `mcp.servers.<id>`; `<cutholBin>` placeholder resolves to node+absolute path |
| `default` | optional | pre-checked in the chooser |
| `checkCmd` | apps/data | presence probe for the uninstall picker |
| `regMatch` | apps | registry-uninstall-entry probe (survives PATH staleness) |
| `paths` | paths-kind | user-relative (`~\...`) dirs to detect/remove |
| `confirm` | apps | double-confirmation dialog (Node.js, Docker) |
| `container`/`volume`/`image`/`port` | docker | YABBE container lifecycle |
| `dockerWinget` | docker | auto-install Docker Desktop when missing |
| `url` | desktop | Tauri/NSIS installer download |
| `procMatch` / `dir` | nsis | process-kill pattern + leftover dir sweep |

## Kinds
Setup: `tool` `npm` `opencode` `uvx` `docker` `desktop` `speech` `ocproxy` `claudedriver` `codexdriver`
Uninstall: `occli` `nsis` `npm-uninstall` `uv-cache` `paths` `docker-remove` `winget-uninstall` `uv-remove` `ocproxy` `claudedriver` `codexdriver`

## Invariants
- `paths` arrays must be PSD1-safe: `~` prefix (no `$env:` in PSD1) — expanded via `Expand-Home`
- Presence detection order: paths → checkCmd → regMatch → kind-specific → **$false**
  (never truthy-array defaults — bug v1.0.1-era, see windows-quirks)
- Unselected components get their MCP entries REMOVED from opencode config on every setup run
