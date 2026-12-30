# Phase — CLI, docs and repo polish

**Status: OPEN** — final pass before the pipeline phase. One PR-worth of polish,
no behavior changes unless a polish item exposes a bug.

## Scope

### 0. GitHub repo About/description (manual, pre-release)
The GH About still reflects the win32-era setup. Update via Settings or:
```bash
gh repo edit zamdevio/vidagent --description "Free local video editing with AI agents - one Bun CLI, local MCP editing servers, brain lanes via OpenCode free-lane or ocproxy"
gh repo edit zamdevio/vidagent --add-topic bun,ffmpeg,mcp,opencode,ocproxy,ai-agents,video-editing
```

### 1. Repo README
- Badges current: license, platform, powershell→**bun**, ocproxy, opencode, npm
  (`vidagent` once published)
- Centered title + one-paragraph pitch; screenshot/asciinema of the CLI if we have one
- Quick start matching the REAL flow: `bun link` (dev) / install script (users)
- Remove win32-era leftovers (PowerShell mentions, .bat references, Windows-only claims)
- The three docs that must be linked from the top: `docs/guide.md`, `docs/brain-lane.md`,
  `docs/examples.md`

### 2. docs/
- **`docs/guide.md`** (new, replaces how-to-use.md): the one doc a new user reads —
  install → lane choice → first edit → doctor → update. Non-terminal-friendly tone.
  Old how-to-use.md becomes a redirect stub or is deleted.
- **`docs/brain-lane.md`** — refresh: lane presets now match `packages/core` LANES
  (a, b-claude, b-codex, b-both) with the `--lane` flag shown
- **`docs/examples.md`** — verify every prompt still matches the installed tool names
  (cuthol/agentcut/kinocut/yabbe), drop references to removed flows
- **`docs/ocproxy.md`** — refresh: `--protocol` is gone (translation), token add uses
  `--providers`, wire command replaces manual env steps
- **`docs/troubleshooting.md`** — keep, append the live-fire bugs from the bun port
  (ffmpeg probe exit 8, uv lock timeout, docker registry denied, npm shim shadowing)
- **`docs/architecture.md`** — repo map already good; add packages/core to the diagram
- **Delete or fold**: quickstart.md (fold into guide.md), anything stale

### 3. maintainer/ filenames (drop prefixes, keep hyphens only when they aid scanning)
Current → New:
```
phases/ocproxy-translation.md → phases/ocproxy-translation.md       (shipped? move)
phases/003-progress-everywhere.md        → phases/progress.md
phases/004-driver-doctor.md              → phases/driver-doctor.md
phases/005-release-checksums.md          → phases/checksums.md
phases/006-registry-orphan-audit.md      → phases/orphan-audit.md             (win32 dropped - review)
phases/portable-core.md              → phases/portable-core.md            (keep, tracked)
phases/distribution.md      → phases/distribution.md
phases/999-ideas-parking-lot.md          → phases/ideas.md
phases/polish.md                         → phases/polish.md                   (keep)
phases/translation-hardening.md          → phases/translation-hardening.md    (ocproxy's own)
shipped/v1.0.0-mvp.md                    → shipped/v1.0.0.md
shipped/v1.0.1-self-upgrade.md           → shipped/v1.0.1.md
shipped/v1.0.2-claude-driver.md          → shipped/v1.0.2.md
shipped/v1.0.3-release-pipeline.md       → shipped/v1.0.3.md
agents/git.md                            → keep
agents/opencode.md / agentcut.md / claude-code.md / codex.md → keep
systems/...                              → keep (manifest.md, upgrade-flow.md, ci-release.md, windows-quirks.md, editing-mcps.md)
decisions/0001-...md                     → decisions/0001-manifest-architecture.md style is fine (numbered ADRs need the zero-padding)
```
Rules: no numeric phase prefixes (the filename should say the content), keep zero-padding
only for ADRs, hyphens only between words where they genuinely aid reading.
Update any cross-references (maintainer/README.md links).

### 4. CLI polish (small, no behavior change)
- `vidagent help` index: align summaries, add `about` to the list
- `config show`: print lane + driver token names from managed config (partially done)
- `uninstall --help` options alignment (14-char pad already; verify)
- Exit codes documented in help index footer

### 5. Consistency sweep
- Every doc says "Bun" not "pnpm/npm" for dev flows (npm only for the global-install
  trick and pipeline publishing)
- No references to: platforms/win32, VERSION file, env.sh-only activation,
  `--protocol` flags, `pnpm-workspace.yaml`
- LICENSE year/name check

## Acceptance
- A stranger can go README → guide.md → working install without asking anything
- `grep -ri "win32 edition\|VERSION file\|pnpm" docs/ maintainer/ README.md` returns
  only historical/decision records (which are allowed to mention history)
- All maintainer filenames follow the naming rules
- No doc references a command or flag that no longer exists
