// apps/cli/src/engine/pm.ts - package-manager fallback chain (npm -> pnpm -> yarn)
// and Node version-manager awareness (mise/asdf/nvm) for PATH sanity.
import { section, row, fmt } from "../ui";

export interface PM {
  name: "npm" | "pnpm" | "yarn";
  install: string;        // human form for cmdLine
  args: string[];         // argv prefix to spawn
}

export function detectPM(): PM | null {
  const has = (c: string) => {
    try {
      return Bun.spawnSync(["which", c], { stdout: "pipe" }).exitCode === 0;
    } catch {
      return false;
    }
  };
  if (has("npm")) return { name: "npm", install: "npm install -g", args: ["npm", "install", "-g"] };
  if (has("pnpm")) return { name: "pnpm", install: "pnpm add -g", args: ["pnpm", "add", "global"] };
  if (has("yarn")) return { name: "yarn", install: "yarn global add", args: ["yarn", "global", "add"] };
  return null;
}

// Node managed by a version manager? (mise/asdf/nvm layouts change npm -g root)
export function nodeViaVersionManager(): { vm: string | null; hint: string | null } {
  const npmPrefix = (() => {
    try {
      const r = Bun.spawnSync(["npm", "config", "get", "prefix"], { stdout: "pipe" });
      return String(r.stdout).trim();
    } catch {
      return "";
    }
  })();
  if (/mise|asdf|\.nvm/.test(npmPrefix)) {
    return { vm: npmPrefix.match(/mise|asdf|\.nvm/)?.[0] ?? "version-manager", hint: npmPrefix };
  }
  return { vm: null, hint: null };
}

// pid lock error detection (uv, docker, etc) + graceful retry
export function isLockError(text: string): boolean {
  return /lock|in-use|waiting for other/i.test(text);
}

export function lockHint(): string {
  return "another process is holding a cache lock - close it or retry in a moment";
}
