# agentcut (visual studio) — maintainer notes

## Facts
- **Version seen:** 0.2.40 (npm `agentcut`)
- Studio = **browser app** at `agentcut.synteq.app/studio`; local `agentcut` process runs a
  **bridge** on `http://127.0.0.1:<random port>` (seen 32118)
- Workspace: `%USERPROFILE%\Agentcut` — projects live here, shared between the Studio UI and
  the MCP server instance
- npm shims: `agentcut` + `.cmd` + `.ps1` (see windows-quirks: always resolve `.cmd`, never `.ps1`)

## Two integration lanes (do not confuse)
1. **Studio chat (built-in drivers):** only `claude` and `codex` CLIs. Banner:
   "No coding agent is installed on this computer" = its OWN driver missing, NOT a setup error.
   Solved by vidagent's `claudedriver` / `codexdriver` components.
2. **MCP route (what vidagent wires):** `agentcut mcp` as a local MCP server — OpenCode drives
   projects through MCP tools; the Studio UI does NOT need to be running for the agent to work.

## Quirks
- Studio chat drives Claude Code / Codex CLIs; vidagent installs both for free and
  env-wires them through ocproxy (or their own subscriptions). Both are also direct editors:
  install/wire seeds cuthol skills + vidagent playbook + agentcut/kinocut/yabbe MCP entries.
  `vidagent claude|codex` launches zero-write sessions; `vidagent new` bootstraps projects.
- Opening the Studio separately (button 2) creates/uses the same workspace the MCP instance
  uses → refresh the browser page to see agent edits land on the timeline
- "Connected" pill in the toolbar = bridge OK; the red banner is unrelated to bridge health
