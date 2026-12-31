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
| `pkg` | npm/extension | npm package name (or embedded extension component id) |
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
Setup: `tool` `npm` `opencode` `uvx` `docker` `desktop` `speech` `ocproxy` `claudedriver` `codexdriver` `extension`
Uninstall: `occli` `nsis` `npm-uninstall` `uv-cache` `paths` `docker-remove` `winget-uninstall` `uv-remove` `ocproxy` `claudedriver` `codexdriver` `extension`

### `extension` kind (`tts` component)
- `tts` embeds the 4-file edge-tts provider under `packages/extensions/tts-command/`
  into the CLI bundle (`apps/cli/src/assets.ts` text imports); install writes
  `~/.cuthol/extensions/tts-command/` with file-set comparison, health validates the
  files + manifest, doctor shows state, uninstall removes only the 4 managed files and
  the folder if empty (`rmdir` only succeeds on an empty dir). Included in every lane
  preset; the provider uses `uv run --no-project --with edge-tts python ...`
  (free/keyless/online). The project default provider is set by `vidagent new` via
  `cuthol speech providers --tts ext:tts-command`.

### `setupArgs` removed (decision)
The dead manifest `setupArgs` field was removed from `components.json` and the zod
schema. vidagent calls `cuthol setup --agent <opencode|claude-code|codex> --apply`
itself in `engine/agent-setup.ts` so agent selection, home-dir creation, backups and
failure handling are controlled per agent. cuthol owns its own MCP entry; vidagent owns
agentcut/kinocut/yabbe. Driver labels now read "AI agent for direct editing + agentcut
Studio chat" (not Studio-only).

## Invariants
- `paths` arrays must be PSD1-safe: `~` prefix (no `$env:` in PSD1) — expanded via `Expand-Home`
- Presence detection order: paths → checkCmd → regMatch → kind-specific → **$false**
  (never truthy-array defaults — bug v1.0.1-era, see windows-quirks)
- Unselected components get their MCP entries REMOVED from opencode config on every setup run
