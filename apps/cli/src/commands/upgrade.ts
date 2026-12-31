// apps/cli/src/commands/upgrade.ts - ocproxy-style self-upgrade for the portable CLI.
// Feed: GitHub tags API (decision 0003). Integrity: SHA256SUMS (phase 008).
// Modes: check-only (exit 10 when newer) | apply (download, verify, swap binary).
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { section, row, msg, footer, fmt } from "../ui";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { VERSION } from "../version";

const REPO = "zamdevio/vidagent";
const HDRS = { "User-Agent": "vidagent-upgrade" };

export interface UpgradeFlags {
  apply?: boolean;
  checkOnly?: boolean;
  yes?: boolean;
  force?: boolean;
}

function targetTriple(): string | null {
  const arch = process.arch; // x64 | arm64
  switch (process.platform) {
    case "linux":
      return arch === "arm64" ? "linux-arm64" : "linux-x64";
    case "darwin":
      return arch === "arm64" ? "darwin-arm64" : "darwin-x64";
    case "win32":
      return "windows-x64";
    default:
      return null;
  }
}

function assetName(triple: string): string {
  const base = `vidagent-${triple}`;
  return triple === "windows-x64" ? `${base}.zip` : `${base}.tar.gz`;
}

export function currentVersion(): string {
  return VERSION; // single source: apps/cli/package.json (root VERSION retired)
}

async function latestTag(): Promise<string | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/tags`, { headers: HDRS });
  if (!r.ok) throw new Error(`GitHub tags API: HTTP ${r.status}`);
  const tags = (await r.json()) as Array<{ name: string }>;
  const semvers = tags
    .map((t) => t.name.replace(/^v/, ""))
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
    .sort((a, b) => {
      const [a1, a2, a3] = a.split(".").map(Number);
      const [b1, b2, b3] = b.split(".").map(Number);
      return a1 - b1 || a2 - b2 || a3 - b3;
    });
  return semvers.at(-1) ?? null;
}

function selfExePath(): string {
  return process.execPath; // bun single-binary: execPath IS the binary
}

export async function upgradeCommand(
  flags: UpgradeFlags,
  root: string
): Promise<void> {
  const t0 = performance.now();
  const local = currentVersion();
  row("ok", "current", local);
  row("run", "latest", "checking GitHub tags...");

  let latest: string | null = null;
  try {
    latest = await latestTag();
  } catch (e) {
    console.error(`[vidagent] [error] ${(e as Error).message}`);
    process.exit(1);
  }
  if (!latest) {
    console.error("[vidagent] [error] no release tags found");
    process.exit(1);
  }
  row("ok", "latest", latest);

  const newer = (() => {
    try {
      const [a1, a2, a3] = local.split(".").map(Number);
      const [b1, b2, b3] = latest.split(".").map(Number);
      return b1 > a1 || (b1 === a1 && b2 > a2) || (b1 === a1 && b2 === a2 && b3 > a3);
    } catch {
      return true;
    }
  })();

  if (flags.checkOnly) {
    if (newer) {
      row("warn", "update", `${local} -> ${latest}`);
      process.exit(10);
    }
    row("ok", "status", `up to date (${local})`);
    process.exit(0);
  }

  if (!newer && !flags.force) {
    row("ok", "status", `up to date (${local}) — --force reinstalls`);
    footer(["done"], performance.now() - t0);
    return;
  }

  if (!flags.yes) {
    process.stdout.write(
      `Apply vidagent ${local} -> ${latest}? [y/N] `
    );
    const buf = await Bun.stdin.stream()[Symbol.asyncIterator]().next();
    const answer = (buf.value ? new TextDecoder().decode(buf.value) : "").trim().toLowerCase();
    if (answer !== "y" && answer !== "yes") {
      console.log("[vidagent] [info] cancelled");
      return;
    }
  }

  const triple = targetTriple();
  if (!triple) {
    console.error(`[vidagent] [error] unsupported platform: ${process.platform}/${process.arch}`);
    process.exit(1);
  }
  const asset = assetName(triple);
  const url = `https://github.com/${REPO}/releases/download/v${latest}/${asset}`;
  row("run", "fetch", asset);

  const tmpDir = join(tmpdir(), `vidagent-upgrade-${Date.now()}`);
  mkdirSync(tmpDir, { recursive: true });
  const archivePath = join(tmpDir, asset);
  await Bun.write(archivePath, await (await fetch(url)).arrayBuffer());

  // integrity: SHA256SUMS (phase 008) when present for the tag
  try {
    const sumsRes = await fetch(
      `https://github.com/${REPO}/releases/download/v${latest}/SHA256SUMS`,
      { headers: HDRS }
    );
    if (sumsRes.ok) {
      const sums = await sumsRes.text();
      const want = sums
        .split("\n")
        .find((l) => l.includes(asset))
        ?.split(/\s+/)[0];
      if (want) {
        const got = new Bun.CryptoHasher("sha256").update(await Bun.file(archivePath).arrayBuffer()).digest("hex");
        if (got !== want) {
          row("fail", "verify", `sha256 mismatch: want ${want.slice(0,12)}… got ${got.slice(0,12)}…`);
          process.exit(1);
        }
        row("ok", "verify", "sha256");
      }
    } else {
      row("warn", "verify", "no SHA256SUMS for this release - skipped");
    }
  } catch {
    row("warn", "verify", "could not fetch SHA256SUMS - skipped");
  }

  // extract + locate the new binary (cross-platform: no sh/unzip dependency)
  const extractDir = join(tmpDir, "x");
  mkdirSync(extractDir, { recursive: true });
  let extractOk = true;
  let extractErr = "";
  if (asset.endsWith(".zip")) {
    if (process.platform === "win32") {
      const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
      const r = Bun.spawnSync(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
          `Expand-Archive -LiteralPath ${q(archivePath)} -DestinationPath ${q(extractDir)} -Force`],
        { stdout: "pipe", stderr: "pipe" }
      );
      extractOk = r.exitCode === 0;
      extractErr = `${String(r.stdout)}${String(r.stderr)}`.trim();
    } else {
      const r = Bun.spawnSync(["unzip", "-q", archivePath, "-d", extractDir], { stdout: "pipe", stderr: "pipe" });
      extractOk = r.exitCode === 0;
      extractErr = `${String(r.stdout)}${String(r.stderr)}`.trim();
    }
  } else {
    const r = Bun.spawnSync(["tar", "-xzf", archivePath, "-C", extractDir], { stdout: "pipe", stderr: "pipe" });
    extractOk = r.exitCode === 0;
    extractErr = `${String(r.stdout)}${String(r.stderr)}`.trim();
  }
  if (!extractOk) {
    row("fail", "extract", extractErr.split("\n").slice(-1)[0]?.slice(0, 72) || "extract failed");
    rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }
  const exeNames = triple === "windows-x64" ? ["vidagent.exe", `vidagent-${triple}.exe`] : ["vidagent", `vidagent-${triple}`];
  const candidates = exeNames.flatMap((name) => [join(extractDir, name), join(extractDir, `vidagent-${triple}`, name)]);
  const newBin = candidates.find((p) => existsSync(p));
  if (!newBin) {
    row("fail", "extract", `binary not found (looked: ${candidates.join(", ")})`);
    rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }

  // swap: copy-over (rename onto a running exe fails on linux; copy is safe).
  // Windows cannot overwrite a running image: rename self -> .old, move new in,
  // and best-effort remove .old (it unlocks once this process exits).
  const self = selfExePath();
  const tmpSwap = `${self}.new`;
  writeFileSync(tmpSwap, readFileSync(newBin));
  let swapped = false;
  if (process.platform === "win32") {
    const old = `${self}.old`;
    try { unlinkSync(old); } catch {}
    try {
      renameSync(self, old);
      renameSync(tmpSwap, self);
      swapped = true;
      try { unlinkSync(old); } catch {}
    } catch {
      try {
        writeFileSync(self, readFileSync(newBin));
        unlinkSync(tmpSwap);
        swapped = true;
      } catch {}
    }
  } else {
    try {
      renameSync(tmpSwap, self);
      swapped = true;
    } catch {
      try {
        writeFileSync(self, readFileSync(newBin));
        unlinkSync(tmpSwap);
        swapped = true;
      } catch {}
    }
  }
  if (!swapped) {
    row("fail", "swap", `could not replace ${self}`);
    rmSync(tmpDir, { recursive: true, force: true });
    process.exit(1);
  }
  // single version source: apps/cli/package.json (dev-checkout only; standalone
  // binaries carry the version via --define and have no repo root)
  const pkgPath = join(root, "apps", "cli", "package.json");
  try {
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
      pkg.version = latest;
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
    }
  } catch {}
  rmSync(tmpDir, { recursive: true, force: true });

  row("ok", "swap", `${local} -> ${latest}`);
  footer([`${local} -> ${latest}`, fmt.dim("re-run 'vidagent version' to confirm")], performance.now() - t0);
}
