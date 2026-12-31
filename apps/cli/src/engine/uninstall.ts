// apps/cli/src/engine/uninstall.ts - uninstall planner with app/data separation.
// Apps (binaries, npm globals, services) are removed by default. User data
// (configs, workspaces, caches) is KEPT by default and only removed when
// explicitly selected (TTY picker), --delete-all, or --data <path> extras.
import type { Manifest } from "../../../../packages/manifest/src/index";
import { safetyOf } from "../../../../packages/core/src/index";
import { homedir } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { extensionDir, extensionFilePaths, extensionForComponent } from "./extensions";

export interface UninstallPart {
  actions: string[];
  paths: string[]; // resolved paths this part touches (shown to the user)
}

export interface UninstallItem {
  id: string;
  label: string;
  kind: string;
  present: boolean;
  confirm?: boolean;
  app: UninstallPart;
  data: UninstallPart;
}

function expand(p: string): string {
  return p.startsWith("~") ? join(homedir(), p.slice(1).replace(/^[\\/]/, "")) : p;
}

function which(cmd: string): boolean {
  return Boolean(Bun.which(cmd));
}

const EXISTING = (paths: string[]) => paths.map(expand).filter((p) => existsSync(p));

export function buildUninstallPlan(m: Manifest, selected: string[]): UninstallItem[] {
  const sel = new Set(selected);
  const items: UninstallItem[] = [];

  for (const e of [...m.apps, ...m.data]) {
    if (selected.length && !sel.has(e.id)) continue;
    const app: UninstallPart = { actions: [], paths: [] };
    const data: UninstallPart = { actions: [], paths: [] };
    let present = false;

    // manifest dataPaths = user data (kept by default). Protected managers
    // (uv/docker/node) never get blanket rm of shared dirs - their data entries
    // are downgraded to notes unless the safety class says solo.
    const safe = safetyOf(e.id);
    const protectedManager = safe && safe.cls !== "solo";
    // manifest dataPaths = user data (kept by default)
    const dataHits = protectedManager ? [] : EXISTING(e.dataPaths ?? []);
    if (dataHits.length) {
      data.paths = dataHits;
      for (const h of dataHits) data.actions.push(`rm -rf ${h}`);
      present = true;
    }
    // manifest paths (when present on app entries) are app-side
    const appPathHits = EXISTING((e as { paths?: string[] }).paths ?? []);
    if (appPathHits.length) {
      app.paths = appPathHits;
      for (const h of appPathHits) app.actions.push(`rm -rf ${h}`);
      present = true;
    }

    switch (e.kind) {
      case "ocproxy":
        if (which("ocproxy")) {
          present = true;
          app.actions.unshift("ocproxy service stop");
          if (which("npm")) app.actions.push("npm uninstall -g @zamdevio/ocproxy");
        }
        break;
      case "npm-uninstall":
        if (which(e.pkg!)) {
          present = true;
          app.actions.push(`npm uninstall -g ${e.pkg}`);
        }
        break;
      case "uv-cache":
        if (which("uv")) {
          present = true;
          // uv is a package manager hosting other tools - per-tool cache clean only,
          // never rm of the shared uv cache/store dirs (safety class: manager)
          app.actions.push(`uv cache clean ${e.pkg}`);
          app.actions.push(`uv tool uninstall ${e.pkg} 2>/dev/null || true`);
        }
        break;
      case "uv-remove":
        if (which("uv") || existsSync(expand("~/.local/bin/uv"))) {
          present = true;
          app.actions.push("rm -f ~/.local/bin/uv ~/.local/bin/uvx");
        }
        break;
      case "docker-remove":
        if (which("docker")) {
          const r = Bun.spawnSync(["docker", "ps", "-a", "--filter", `name=${e.container}`, "--format", "{{.Names}}"]);
          if (String(r.stdout).includes(e.container!)) {
            present = true;
            app.actions.push(`docker rm -f ${e.container}`, `docker volume rm ${e.volume}`);
          }
        }
        break;
      case "claudedriver":
        if (which("claude")) {
          present = true;
          app.actions.push("npm uninstall -g @anthropic-ai/claude-code");
        }
        break;
      case "codexdriver":
        if (which("codex")) {
          present = true;
          app.actions.push("npm uninstall -g @openai/codex");
        }
        break;
      case "extension": {
        const ext = extensionForComponent(e.id);
        if (ext) {
          const files = extensionFilePaths(ext).filter((p) => existsSync(p));
          if (files.length) {
            present = true;
            app.paths = [extensionDir(ext)];
            // only our embedded files are removed; extra user files keep the dir alive
            for (const f of files) app.actions.push(`rm -f ${f}`);
            app.actions.push(`rmdir ${extensionDir(ext)} 2>/dev/null || true`);
          }
        }
        break;
      }
      case "occli":
        if (which("opencode") || existsSync(expand("~/.local/bin/opencode"))) {
          present = true;
          app.actions.push("npm uninstall -g @opencode/cli 2>/dev/null || true", "rm -f ~/.local/bin/opencode");
        }
        break;
      default:
        // win32-era kinds (nsis/winget) have no portable removal - skip silently
        break;
    }

    if (present || (selected.length && sel.has(e.id))) {
      items.push({
        id: e.id,
        label: e.label,
        kind: e.kind,
        present,
        confirm: (e as { confirm?: boolean }).confirm,
        app: app.actions.length ? app : { actions: ["(nothing on this machine)"], paths: [] },
        data,
      });
    }
  }
  // honesty: requested ids that matched nothing get an explicit skip row
  if (selected.length) {
    const known = new Set(items.map((i) => i.id));
    for (const id of selected) {
      if (!known.has(id)) {
        items.push({
          id, label: id, kind: "unknown", present: false, confirm: false,
          app: { actions: [], paths: [] }, data: { actions: [], paths: [] },
        });
      }
    }
  }
  return items;
}
