// apps/cli/src/engine/plan.ts - install planner: components.json -> ordered, platform-gated steps.
// Pure function (platform injected) so the whole matrix is testable without a real OS.
import type { Manifest, Component } from "../../../../packages/manifest/src/index";
import { isPortableKind } from "../../../../packages/manifest/src/index";

export type Platform = "linux" | "darwin" | "win32";

export interface PlanAction {
  type: "npm-install" | "script" | "apt" | "brew" | "docker-run" | "winget" | "extension" | "note";
  pkg?: string;
  url?: string;
  lines?: string[];
}

export type StepStatus = "install" | "recover" | "skip" | "none";

export interface PlanStep {
  id: string;
  kind: string;
  title: string;
  actions: PlanAction[];
  status?: StepStatus;   // set by the installer after health probing
  healthDetail?: string; // probe result line
}

export interface SkippedEntry {
  id: string;
  reason: string;
}

export interface InstallPlan {
  steps: PlanStep[];
  skipped: SkippedEntry[];
}

// install order: node unlocks npm-based tools; uv unlocks uvx kinds; docker last.
const ORDER: Record<string, number> = {
  node: 0, uv: 1, ffmpeg: 2, opencode: 3, cuthol: 4, agentcut: 5,
  ocproxy: 6, claudedriver: 7, codexdriver: 8, kinocut: 9, speech: 10, tts: 11, yabbe: 12, desktop: 13,
};

function aptOrBrew(platform: Platform, pkg: string): PlanAction {
  return platform === "darwin" ? { type: "brew", pkg } : { type: "apt", pkg };
}

// per-platform installer for the engine-managed core tools
function coreInstaller(id: string, platform: Platform): PlanAction | null {
  switch (id) {
    case "node":
      if (platform === "darwin") return { type: "brew", pkg: "node" };
      if (platform === "win32") return { type: "winget", pkg: "OpenJS.NodeJS.LTS" };
      return { type: "apt", pkg: "nodejs" };
    case "uv":
      return { type: "script", url: platform === "win32" ? "https://astral.sh/uv/install.ps1" : "https://astral.sh/uv/install.sh" };
    case "ffmpeg":
      if (platform === "darwin") return { type: "brew", pkg: "ffmpeg" };
      if (platform === "win32") return { type: "winget", pkg: "Gyan.FFmpeg" };
      return { type: "apt", pkg: "ffmpeg" };
    case "opencode":
      return platform === "win32"
        ? { type: "npm-install", pkg: "opencode-ai" }
        : { type: "script", url: "https://opencode.ai/install" };
    default:
      return null;
  }
}

export interface PlanOptions {
  platform: Platform;
  selected?: string[]; // component ids; empty = everything (core always, all optional)
  force?: boolean;
}

export interface InstallPlan {
  steps: PlanStep[];
  skipped: SkippedEntry[];
}

export function buildInstallPlan(m: Manifest, opts: PlanOptions): InstallPlan {
  const steps: PlanStep[] = [];
  const skipped: SkippedEntry[] = [];
  const explicit = new Set(opts.selected && opts.selected.length ? opts.selected : []);
  const want = (id: string) => explicit.size === 0 || explicit.has(id);

  const allById = new Map<string, Component>();
  for (const c of [...m.core, ...m.optional]) allById.set(c.id, c);

  // selection: chosen ids (or all when no selection), plus auto-needed core deps
  const chosen = new Set<string>();
  for (const id of allById.keys()) if (want(id)) chosen.add(id);
  const needsNode = [...chosen].some((id) => {
    const c = allById.get(id);
    return c && (c.kind === "npm" || c.kind === "claudedriver" || c.kind === "codexdriver" ||
      (c.kind === "opencode" && opts.platform === "win32"));
  });
  const needsUv = [...chosen].some((id) => {
    const k = allById.get(id)?.kind;
    return k === "uvx" || k === "extension";
  });
  if (needsNode) chosen.add("node"); // npm-based tools depend on node
  if (needsUv || explicit.size === 0) chosen.add("uv"); // uvx kinds depend on uv

  for (const id of chosen) {
    const c = allById.get(id);
    if (!c) {
      // unknown id in --id list: never silently vanish
      skipped.push({ id, reason: "unknown component id (not in the manifest)" });
      continue;
    }
    const actions: PlanAction[] = [];

    if (!isPortableKind(c.kind)) {
      skipped.push({ id, reason: `${c.kind} has no portable installer (platform-specific)` });
      continue;
    }

    if (c.kind === "tool") {
      const a = coreInstaller(c.id, opts.platform);
      if (a) actions.push(a);
      else {
        skipped.push({ id, reason: `no portable installer for core tool '${id}' yet` });
        continue;
      }
    } else {
      switch (c.kind) {
        case "opencode":
          actions.push(opts.platform === "win32"
            ? { type: "npm-install", pkg: "opencode-ai" }
            : { type: "script", url: "https://opencode.ai/install" });
          break;
        case "npm":
          actions.push({ type: "npm-install", pkg: c.pkg! });
          break;
        case "uvx":
          break; // runtime-fetched by uv; nothing to install
        case "docker":
          actions.push({ type: "docker-run", pkg: c.image! });
          break;
        case "ocproxy":
          actions.push({
            type: "script",
            url: `https://raw.githubusercontent.com/zamdevio/ocproxy/main/scripts/${opts.platform === "win32" ? "install.ps1" : "install.sh"}`,
          });
          break;
        case "claudedriver":
        case "codexdriver":
          actions.push({
            type: "npm-install",
            pkg: c.kind === "claudedriver" ? "@anthropic-ai/claude-code" : "@openai/codex",
          });
          actions.push({
            type: "note",
            lines: [`finish wiring with: vidagent wire ${c.kind === "claudedriver" ? "claude" : "codex"}`],
          });
          break;
        case "speech":
          actions.push({ type: "cuthol-speech" });
          break;
        case "extension":
          actions.push({ type: "extension", pkg: c.id });
          break;
        case "desktop":
          skipped.push({ id, reason: "desktop installers land in an upcoming slice (.deb/AppImage upstream)" });
          continue;
        default:
          skipped.push({ id, reason: `kind '${c.kind}' has no portable installer yet` });
          continue;
      }
    }
    steps.push({ id, kind: c.kind, title: c.label, actions });
  }

  steps.sort((a, b) => (ORDER[a.id] ?? 50) - (ORDER[b.id] ?? 50));
  return { steps, skipped };
}

const STATUS_TAG: Record<string, string> = {
  install: "[install]",
  recover: "[recover]",
  skip: "[skip healthy]",
  none: "[none needed]",
};

export function planToText(plan: InstallPlan): string {
  const lines: string[] = [];
  for (const s of plan.steps) {
    const tag = s.status ? `  ${STATUS_TAG[s.status] ?? ""}${s.healthDetail ? ` ${s.healthDetail}` : ""}` : "";
    lines.push(`  + ${s.id} (${s.kind})${tag}`);
    for (const a of s.actions) {
      if (a.type === "npm-install") lines.push(`      npm i -g ${a.pkg}`);
      else if (a.type === "script") lines.push(a.url?.endsWith(".ps1") ? `      irm ${a.url} | iex` : `      curl -fsSL ${a.url} | bash`);
      else if (a.type === "winget") lines.push(`      winget install --id ${a.pkg} -e`);
      else if (a.type === "apt") lines.push(`      sudo apt install -y ${a.pkg}`);
      else if (a.type === "brew") lines.push(`      brew install ${a.pkg}`);
      else if (a.type === "docker-run") lines.push(`      docker run ${a.pkg}`);
      else if (a.type === "extension") lines.push(`      install embedded extension -> ~/.cuthol/extensions/tts-command/`);
      else if (a.type === "note") for (const l of a.lines ?? []) lines.push(`      note: ${l}`);
    }
  }
  for (const s of plan.skipped) lines.push(`  - ${s.id}: ${s.reason}`);
  return lines.join("\n");
}
