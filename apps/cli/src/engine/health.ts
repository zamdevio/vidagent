// apps/cli/src/engine/health.ts - component health probing (Ensure-Tool parity).
// Install flow: probe first -> healthy steps SKIP, present-but-broken RECOVER,
// absent INSTALL. No duplicate work on stable builds.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { embeddedExtensionState } from "./extensions";

export interface Health {
  present: boolean;
  healthy: boolean;
  detail: string;
}

function run(cmd: string[]): { code: number; out: string } {
  try {
    const p = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" });
    return { code: p.exitCode ?? 1, out: `${String(p.stdout)}${String(p.stderr)}`.trim() };
  } catch {
    return { code: 1, out: "" };
  }
}

function which(cmd: string): string | null {
  return Bun.which(cmd);
}

// health probe per component id/kind; ocproxy uses its `version` subcommand
function probeCmd(id: string, kind: string): string[] | null {
  switch (kind) {
    case "ocproxy":
      return ["ocproxy", "version"];
    case "opencode":
      return ["opencode", "--version"];
    case "claudedriver":
      return ["claude", "--version"];
    case "codexdriver":
      return ["codex", "--version"];
    case "npm":
    case "tool":
    case "speech":
      return [id, "--version"];
    default:
      return null;
  }
}

export function probeComponent(id: string, kind: string, container?: string): Health {
  if (kind === "extension") {
    const st = embeddedExtensionState(id);
    return { present: st.present, healthy: st.healthy, detail: st.detail };
  }
  // uvx and docker kinds probe their RUNTIME, not a binary on PATH
  if (kind === "uvx") {
    const uv = which("uv");
    return uv
      ? { present: true, healthy: true, detail: "runtime-fetched via uv" }
      : { present: false, healthy: false, detail: "uv not installed" };
  }
  if (kind === "docker") {
    if (!which("docker")) return { present: false, healthy: false, detail: "docker not installed" };
    if (!container) return { present: true, healthy: false, detail: "no container specified" };
    const r = run(["docker", "ps", "--filter", `name=${container}`, "--format", "{{.Names}}"]);
    const running = r.out.includes(container);
    return {
      present: true, healthy: running,
      detail: running ? `container ${container} running` : `container ${container} not running`,
    };
  }

  const bin = kind === "claudedriver" ? "claude" : kind === "codexdriver" ? "codex" : id;
  const path = which(bin);
  if (!path) return { present: false, healthy: false, detail: "not found on PATH" };

  switch (kind) {
    case "speech": {
      // parakeet lands in ~/.cache/hyperframes/parakeet (whisper: ~/.cuthol/local-speech)
      const installed = existsSync(join(homedir_safe(), ".cache", "hyperframes", "parakeet")) ||
                        existsSync(join(homedir_safe(), ".cuthol", "local-speech"));
      return { present: true, healthy: installed, detail: installed ? "engine installed" : "engine not downloaded - vidagent install --id speech" };
    }
    default: {
      const cmd = probeCmd(id, kind);
      if (!cmd) return { present: true, healthy: false, detail: "no probe defined" };
      let r = run(cmd);
      if (r.code !== 0 && id === "ffmpeg") {
        // some ffmpeg builds reject --version (double dash); retry the classic form
        r = run(["ffmpeg", "-version"]);
      }
      const semver = r.out.match(/\d+\.\d+(\.\d+)?/);
      return {
        present: true,
        healthy: r.code === 0,
        detail: r.code === 0 ? (semver ? `${bin} ${semver[0]}` : `${bin} ok`) : `probe failed (exit ${r.code})`,
      };
    }
  }
}

function homedir_safe(): string {
  return require("node:os").homedir();
}
