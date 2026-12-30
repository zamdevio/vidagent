// apps/cli/src/engine/docker.ts - dedicated docker handler: daemon/registry/auth
// diagnosis, pull-then-run flow, in-flow ghcr login (password-stdin), safe cleanup.
import { row, msg, askConfirm, isTTY, askLine } from "../ui";

export interface DockerDiagnosis {
  daemon: boolean;
  auth: boolean;       // registry rejected us (or handshake incomplete)
  network: boolean;    // DNS/resolve failure
  hint: string;
  loginable: boolean;  // an in-flow docker login can fix it
}

export function diagnoseDockerFailure(output: string): DockerDiagnosis {
  const daemonDown = /Cannot connect to the Docker daemon|Is the docker daemon running|permission denied.*docker\.sock/i.test(output);
  const resolveFail = /failed to resolve reference|no such host|lookup .*: no such host/i.test(output);
  const denied = /denied|unauthorized|authentication required/i.test(output);
  const notFound = /Unable to find image|pull access denied/i.test(output);

  const daemon = !daemonDown;
  // resolve failures on ghcr.io are usually the auth handshake; worth a login try
  const auth = denied || (notFound && (resolveFail || /denied/.test(output)));
  const network = resolveFail && !denied;

  let hint: string;
  let loginable = false;
  if (!daemon) {
    hint = "docker daemon is not running - start Docker Desktop (or: sudo systemctl start docker)";
  } else if (denied) {
    hint = "ghcr.io needs a login: GitHub handle + a PAT with read:packages";
    loginable = true;
  } else if (resolveFail) {
    hint = "registry handshake failed (auth or DNS in WSL) - a ghcr login usually fixes it";
    loginable = true;
  } else if (notFound) {
    hint = "image not found - check name/tag";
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
    `docker login ghcr.io -u ${JSON.stringify(username)} --password-stdin <<< ${JSON.stringify(token)}`],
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

// diagnosis + optional in-flow ghcr login walkthrough (TTY only, token via stdin)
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
  const go = opts.autoYes ? true : await askConfirm("Log in to ghcr.io now and retry?");
  if (!go) return { retried: false };

  const { askLine } = await import("../ui");
  const username = await askLine("GitHub username", "");
  process.stdout.write("  PAT (read:packages, input hidden): ");
  const token = readHidden();
  if (!username || !token) {
    msg.info("login skipped");
    return { retried: false };
  }
  row("run", "docker login", "ghcr.io");
  const login = dockerLoginGHCR(username, token);
  if (!login.ok) {
    msg.fail(`docker login failed: ${login.output.split("\n").at(-1)?.slice(0, 80)}`);
    return { retried: false };
  }
  row("ok", "docker login", "ghcr.io — token stored by docker");
  return { retried: true };
}

// hidden input: read one line without echo (stty -echo), robust across shells
function readHidden(): string {
  try {
    Bun.spawnSync(["sh", "-c", "stty -echo < /dev/tty"]);
    const line = awaitLineSync();
    Bun.spawnSync(["sh", "-c", "stty echo < /dev/tty"]);
    console.log("");
    return line;
  } catch {
    console.log("");
    return "";
  }
}
function awaitLineSync(): string {
  const p = Bun.spawnSync(["sh", "-c", 'head -1 < /dev/tty']);
  return String(p.stdout).trim();
}

export function diagnose(output: string): void {
  row("warn", "docker", diagnoseDockerFailure(output).hint);
}
