# System: the editing MCP servers (what actually cuts video)

All local FFmpeg wrappers. No network, no tokens, don't care which model drives them.

## Roster (wired into OpenCode `mcp.servers.*`)

| Server | Install | Role | Seen version |
|---|---|---|---|
| **cuthol** (core) | npm `cuthol` | editing + HyperFrames motion graphics + skills (10 installed into opencode) + local speech (parakeet) | 0.4.0 |
| **agentcut** | npm `agentcut` | visual timeline studio + MCP | 0.2.40 |
| **kinocut** | `uvx --from kinocut kino --mcp` | 87 guardrailed tools, Video Receipts, Hyperframes/Revideo | 2.4.0 era (now unpinned, rides latest) |
| **yabbe** (optional) | Docker `ghcr.io/natyavidhan/yabbe` + uvx MCP | heavy editing: keyframes, 70+ transitions, roto, tracking, lyrics | — |

## Wiring rules
- cuthol: registered as `node + absolute ...\cuthol\dist\mcp_bin.js` (its own G632 fallback) —
  cmd shim spawning is unreliable
- agentcut: `cmd /c agentcut mcp` (shim-safe)
- kinocut: `uvx --from kinocut kino --mcp` (unpinned = survives upstream releases; `update.ps1`
  clears the uv cache to force a fresh pull)
- Unselected components get their server entries REMOVED from opencode config by setup
- Registration refresh without full setup: `cuthol setup --agent opencode --apply` (update.ps1 does it)

## Known limits (see docs/examples.md too)
- No cloud text-to-video — edits real footage + code-drawn graphics only
- Roto/tracking quality: decent, not AE-tier
- HTML motion graphics render frame-by-frame (minutes of CPU for 60s)
- Output quality ceiling = the driving model (guardrails compensate)

## YABBE specifics
- Needs Docker Desktop → vidagent auto-installs it (winget) + WSL2 platform
  (`wsl --install --no-distribution` — no distro needed, Docker brings its own)
- Unavoidable human steps: one reboot + one first-launch license accept
- Container `yabbe`, volume `yabbe-data`, dashboard `http://localhost:8000`
