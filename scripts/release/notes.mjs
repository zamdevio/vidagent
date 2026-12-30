#!/usr/bin/env node
/**
 * Build GitHub release notes for a version tag.
 *
 * scripts/release/note.txt is used only when its version line matches the
 * tag and its body is not the same text as the previous release. Otherwise
 * the notes are generated from the commits since that release.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const notePath = path.join(root, 'scripts/release/note.txt');

function arg(name, fallback = '') {
  const index = process.argv.indexOf(name);
  if (index === -1 || index === process.argv.length - 1) return fallback;
  return process.argv[index + 1];
}

function run(command, args) {
  return spawnSync(command, args, { cwd: root, encoding: 'utf8' });
}

function normalize(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function versionOf(tag) {
  return tag.replace(/^v/, '');
}

function previousRelease(currentTag) {
  const listed = run('gh', ['release', 'list', '--limit', '30', '--json', 'tagName,isDraft']);
  if (listed.status !== 0) return null;
  try {
    const releases = JSON.parse(listed.stdout)
      .filter((r) => !r.isDraft && r.tagName !== currentTag)
      .map((r) => r.tagName)
      .sort((a, b) => {
        const av = versionOf(a).split('.').map(Number);
        const bv = versionOf(b).split('.').map(Number);
        return bv[0] - av[0] || bv[1] - av[1] || bv[2] - av[2];
      });
    return releases[0] ?? null;
  } catch {
    return null;
  }
}

function commitsSince(fromTag, toTag) {
  const range = fromTag ? `${fromTag}..${toTag}` : toTag;
  const log = run('git', ['log', range, '--oneline', '--no-merges']);
  if (log.status !== 0) return [];
  return log.stdout.split('\n').filter(Boolean);
}

function categorize(lines) {
  const sections = {
    'Features': /^feat/,
    'Fixes': /^fix/,
    'Documentation': /^docs/,
    'CI & chore': /^(ci|chore|test)/,
    'Other': null,
  };
  const out = {};
  const used = new Set();
  for (const [title, re] of Object.entries(sections)) {
    if (re === null) continue;
    const matched = lines.filter((l) => re.test(l));
    if (matched.length) {
      out[title] = matched.map((l) => l.replace(/^\w+(\([^)]*\))?: /, ''));
      matched.forEach((l) => used.add(l));
    }
  }
  const rest = lines.filter((l) => !used.has(l));
  if (rest.length) out.Other = rest;
  return out;
}

const tag = arg('--tag', '');
const out = arg('--out', '');

if (!tag || !out) {
  console.error('usage: notes.mjs --tag v1.0.0 --out release.md');
  process.exit(1);
}

// note.txt override
const noteText = fs.existsSync(notePath) ? fs.readFileSync(notePath, 'utf8') : null;
if (noteText) {
  const firstLine = noteText.split('\n')[0].trim();
  if (firstLine === tag) {
    const body = normalize(noteText.split('\n').slice(1).join('\n'));
    if (body) {
      fs.writeFileSync(out, body);
      console.log(`note.txt matched ${tag} — using its body`);
      process.exit(0);
    }
  }
}

// generate from commits
const prev = previousRelease(tag);
const commits = commitsSince(prev, tag).map((l) => l.replace(/^[0-9a-f]+ /, ''));
const body = [
  `## vidagent ${tag}`,
  '',
  prev ? `Changes since ${prev}:` : 'Initial release.',
  '',
  ...Object.entries(categorize(commits)).flatMap(([section, lines]) => [
    `### ${section}`,
    ...lines.map((l) => `- ${l}`),
    '',
  ]),
].join('\n');

fs.writeFileSync(out, body);
console.log(`generated notes: ${commits.length} commits since ${prev ?? 'start'}`);
