// apps/cli/src/engine/docker.ts - dedicated docker handler: daemon/registry/auth
// diagnosis, pull-then-run flow, in-flow ghcr login (clack prompts - proper hidden
// input, arrow keys), and safe cleanup. Login state is per docker context: WSL has
// its own ~/.docker/config.json, separate from Windows Docker Desktop logins.
import { row, msg, askConfirm, isTTY, fmt } from "../ui";

function which(cmd: string): boolean {
  try {
    return Bun.spawnSync(["which", cmd], { stdout: "pipe" }).exitCode === 0;
  } catch { return false; }
}
import { existsSync } from "node:fs";
import * as clack from "@clack/prompts";
import { join } from "node:path";

export interface DockerDiagnosis {
  daemon: boolean;
  auth: boolean;       // registry rejected us (or handshake incomplete)
  network: boolean;    // DNS/resolve failure
  hint: string;
  loginable: boolean;  // an in-flow docker login can fix it
}

export function diagnoseDockerFailure(output: string): DockerDiagnosis {
  const daemonDown = /Cannot connect to the Docker daemon|Is the docker daemon running|permission denied.*docker\.sock/i.test(output);
  const resolveFail = /failed to resolve reference|no such host/i.test(output);
  const denied = /denied|unauthorized|authentication required/i.test(output);
  const notFound = /Unable to find image|pull access denied/i.test(output);

  const daemon = !daemonDown;
  // resolve failures on ghcr.io are usually the auth handshake; a login try fixes them
  const auth = denied || (notFound && (resolveFail || /denied/.test(output)));
  const network = resolveFail && !denied;

  let hint: string;
  let loginable = false;
  if (!daemon) {
    hint = "docker daemon is not running - start Docker Desktop (or: sudo systemctl start docker)";
  } else if (denied) {
    hint = "ghcr.io needs a login: GitHub handle + a PAT with read:packages";
    loginable = true;
  } else if (resolveFail && denied) {
    hint = "registry handshake failed (auth or DNS in WSL) - a ghcr login usually fixes it";
    loginable = true;
  } else if (notFound) {
    hint = "the image is private or not published on ghcr - even logged in, this account can't see it. check the YABBE repo or ask the author for package access";
  } else {
    hint = "docker error - see output above";
  }
  return { daemon, auth, network, hint, loginable };
}

export function daemonAlive(): boolean {
  const r = Bun.spawnSync(["docker", "info", "--format", "{{.ServerVersion}}"], { stdout: "pipe", stderr: "pipe" });
  return r.exitCode === 0;
}

// non-interactive ghcr login: token via --password-stdin (never on argv)
export function dockerLoginGHCR(username: string, token: string): { ok: boolean; output: string } {
  const p = Bun.spawnSync(["sh", "-c",
    `printf %s ${JSON.stringify(token)} | docker login ghcr.io -u ${JSON.stringify(username)} --password-stdin`],
    { stdout: "pipe", stderr: "pipe" });
  const out = `${String(p.stdout)}${String(p.stderr)}`.trim();
  return { ok: p.exitCode === 0, output: out };
}

export function dockerImageExists(tag: string): boolean {
  const r = Bun.spawnSync(["docker", "images", "-q", tag], { stdout: "pipe" });
  return String(r.stdout).trim().length > 0;
}

export function dockerContainerState(name: string): "running" | "stopped" | "absent" {
  const running = Bun.spawnSync(["docker", "ps", "--filter", `name=${name}`, "--format", "{{.Names}}"], { stdout: "pipe" });
  if (String(running.stdout).includes(name)) return "running";
  const all = Bun.spawnSync(["docker", "ps", "-a", "--filter", `name=${name}`, "--format", "{{.Names}}"], { stdout: "pipe" });
  if (String(all.stdout).includes(name)) return "stopped";
  return "absent";
}

// cross-platform docker install (official channels only)
export async function installDocker(opts: { autoYes?: boolean } = {}): Promise<boolean> {
  const go = opts.autoYes || isTTY() ? await askConfirm("Install Docker now?") : false;
  if (!go) return false;
  switch (process.platform) {
    case "linux":
      cmdLine("curl -fsSL https://get.docker.com | sh");
      { const p = Bun.spawn(["sh", "-c", "curl -fsSL https://get.docker.com | sh"], { stdout: "pipe", stderr: "pipe" });
        await new Response(p.stdout).text(); await new Response(p.stderr).text();
        if ((await p.exited) !== 0) { msg.fail("docker install failed"); return false; } }
      break;
    case "darwin":
      cmdLine("brew install --cask docker");
      { const p = Bun.spawn(["brew", "install", "--cask", "docker"], { stdout: "pipe", stderr: "pipe" });
        await new Response(p.stdout).text(); await new Response(p.stderr).text();
        if ((await p.exited) !== 0) { msg.fail("docker install failed"); return false; } }
      msg.info("start Docker Desktop once (license accept), then re-run");
      break;
    case "win32":
      cmdLine("winget install Docker.DockerDesktop");
      { const p = Bun.spawn(["winget", "install", "--id", "Docker.DockerDesktop", "-e", "--silent",
          "--accept-package-agreements", "--accept-source-agreements"], { stdout: "pipe", stderr: "pipe" });
        await new Response(p.stdout).text(); await new Response(p.stderr).text(); }
      msg.info("REBOOT if asked, start Docker Desktop once, then re-run");
      break;
  }
  msg.ok("docker installed - start it and re-run 'vidagent install --id <component>'");
  return true;
}

export async function dockerPull(image: string): Promise<{ ok: boolean; output: string }> {
  const p = Bun.spawn(["docker", "pull", image], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const out = `${await new Response(p.stdout).text()}${await new Response(p.stderr).text()}`;
  return { ok: (await p.exited) === 0, output: out.trim() };
}

export async function dockerRun(image: string, args: string[]): Promise<{ ok: boolean; output: string }> {
  const p = Bun.spawn(["docker", "run", "-d", ...args, image], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const out = `${await new Response(p.stdout).text()}${await new Response(p.stderr).text()}`;
  return { ok: (await p.exited) === 0, output: out.trim() };
}

// full flow: pull (auth-aware) -> run. Diagnosis on failure.
export async function dockerPullAndRun(
  image: string,
  runArgs: string[]
): Promise<{ ok: boolean; output: string; diagnosis?: DockerDiagnosis }> {
  const pull = await dockerPull(image);
  if (!pull.ok) return { ok: false, output: pull.output, diagnosis: diagnoseDockerFailure(pull.output) };
  const run = await dockerRun(image, runArgs);
  return { ...run, diagnosis: run.ok ? undefined : diagnoseDockerFailure(run.output) };
}


// build an image locally from its git repo (fallback when the registry image
// is unavailable/private): clone --depth 1 -> docker build -t <tag>.
export async function buildFromSource(
  repoUrl: string, imageTag: string
): Promise<{ ok: boolean; output: string }> {
  const tmp = `/tmp/vidagent-build-${Date.now()}`;
  row("run", "clone", repoUrl.split("/").at(-1)?.replace(".git", "") ?? repoUrl);
  const clone = Bun.spawn(["git", "clone", "--depth", "1", repoUrl, tmp], { stdout: "pipe", stderr: "pipe" });
  await new Response(clone.stdout).text();
  await new Response(clone.stderr).text();
  if ((await clone.exited) !== 0) return { ok: false, output: "clone failed" };
  if (!existsSync(join(tmp, "Dockerfile"))) return { ok: false, output: "repo has no Dockerfile" };
  row("run", "build", `${imageTag} (this can take minutes)`);
  const build = Bun.spawn(["docker", "build", "-t", imageTag, tmp], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const out = `${await new Response(build.stdout).text()}${await new Response(build.stderr).text()}`;
  const code = await build.exited;
  const last = out.split("\n").filter(Boolean).at(-1) ?? "";
  row(code === 0 ? "ok" : "fail", "build", last.slice(0, 72));
  return { ok: code === 0, output: out };
}


// ── runDockerComponent: the stable-method ladder for docker components ──────
// method 1: registry pull (fast when the image is public)
//   - auth-denied -> offer ghcr login -> retry pull
// method 2: build from source (when the registry image is unavailable/private)
// method 3: honest skip with guidance
export interface DockerComponent {
  image: string;
  container?: string;
  port?: string;
  sourceRepo?: string;
  localTag?: string;
}

export async function runDockerComponent(
  comp: DockerComponent | undefined,
  opts: { autoYes?: boolean } = {}
): Promise<{ ok: boolean; output: string }> {
  const image = comp?.image ?? "";
  const container = comp?.container ?? image.split("/").at(-1)?.replace(/:.*/, "") ?? "vidagent-docker";

  // docker binary missing -> cross-platform install (only when a docker component needs it)
  if (!which("docker")) {
    row("warn", "docker", "not installed - needed for this component");
    const { installDocker } = await import("./docker");
    const installed = await installDocker(opts);
    if (!installed || !which("docker")) {
      return { ok: false, output: "docker not available after install attempt" };
    }
  }

  if (!daemonAlive()) {
    row("warn", "docker", "daemon not running - start Docker Desktop (or: sudo systemctl start docker)");
    return { ok: false, output: "daemon down" };
  }

  const runArgs: string[] = [];
  if (comp?.port) runArgs.push("-p", comp.port);
  const volName = `${comp?.container ?? "vidagent"}-data`;
  runArgs.push("-v", `${volName}:/data`);
  runArgs.push("--name", container); // named container so the health probe finds it

  // dedupe: remove stopped duplicates of the same named container
  const cs = dockerContainerState(container);
  if (cs === "stopped") {
    Bun.spawnSync(["docker", "rm", "-f", container]);
  } else if (cs === "running") {
    // already running = healthy, skip entirely (no conflict error, no rebuild)
    row("ok", "run", `${container} container already running`);
    return { ok: true, output: "already running" };
  }

  // short-circuit: local tag already built -> just run it (no registry round-trip)
  if (comp?.localTag && dockerImageExists(comp.localTag)) {
    const run = await dockerRun(comp.localTag, runArgs);
    if (run.ok) {
      row("ok", "run", `${comp.localTag} (local image)`);
      return { ok: true, output: run.output };
    }
  }

  // method 1: registry pull
  const pull = await dockerPull(image);
  if (pull.ok) {
    const run = await dockerRun(image, runArgs);
    if (run.ok) return { ok: true, output: run.output };
    return { ok: false, output: run.output };
  }

  const d = diagnoseDockerFailure(pull.output);

  // fixable auth -> offer login -> retry pull
  if (d.auth && isTTY()) {
    msg.warn("ghcr.io needs a one-time login (the token is stored by docker itself)");
    const go = opts.autoYes ? true : await askConfirm("Log in to ghcr.io now and retry?");
    if (go) {
      const username = await (await import("../ui")).askLine("GitHub username", "");
      const t = await clack.password({ message: "PAT (read:packages)" });
      if (!clack.isCancel(t)) {
        row("run", "docker login", "ghcr.io");
        const login = dockerLoginGHCR(String(username), String(t));
        if (login.ok) {
          row("ok", "docker login", "ghcr.io");
          const pull2 = await dockerPull(image);
          if (pull2.ok) {
            const run = await dockerRun(image, runArgs);
            return { ok: run.ok, output: run.output };
          }
        } else {
          msg.fail(`docker login failed: ${login.output.split("\n").at(-1)?.slice(0, 80)}`);
        }
      }
    }
  }

  // method 2: build from source (stable path when the image is private/unpublished)
  if (comp?.sourceRepo && comp?.localTag) {
    if (dockerImageExists(comp.localTag)) {
      const run = await dockerRun(comp.localTag, runArgs);
      if (run.ok) {
        msg.ok(`running ${comp.localTag} (already built)`);
        return { ok: true, output: run.output };
      }
    }
    msg.warn("registry image unavailable - building locally from source");
    const built = await buildFromSource(comp.sourceRepo, comp.localTag);
    if (built.ok) {
      const run = await dockerRun(comp.localTag, runArgs);
      if (run.ok) {
        msg.ok(`running ${comp.localTag} (built locally)`);
        return { ok: true, output: run.output };
      }
      return { ok: false, output: run.output };
    }
    return { ok: false, output: built.output };
  }

  // method 3: honest skip
  row("warn", "docker", d.hint);
  return { ok: false, output: pull.output };
}

// diagnosis + in-flow ghcr login. clack owns raw mode and renders username/PAT
// properly (fixes the askLine-vs-clack stdin race that ate the username prompt).
export async function handleDockerFailure(
  output: string,
  opts: { autoYes?: boolean } = {}
): Promise<{ retried: boolean }> {
  const d = diagnoseDockerFailure(output);
  if (!d.daemon) {
    row("warn", "docker", d.hint);
    return { retried: false };
  }
  if (!d.loginable || !isTTY()) {
    row("warn", "docker", d.hint);
    return { retried: false };
  }

  msg.warn("ghcr.io needs a one-time login (the token is stored by docker itself)");
  if (!opts.autoYes) {
    const go = await askConfirm("Log in to ghcr.io now and retry?");
    if (!go) return { retried: false };
  }

  const u = await clack.text({ message: "GitHub username", placeholder: "your-handle" });
  if (clack.isCancel(u)) { msg.info("login skipped"); return { retried: false }; }
  const t = await clack.password({ message: "PAT (read:packages)" });
  if (clack.isCancel(t)) { msg.info("login skipped"); return { retried: false }; }

  row("run", "docker login", "ghcr.io");
  const login = dockerLoginGHCR(String(u), String(t));
  if (!login.ok) {
    msg.fail(`docker login failed: ${login.output.split("\n").at(-1)?.slice(0, 80)}`);
    return { retried: false };
  }
  row("ok", "docker login", "ghcr.io — stored by docker");
  return { retried: true };
}

export function diagnose(output: string): void {
  row("warn", "docker", diagnoseDockerFailure(output).hint);
}
