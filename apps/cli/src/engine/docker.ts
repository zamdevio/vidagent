// apps/cli/src/engine/docker.ts - dedicated docker handler: daemon/registry/auth
// diagnosis, pull-then-run flow, in-flow ghcr login (clack prompts - proper hidden
// input, arrow keys), and safe cleanup. Login state is per docker context: WSL has
// its own ~/.docker/config.json, separate from Windows Docker Desktop logins.
import { row, msg, askConfirm, isTTY, fmt } from "../ui";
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
