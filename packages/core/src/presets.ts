// packages/core/src/presets.ts - uninstall safety model (shared).
// System/package-manager-owned tools (uv, docker, node) are PROTECTED by default:
// they may host other packages/containers, so we never rm their data dirs blindly.
// Solo CLIs (opencode, ocproxy, cuthol, agentcut) are safe to fully remove.
export interface SafetyClass {
  id: string;
  cls: "solo" | "manager" | "runtime";
  note: string;
}

export const SAFETY: SafetyClass[] = [
  { id: "uvtool", cls: "manager", note: "uv manages python tools (kinocut etc) - data dirs shared, only cache-clean per-tool" },
  { id: "dockerapp", cls: "runtime", note: "docker hosts containers from other apps - container+volume only, never daemon data" },
  { id: "node", cls: "runtime", note: "node hosts global packages from many sources - never remove its install" },
  { id: "ffmpeg", cls: "solo", note: "system binary via apt/brew - removal is apt/brew's job" },
  { id: "opencode", cls: "solo", note: "solo cli - config+data can be removed safely" },
  { id: "ocproxy", cls: "solo", note: "solo cli - config+data can be removed safely" },
  { id: "cuthol", cls: "solo", note: "solo npm cli" },
  { id: "agentcut", cls: "solo", note: "solo npm cli - workspace data is user projects (kept by default)" },
];

export function safetyOf(id: string): SafetyClass | undefined {
  return SAFETY.find((s) => s.id === id);
}

export function isProtected(id: string): boolean {
  return safetyOf(id)?.cls !== "solo";
}
