# Phase 008 — Distribution pipeline v2 (npm + platform artifacts + installers + self-upgrade)

**Status: PLANNED — execute after stage 2 (engine parity). Modeled 1:1 on ocproxy's
pipeline (.github/workflows/release.yml + scripts/install.sh|install.ps1 + upgrade.ts).**

## Goal
`vidagent` becomes installable and upgradable exactly like ocproxy:
```
curl -fsSL https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.sh | bash
# or on win32:
irm https://raw.githubusercontent.com/zamdevio/vidagent/main/scripts/install.ps1 | iex
vidagent upgrade --apply
```
...plus npm availability and per-platform GitHub release artifacts.

## Findings (ocproxy pipeline anatomy — the pattern to mirror)

### release.yml = 3 jobs
1. **verify** (ubuntu): `pnpm install --frozen-lockfile` → `versions:verify` (tag ==
   package version, via `scripts/release/sync.mjs --verify`) → typecheck → test →
   build cli+web → `pnpm pack` → **validate the tarball**: no `workspace:` deps left,
   package name + version match the tag, `dist/web/index.html` is inside the package
2. **github-release**: `bun build --compile` per target → package archives
   (`tar -czf name.tar.gz <binary> web` for linux/mac, `zip` for windows) →
   **SHA256SUMS** → notes via `scripts/release/notes.mjs` (note.txt override if its
   version matches the tag, else commits since previous release) → `gh release
   create|edit --clobber` (idempotent re-runs)
3. **publish-npm**: setup-node + **npm trusted publishing** (`id-token: write`,
   `npm install -g npm@latest`) → publish from the verified artifact

### Assets (5 targets — matches bun compile support)
```
ocproxy-darwin-arm64.tar.gz   ocproxy-darwin-x64.tar.gz
ocproxy-linux-arm64.tar.gz    ocproxy-linux-x64.tar.gz
ocproxy-windows-x64.zip       (+ SHA256SUMS)
```
~38–52 MB each (bun runtime embedded — that's the standalone promise).
x86 32-bit: not a bun target, out of scope. windows-arm64: upstream notes x64 +
emulation instead (install.ps1 detects ARM64 and says so).

### install.sh / install.ps1 features
- arch detect (`uname -m` / `$env:PROCESSOR_ARCHITECTURE`), platform archive pick
- deps check (curl + sha256 tool with sha256sum/shasum/openssl fallbacks)
- SHA256 verification against SHA256SUMS
- prompts for `--bin-dir` (default `~/.local/bin`) and `--web-dir`
  (`~/.local/share/<name>/web`), `--yes` keeps defaults; env-var equivalents
- PATH management (adds bin-dir for later terminals, prints current-session command)
- reports existing installs, replaces them; network retries with backoff

### upgrade command (in-CLI)
`upgrade` checks latest release; `upgrade --apply` downloads the platform archive,
verifies, swaps the binary (log next to target: `upgrade.log`), restarts service.

## vidagent design

### npm
- **publish as bare `vidagent`** — verified available on registry.npmjs.org (404 today).
  Also claim `@zamdevio/vidagent` as a safety alias later if wanted.
- Source edition needing Bun (ocproxy model). Optional later upgrade:
  `optionalDependencies` per-platform binaries (esbuild pattern) — not a blocker.
- **Reserve the name early**: publish a 0.0.1 placeholder once the package.json is
  shaped, so `vidagent` doesn't get squatted while we build.
  **Progress 2026-12-29:** `pkgclaim create vidagent` done → claim package at
  `~/Npm/vidagent` (0.0.1, MIT, cli stub, description + homepage point at the repo).
  **Name RESERVED:** `vidagent@0.0.0-stage` published under `zamdev`. NOTE: npmjs itself
  creates the `0.0.0-stage` stub placeholder during its web-auth publish flow (npm-side
  behavior, not a pkgclaim bug) — it resolves/promotes as the real version publishes.
  Finish in the authed terminal when convenient: `pkgclaim publish vidagent -y` →
  `npm dist-tag add vidagent@0.0.1 latest`.

### release.yml v2 (replace today's single-job workflow)
```
verify:         bun install (frozen lockfile) -> versions:verify (VERSION ==
                apps/cli/package.json version == tag) -> tsc typecheck -> bun test ->
                build apps/cli + apps/web -> pack npm tarball -> validate tarball
                (name/version/tag match, no workspace: deps, dist/web/index.html present)
github-release: compile 5 targets (bun build --compile) -> package archives
                (tar.gz: vidagent-linux-x64, linux-arm64, darwin-x64, darwin-arm64;
                zip: vidagent-windows-x64) each with binary + web/ -> SHA256SUMS ->
                notes.mjs -> gh release create|edit --clobber
publish-npm:    setup-node + trusted publishing -> npm publish vidagent
```
- Cross-compiling all targets from one ubuntu runner works (ocproxy does it — no matrix needed)
- `scripts/release/notes.mjs` + `sync.mjs --verify`: port from ocproxy, s/ocproxy/vidagent/

### Asset bundling (the standalone promise)
- `apps/web` build output → `apps/cli/dist/web` → **shipped in every archive** as `web/`
- Installer copies to the platform web-dir; the binary serves the dashboard from there
- Placeholder `dist/web/index.html` from day 1 (stage 3 fills it) so the pipeline
  contract holds before the dashboard exists
- `vidagent doctor` gains a web-assets check (missing → restore command, ocproxy's
  `pair assets --install` pattern)

### upgrade (CLI-native)
- `vidagent upgrade` / `upgrade --apply` — same UX as ocproxy
- Platform archive for the running target, SHA256SUMS verification, swap binary,
  `upgrade.log` next to target
- Replaces the PSD1-era zip-sync self-upgrade for the portable edition; the win32
  edition keeps its own upgrade until stage-4 parity
- The tags-API feed (decision 0003) stays — no Releases-API dependency

### installers
- `scripts/install.sh` + `scripts/install.ps1`: port ocproxy's, defaults
  `--bin-dir ~/.local/bin` / `%LOCALAPPDATA%\vidagent`, web-dir
  `~/.local/share/vidagent/web` / `%LOCALAPPDATA%\vidagent\web`, `--yes`/`-Yes`
- win32 note: ARM64 machines get the x64 build + emulation message (match ocproxy)

## Sequencing
1. **Stage 2 first** (engine parity: install/uninstall/doctor/upgrade commands in the
   Bun CLI) — distribution without a working install command is pointless
2. Pipeline v2 (this phase) — verify+github-release jobs first (npm publish last)
3. **Reserve `vidagent` on npm** before stage 2 completes
4. install.sh/ps1 + upgrade command
5. v2.0.0 tag = first fully distributed release

## Acceptance
- Fresh linux box: `curl | bash` → `vidagent doctor` runs standalone (no bun/node)
- Same on win32 with install.ps1
- `vidagent upgrade --apply` moves to the next release and verifies SHA256
- npm: `npm i -g vidagent` works where Bun exists
- Release page shows 5 archives + SHA256SUMS + generated notes for every tag
