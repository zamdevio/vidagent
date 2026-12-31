// apps/cli/src/engine/backup.ts - config backups with duplicate suppression.
// One copy per content: if the file matches the most recent backup, skip.
import { existsSync, readFileSync, mkdirSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

export function backupsDir(): string {
  return join(MANAGED_DIR_SAFE(), "backups");
}
function MANAGED_DIR_SAFE(): string {
  switch (process.platform) {
    case "darwin": return join(homedir(), "Library", "Application Support", "vidagent");
    case "win32": return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "vidagent");
    default: return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "vidagent");
  }
}

function sha256(text: string): string {
  return new Bun.CryptoHasher("sha256").update(text).digest("hex").slice(0, 16);
}

export interface BackupResult {
  saved: boolean;      // false = duplicate of the last backup
  path?: string;
  reason?: string;
}

/** Save a specific previous content for a user config (dedupes identical content). */
export function backupUserText(path: string, content: string): BackupResult {
  const dir = backupsDir();
  mkdirSync(dir, { recursive: true });

  const hash = sha256(content);
  const base = path.split(/[\\/]/).pop() ?? path;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const target = join(dir, `${base}.${stamp}`);

  // dedupe: any recent backup of the same base with the same content hash
  const siblings = readdirSync(dir).filter((f) => f.startsWith(base)).sort();
  for (const sib of siblings.slice(-5).reverse()) {
    if (sha256(readFileSync(join(dir, sib), "utf8")) === hash) {
      return { saved: false, path: join(dir, sib), reason: "unchanged since last backup" };
    }
  }

  writeFileSync(target, content);
  // retention: keep the newest 5 per config file
  const kept = siblings.concat(target.split(/[\\/]/).pop()!).slice(-5);
  for (const f of readdirSync(dir)) {
    if (f.startsWith(base) && !kept.includes(f)) {
      try { unlinkSync(join(dir, f)); } catch {}
    }
  }
  return { saved: true, path: target };
}

/** Backup a user config before we modify it. Dedupes by content hash. */
export function backupUserFile(path: string): BackupResult {
  if (!existsSync(path)) return { saved: false, reason: "file absent - nothing to back up" };
  return backupUserText(path, readFileSync(path, "utf8"));
}
