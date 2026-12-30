// apps/cli/src/engine/uninstall.ts - portable uninstall: plan + execute from the manifest.
// Parity target: platforms/win32/core/uninstall.ps1 (presence detection included).
import type { Manifest } from "../../../../packages/manifest/src/index";
import { homedir } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";

export interface UninstallItem {
  id: string;
  label: string;
  kind: string;
  present: boolean;
  confirm?: boolean;
  actions: string[]; // human-readable removal steps the runner executes
}

function expand(p: string): string {
  return p.startsWith("~") ? join(homedir(), p.slice(1).replace(/^[\\/]/, "")) : p;
}

function which(cmd: string): boolean {
  try {
    const r = Bun.spawnSync(["which", cmd], { stdout: "pipe", stderr: "pipe" });
    return r.exitCode === 0;
  } catch {
    return false;
  }
}

export function buildUninstallPlan(m: Manifest, selected: string[]): UninstallItem[] {
  const sel = new Set(selected);
  const items: UninstallItem[] = [];
  for (const section of ["apps", "data"] as const) {
    for (const e of m[section]) {
      if (selected.length && !sel.has(e.id)) continue;
      const actions: string[] = [];
      let present = false;

      if (e.paths?.length) {
        const hits = e.paths.map(expand).filter((p) => existsSync(p));
        present = hits.length > 0;
        for (const h of hits) actions.push(`rm -rf ${h}`);
      }
      switch (e.kind) {
        case "ocproxy":
          if (which("ocproxy")) {
            present = true;
            actions.unshift("ocproxy service stop");
          }
          if (which("npm")) actions.push("npm uninstall -g @zamdevio/ocproxy");
          break;
        case "npm-uninstall":
          if (which(e.pkg!)) {
            present = true;
            actions.push(`npm uninstall -g ${e.pkg}`);
          }
          break;
        case "uv-cache":
          if (which("uv")) {
            present = true;
            actions.push(`uv cache clean ${e.pkg}`);
          }
          break;
        case "uv-remove":
          if (which("uv") || existsSync(expand("~/.local/bin/uv"))) {
            present = true;
            actions.push("rm -f ~/.local/bin/uv ~/.local/bin/uvx");
          }
          break;
        case "docker-remove":
          if (which("docker")) {
            const r = Bun.spawnSync(["docker", "ps", "-a", "--filter", `name=${e.container}`, "--format", "{{.Names}}"]);
            if (String(r.stdout).includes(e.container!)) {
              present = true;
              actions.push(`docker rm -f ${e.container}`, `docker volume rm ${e.volume}`);
            }
          }
          break;
        case "claudedriver":
          if (which("claude")) {
            present = true;
            actions.push("npm uninstall -g @anthropic-ai/claude-code", "unset ANTHROPIC_BASE_URL ANTHROPIC_AUTH_TOKEN");
          }
          break;
        case "codexdriver":
          if (which("codex")) {
            present = true;
            actions.push("npm uninstall -g @openai/codex", "unset OCPROXY_API_KEY");
          }
          break;
        case "occli":
          if (which("opencode") || existsSync(expand("~/.local/bin/opencode"))) {
            present = true;
            actions.push("npm uninstall -g @opencode/cli 2>/dev/null || true", "rm -f ~/.local/bin/opencode");
          }
          break;
      }
      if (present || (selected.length && sel.has(e.id))) {
        items.push({
          id: e.id, label: e.label, kind: e.kind, present, confirm: (e as { confirm?: boolean }).confirm,
          actions: actions.length ? actions : ["(already absent - nothing to do)"],
        });
      }
    }
  }
  return items;
}
