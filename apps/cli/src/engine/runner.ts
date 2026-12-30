// apps/cli/src/engine/runner.ts - executes plan actions with streamed output.
import type { PlanAction } from "./plan";

const RUN_SNIPPETS: Array<{ url: string; bash: string }> = [];

function sh(cmd: string, args: string[], cwd?: string) {
  return Bun.spawn([cmd, ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, DEBIAN_FRONTEND: "noninteractive" },
  });
}

export interface RunResult {
  ok: boolean;
  output: string;
}

export async function runAction(a: PlanAction): Promise<RunResult> {
  let proc: Bun.Subprocess;
  switch (a.type) {
    case "npm-install":
      proc = sh("npm", ["install", "-g", a.pkg!]);
      break;
    case "apt":
      proc = sh("sudo", ["apt", "install", "-y", a.pkg!]);
      break;
    case "brew":
      proc = sh("brew", ["install", a.pkg!]);
      break;
    case "script": {
      // download to temp then run (safer than curl|bash, shows what executed)
      const url = a.url!;
      const tmp = `/tmp/vidagent-setup-${Date.now()}.sh`;
      const dl = await fetch(url);
      if (!dl.ok) return { ok: false, output: `download failed: HTTP ${dl.status} for ${url}` };
      await Bun.write(tmp, await dl.text());
      RUN_SNIPPETS.push({ url, bash: tmp });
      proc = sh("bash", [tmp]);
      break;
    }
    case "docker-run":
      proc = sh("docker", ["run", "-d", a.pkg!]);
      break;
    case "note":
      return { ok: true, output: (a.lines ?? []).join("\n") };
    default:
      return { ok: false, output: `unknown action type: ${(a as { type: string }).type}` };
  }
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const output = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n");
  return { ok: exitCode === 0, output };
}

export function executedSnippets() {
  return RUN_SNIPPETS;
}
