// apps/cli/src/engine/runner.ts - executes plan actions with live, compact output.
// Streams output, filters noise (npm warn walls), shows progress for downloads,
// and escalates failures to an interactive continue/stop prompt (unless --yes).
import { cmdLine, outLine, msg, askConfirm, isTTY, fmt } from "../ui";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { installEmbeddedExtension } from "./extensions";

const NOISE = [
  /^npm warn install-scripts/i,
  /^npm warn.*allow-scripts/i,
  /^WARNING: apt does not have a stable CLI/i,
  /^\d+ upgraded, \d+ newly installed/,
  /^Password:$/i,
];

export function isNoise(line: string): boolean {
  return NOISE.some((re) => re.test(line.trim()));
}

// extract the ONE meaningful line from a command's output (for the last-line slot)
export function lastMeaningful(text: string): string {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l && !isNoise(l));
  return lines.at(-1) ?? "";
}

// condensed issue lines for failure reporting (npm allow-scripts hints survive)
export function keyIssues(text: string, max = 2): string[] {
  return text.split("\n").map((l) => l.trim()).filter((l) => l && !isNoise(l)).slice(0, max);
}

export interface RunResult {
  ok: boolean;
  output: string;
}

function streamProcess(proc: Bun.Subprocess<"ignore", "pipe", "pipe">): Promise<{ code: number; text: string }> {
  return (async () => {
    const chunks: string[] = [];
    const dec = new TextDecoder();
    const pump = async (stream: ReadableStream<Uint8Array> | null) => {
      if (!stream) return;
      for await (const chunk of stream) {
        const t = dec.decode(chunk);
        chunks.push(t);
        for (const line of t.split("\n")) {
          if (!line.trim() || isNoise(line)) continue;
          outLine(line); // live dim line
        }
      }
    };
    await Promise.all([pump(proc.stdout as never), pump(proc.stderr as never)]);
    const code = await proc.exited;
    return { code, text: chunks.join("") };
  })();
}

export async function runAction(
  a: { type: string; pkg?: string; url?: string; lines?: string[] },
  opts: { autoYes?: boolean; pm?: { name: string; args: string[] } | null } = {}
): Promise<RunResult> {
  switch (a.type) {
    case "note":
      for (const l of a.lines ?? []) msg.info(l);
      return { ok: true, output: "" };
    case "npm-install":
      cmdLine(`npm install -g ${a.pkg}`);
      break;
    case "apt":
      // linux-only: the planner emits apt only on linux (darwin uses brew)
      if (process.platform !== "linux") return { ok: false, output: "apt is linux-only" };
      cmdLine(`sudo apt install -y ${a.pkg}`);
      break;
    case "brew":
      cmdLine(`brew install ${a.pkg}`);
      break;
    case "winget":
      cmdLine(`winget install --id ${a.pkg} -e`);
      break;
    case "script":
      cmdLine(a.url!.endsWith(".ps1")
        ? `irm ${a.url!.split("/").slice(-1)[0]} | iex`
        : `curl -fsSL ${a.url!.split("/").slice(-1)[0]} | bash`);
      break;
    case "docker-run":
      cmdLine(`docker run -d ${a.pkg}`);
      break;
    case "cuthol-speech":
      cmdLine("cuthol setup --local-speech --engine parakeet --apply");
      break;
    case "extension":
      cmdLine(`install embedded extension ${a.pkg} -> ~/.cuthol/extensions/`);
      break;
    default:
      return { ok: false, output: `unknown action: ${a.type}` };
  }

  const [cmd, ...args] =
    a.type === "npm-install"
      ? (opts.pm && opts.pm.name !== "npm"
          ? [...opts.pm.args, a.pkg!]
          : ["npm", "install", "-g", a.pkg!])
      : a.type === "apt"
        ? // -n = never prompt for password; TTY users get sudo's own prompt naturally
          ["sudo", "-n", "apt", "install", "-y", a.pkg!]
        : a.type === "brew" ? ["brew", "install", a.pkg!]
        : a.type === "winget" ? ["winget", "install", "--id", a.pkg!, "-e", "--accept-package-agreements", "--accept-source-agreements", "--silent"]
        : a.type === "docker-run" ? ["docker", "run", "-d", a.pkg!]
        : ["bash", "-c", ""]; // script handled below

  if (a.type === "extension") {
    const r = installEmbeddedExtension(a.pkg ?? "");
    if (!r.ok) return { ok: false, output: r.error ?? "extension install failed" };
    return { ok: true, output: r.output };
  }
  if (a.type === "cuthol-speech") {
    const proc = Bun.spawn(["cuthol", "setup", "--local-speech", "--engine", "parakeet", "--apply"],
      { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
    const r = await streamProcess(proc);
    return { ok: r.code === 0, output: r.text };
  }
  if (a.type === "script") {
    const url = a.url!;
    try {
      const res = await fetch(url);
      if (!res.ok) return { ok: false, output: `download failed: HTTP ${res.status}` };
      const body = await res.text();
      const isPs = url.endsWith(".ps1");
      const tmp = join(tmpdir(), `vidagent-setup-${Date.now()}${isPs ? ".ps1" : ".sh"}`);
      await Bun.write(tmp, body);
      const cmd = isPs
        ? ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", tmp]
        : ["bash", tmp];
      const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
      const r = await streamProcess(proc);
      return { ok: r.code === 0, output: r.text };
    } catch (e) {
      return { ok: false, output: (e as Error).message };
    }
  }

  const proc = Bun.spawn([cmd, ...args], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const r = await streamProcess(proc);
  if (r.code !== 0 && cmd === "sudo") {
    msg.warn("apt install failed (sudo) - run 'vidagent install' in a TTY to enter your password");
  }
  return { ok: r.code === 0, output: r.text };
}

// after a failed step: TTY asks continue/stop; --yes auto-continues
export async function handleFailure(
  stepId: string,
  output: string,
  opts: { autoYes?: boolean; quiet?: boolean }
): Promise<"continue" | "stop"> {
  const issues = keyIssues(output);
  for (const i of issues) console.log(`      ${fmt.red("✗")} ${fmt.dim(i.slice(0, 86))}`);
  if (opts.autoYes) {
    msg.warn(`${stepId} failed - auto-continuing (--yes)`);
    return "continue";
  }
  if (opts.quiet || !isTTY()) {
    msg.warn(`${stepId} failed - stopping (re-run to retry)`);
    return "stop";
  }
  const go = await askConfirm(`${stepId} failed - continue with the remaining steps?`);
  return go ? "continue" : "stop";
}

