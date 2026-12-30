// apps/cli/src/engine/docker.ts - dedicated docker handler: daemon/registry/auth
// diagnosis, pull-then-run flow, and safe cleanup of managed containers only.
import { row, msg, fmt, cmdLine } from "../ui";

export interface DockerDiagnosis {
  daemon: boolean;
  auth: boolean;
  imageLocal: boolean;
  hint: string | null;
}

export function diagnoseDockerFailure(output: string): DockerDiagnosis {
  const daemon = !/Cannot connect to the Docker daemon|Is the docker daemon running|permission denied.*docker\.sock/i.test(output);
  const denied = /denied|unauthorized|authentication required/i.test(output);
  const notFound = /Unable to find image|pull access denied/i.test(output);
  const auth = denied || (notFound && /denied/.test(output));
  let hint: string | null = null;
  if (!daemon) hint = "docker daemon is not running (or socket permission) - start Docker Desktop / sudo systemctl start docker";
  else if (auth && denied) hint = "registry auth: run 'docker login ghcr.io' (any username, your PAT as password) then re-run 'vidagent install'";
  else if (notFound) hint = "image not found locally and pull failed - check the image name/tag";
  return { daemon, auth, imageLocal: !notFound, hint };
}

// pull first (shows progress), then run - cleaner failure surface than run alone
export async function dockerPullAndRun(
  image: string,
  runArgs: string[]
): Promise<{ ok: boolean; output: string }> {
  cmdLine(`docker pull ${image.split(":")[0]}`);
  const pull = Bun.spawn(["docker", "pull", image], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  await new Response(pull.stdout).text();
  await new Response(pull.stderr).text();
  const pullCode = await pull.exited;
  if (pullCode !== 0) {
    return { ok: false, output: `pull failed (exit ${pullCode}) - likely registry auth or network` };
  }
  cmdLine(`docker run -d ${runArgs.join(" ")} ${image}`);
  const run = Bun.spawn(["docker", "run", "-d", ...runArgs, image], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const out = `${String(await new Response(run.stdout).text())}${String(await new Response(run.stderr).text())}`;
  const code = await run.exited;
  return { ok: code === 0, output: out.trim() };
}

// registry check without pulling: does the daemon even answer?
export function daemonAlive(): boolean {
  const r = Bun.spawnSync(["docker", "info", "--format", "{{.ServerVersion}}"], { stdout: "pipe", stderr: "pipe" });
  return r.exitCode === 0;
}

export function diagnose(output: string): void {
  const d = diagnoseDockerFailure(output);
  if (!d.daemon) {
    row("warn", "docker", "daemon not running - start it and re-run 'vidagent install'");
    return;
  }
  if (d.auth) {
    row("warn", "docker", "registry auth needed: docker login ghcr.io, then re-run");
    return;
  }
  row("warn", "docker", d.hint ?? "docker issue - see output above");
}
