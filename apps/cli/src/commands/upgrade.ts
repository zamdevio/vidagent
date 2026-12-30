// apps/cli/src/commands/upgrade.ts - ocproxy-style self-upgrade for the portable CLI.
// Feed: GitHub tags API (decision 0003). Integrity: SHA256SUMS (phase 008).
// Modes: check-only (exit 10 when newer) | apply (download, verify, swap binary).
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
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
  console.log(`[vidagent] [info] installed version: ${local}`);
  console.log("[vidagent] [info] checking GitHub for the latest release...");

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
  console.log(`[vidagent] [ok] latest release: ${latest}`);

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
      console.log(`[vidagent] [ok] update available: ${local} -> ${latest}`);
      process.exit(10);
    }
    console.log("[vidagent] [ok] up to date");
    process.exit(0);
  }

  if (!newer && !flags.force) {
    console.log(`[vidagent] [ok] up to date (${local}) — use --force to reinstall`);
    console.log(
      `[vidagent] info · upgrade · ok · ${Math.round(performance.now() - t0)}ms`
    );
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
  console.log(`[vidagent] [info] downloading ${asset}...`);

  const tmpDir = `/tmp/vidagent-upgrade-${Date.now()}`;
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
          console.error(`[vidagent] [error] sha256 mismatch: want ${want}, got ${got}`);
          process.exit(1);
        }
        console.log("[vidagent] [ok] sha256 verified");
      }
    } else {
      console.log("[vidagent] [warn] no SHA256SUMS for this release - skipping verification");
    }
  } catch {
    console.log("[vidagent] [warn] could not fetch SHA256SUMS - skipping verification");
  }

  // extract + locate the new binary
  const extractDir = join(tmpDir, "x");
  const exeName = triple === "windows-x64" ? "vidagent.exe" : "vidagent";
  if (asset.endsWith(".zip")) {
    await Bun.$`unzip -q ${archivePath} -d ${extractDir}`.quiet();
  } else {
    await Bun.$`tar -xzf ${archivePath} -C ${extractDir}`.quiet();
  }
  const candidates = [
    join(extractDir, exeName),
    join(extractDir, `vidagent-${triple}`, exeName),
  ];
  const newBin = candidates.find((p) => existsSync(p));
  if (!newBin) {
    console.error(`[vidagent] [error] binary not found in archive (looked: ${candidates.join(", ")})`);
    process.exit(1);
  }

  // swap: copy-over (rename onto running exe fails on linux; copy is safe)
  const self = selfExePath();
  const tmpSwap = `${self}.new`;
  writeFileSync(tmpSwap, readFileSync(newBin));
  try {
    renameSync(tmpSwap, self);
  } catch {
    // rename across devices / running-binary quirks -> copy fallback
    writeFileSync(self, readFileSync(newBin));
    unlinkSync(tmpSwap);
  }
  // single version source: apps/cli/package.json (tag == package version, ocproxy model)
  const pkgPath = join(root, "apps", "cli", "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  pkg.version = latest;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  await Bun.$`rm -rf ${tmpDir}`.quiet();

  console.log(`[vidagent] [ok] upgraded: ${local} -> ${latest}`);
  console.log(
    `[vidagent] info · upgrade · ok · ${Math.round(performance.now() - t0)}ms`
  );
  console.log("[vidagent] [info] re-run 'vidagent version' to confirm.");
}
