#!/usr/bin/env node
/**
 * Keep release versions aligned.
 *
 * Source of truth: apps/cli/package.json version.
 *
 *   node scripts/release/sync.mjs --verify
 *   node scripts/release/sync.mjs --sync  (from root package.json version)
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const PACKAGE_PATHS = [
  'package.json',
  'apps/cli/package.json',
  'packages/core/package.json',
];

function readJson(rel) {
  return JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
}

function versions() {
  const map = {};
  for (const rel of PACKAGE_PATHS) {
    map[rel] = readJson(rel).version;
  }
  return map;
}

function verify() {
  const all = versions();
  const unique = [...new Set(Object.values(all))];
  if (unique.length !== 1) {
    console.error('version mismatch:');
    for (const [rel, v] of Object.entries(all)) console.error(`  ${rel}: ${v}`);
    process.exit(1);
  }
  console.log(`versions aligned: ${unique[0]}`);
}

function sync(from) {
  for (const rel of PACKAGE_PATHS) {
    const p = path.join(root, rel);
    const pkg = JSON.parse(readFileSync(p, 'utf8'));
    pkg.version = from;
    writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n');
  }
  console.log(`synced all package versions to ${from}`);
}

const mode = process.argv[2];
if (mode === '--verify') verify();
else if (mode === '--sync') {
  const rootPkg = readJson('package.json');
  sync(rootPkg.version);
} else {
  // sync workspace manifests from apps/cli (source of truth)
  const cli = readJson('apps/cli/package.json');
  for (const rel of PACKAGE_PATHS) {
    if (rel === 'apps/cli/package.json') continue;
    const p = path.join(root, rel);
    const pkg = JSON.parse(readFileSync(p, 'utf8'));
    pkg.version = cli.version;
    writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n');
  }
  console.log(`workspace manifests synced to ${cli.version}`);
}
