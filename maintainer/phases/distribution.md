# Phase — distribution pipeline

**Status: SHIPPED for v1.0.4 — CI + installers + npm trusted publishing verified; next-release upgrade check remains.**

## What's built

### release.yml (`.github/workflows/release.yml`)
Three jobs, ocproxy model:
1. **verify** — install → version sync check → typecheck → test → build with version injection → npm pack → validate tarball (name, version matches tag, no workspace deps)
2. **github-release** — 5-target compile (linux-x64/arm64, darwin-x64/arm64, win32-x64) with `--define __VIDAGENT_VERSION__` injection → archives → SHA256SUMS → notes.mjs → `gh release create|edit --clobber`
3. **publish-npm** — npm trusted publishing (`id-token: write`, provenance) from the verified tarball

### scripts/release/
- **notes.mjs** — release notes from commits since previous tag (note.txt override supported), categorized by type
- **sync.mjs** — `--verify` (all package versions aligned) / sync from root

### scripts/install.sh + scripts/install.ps1
- arch detect (`uname -m` / `PROCESSOR_ARCHITECTURE`), platform archive pick
- SHA256 verify against SHA256SUMS
- bin-dir prompts (default: `~/.local/bin` / `%LOCALAPPDATA%\vidagent`)
- PATH management (bash/zsh profile line, fish hint, win32 User PATH)
- retries, existing-install check, version pinning via `--version`

### version injection
`bun build --define '__VIDAGENT_VERSION__:"x.y.z"'` at compile time — the standalone
binary carries the release version without reading package.json at runtime.
Repo dev (bun link) reads `apps/cli/package.json` directly (hot-reloads).

### npm package (`apps/cli/package.json`)
- name: **vidagent** (bare, already reserved by zamdev)
- bin: `dist/cli.js` (bundled, workspace deps inlined by bun build)
- `files`: `dist/` only (no source, no tests, no manifest)
- `prepublishOnly`: builds + injects version from package.json

## Release ritual

```bash
# 1. bump the version (source of truth: apps/cli/package.json)
node scripts/release/sync.mjs --verify  # after bumping all package.jsons

# 2. commit + tag + push
git add -A && git commit -m "release: v1.0.4"
git tag v1.0.4 && git push origin main && git push origin v1.0.4
# CI: verify → github-release (5 artifacts + SHA256SUMS) → publish-npm

# 3. users upgrade
vidagent upgrade --apply   # or: npm install -g vidagent@latest
```

## First-release verification (v1.0.4)
- [x] CI runs green end-to-end (verify → github-release → publish-npm) — run `52981116960` attempt 2
- [x] `install.sh` on fresh Linux/WSL (temp bin dir, SHA256 verified)
- [x] `install.ps1` on real Windows via PowerShell (SHA256 verified, install --lane a, doctor, new, TTS)
- [ ] `vidagent upgrade --apply` moves to the next release (needs a newer tag) —
      must also re-sync owned skills + TTS extension, see
      [feedback-loop-upgrade.md](feedback-loop-upgrade.md)
- [x] npm package published `vidagent@1.0.4` with trusted publishing + provenance
- [x] npm tarball install smoke (see v1.0.4 shipped record)

## npm trusted publishing setup (one-time, manual)
1. npmjs.com → account settings → Publishing → "Trusted Publisher"
2. Add: repo `zamdevio/vidagent`, workflow `release.yml`
3. The package name `vidagent` is owned by zamdev (0.0.1 published via pnpm)
4. The CI publishes using OIDC — no NPM_TOKEN needed (npm >= 11.5.1 required)
5. Configured 2026-12-31 for `zamdevio/vidagent` + `release.yml`; first publish validated it
   (workflow permissions: npm publish / stage publish / dist-tag).
