// packages/core/src/lane.ts - brain-lane presets (shared by CLI and web).
// A preset = which agent client(s) drive the MCPs + exactly the deps it needs.
// The installer installs preset deps, not "everything".
export interface LanePreset {
  id: string;
  name: string;
  summary: string;
  detail: string[];
  // component ids from the manifest that this preset requires
  components: string[];
  // drivers this preset wires (lane B only)
  drivers: Array<"claude" | "codex">;
  needsOcproxy: boolean;
  badge?: string;
}

export const LANES: LanePreset[] = [
  {
    id: "a",
    name: "OpenCode CLI (built-in free-lane)",
    summary: "Free to start, zero config. OpenCode drives the MCPs directly.",
    detail: [
      "Free-lane is built into OpenCode itself - test the whole workflow at $0.",
      "Native opencode-go support (OpenCode's own $10/mo plan) when you want more.",
      "MCP servers are wired into OpenCode's config; you talk in the TUI/Web/Desktop.",
      "One install, no extra services.",
    ],
    components: ["node", "uv", "opencode", "cuthol", "agentcut", "kinocut", "tts"],
    drivers: [],
    needsOcproxy: false,
    badge: "recommended first",
  },
  {
    id: "b-claude",
    name: "ocproxy hub + Claude Code",
    summary: "Drive the same lanes from Claude Code (anthropic wire via ocproxy).",
    detail: [
      "ocproxy routes Claude's anthropic-format requests to free-lane / opencode-go / any provider.",
      "Claude Code CLI is installed and env-wired to the hub.",
      "OpenCode optional - the hub serves both.",
    ],
    components: ["node", "uv", "cuthol", "agentcut", "kinocut", "ocproxy", "claudedriver", "tts"],
    drivers: ["claude"],
    needsOcproxy: true,
  },
  {
    id: "b-codex",
    name: "ocproxy hub + Codex CLI",
    summary: "Drive the same lanes from Codex (openai wire via ocproxy).",
    detail: [
      "ocproxy routes Codex's openai-format requests to your lanes.",
      "Codex CLI is installed and wired via ~/.codex/config.toml.",
      "Good when your upstream is openai-compatible (freeai.com and friends).",
    ],
    components: ["node", "uv", "cuthol", "agentcut", "kinocut", "ocproxy", "codexdriver", "tts"],
    drivers: ["codex"],
    needsOcproxy: true,
  },
  {
    id: "b-both",
    name: "ocproxy hub + Claude and Codex",
    summary: "Both clients on the same hub - one lane set, every client.",
    detail: [
      "Same as the individual hub lanes, plus both drivers.",
      "One opencode-go plan can power OpenCode + Claude + Codex simultaneously.",
    ],
    components: ["node", "uv", "cuthol", "agentcut", "kinocut", "ocproxy", "claudedriver", "codexdriver", "tts"],
    drivers: ["claude", "codex"],
    needsOcproxy: true,
  },
];

export function laneById(id: string | undefined): LanePreset | undefined {
  return LANES.find((l) => l.id === id);
}
