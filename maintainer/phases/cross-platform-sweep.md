# Phase — cross-platform sweep + install-method-aware upgrade

**Status: OPEN — sweep now, pipeline after sweep passes.**

## 1. Cross-platform sweep (linux/wsl → mac + win32 native)

Audit every file in `apps/cli/src/` and `packages/*/src/` for platform assumptions.
Each item: file → issue → fix.

### Known platform boundaries
| Concern | linux/wsl (current) | darwin | win32 |
|---|---|---|---|
| Managed dir | `~/.config/vidagent` | `~/Library/Application Support/vidagent` | `%APPDATA%\vidagent` |
| PATH shim dir | `~/.local/bin` | `/usr/local/bin` or `~/.local/bin` | npm shim dir (under mise/nvm) |
| Node/pm | system npm | system npm (or homebrew) | mise/nvm/volta-managed |
| ffmpeg | apt (`sudo apt install`) | brew | winget (`Gyan.FFmpeg`) |
| docker | native engine (`get.docker.com`) | Docker Desktop (brew cask) | Docker Desktop (winget) |
| shell profile | `.bashrc` / `.zshrc` | `.zshrc` | env vars via setx (no rc file) |
| ocproxy install | install.sh | install.sh | install.ps1 |
| backtick/paths | POSIX paths | POSIX paths | backslash-safe via `join()` |

### Sweep checklist (grep-verify each)
- [ ] No hardcoded `sudo` (mac/win32 don't need it; linux only for apt)
- [ ] No hardcoded `apt`/`dnf` outside linux-only branches
- [ ] No `~/.bashrc` writes on darwin (`.zshrc` only) or win32 (setx instead)
- [ ] No POSIX-only `stty`/`/dev/tty` on win32 (clack handles TTY natively)
- [ ] `join()` for all paths (no string concatenation with `/` or `\`)
- [ ] `process.platform` gates before `apt`, `brew`, `winget` calls
- [ ] `homedir()` from node:os, never `process.env.HOME` alone (win32: USERPROFILE)
- [ ] Version probes handle stderr-only tools (ffmpeg exit 8)
- [ ] `bun link` shim path: `~/.bun/bin` on all platforms (verify bun does this on win32)
- [ ] `npm config get prefix` works on mise/nvm/volta (all handled by detectPM)

### Darwin-specific
- [ ] `brew` used for ffmpeg/node/docker cask
- [ ] `~/Library/Application Support/vidagent` for managed dir
- [ ] fish config at `~/.config/fish/config.fish` (XDG on mac too)
- [ ] `launchctl setenv` hinted for GUI-launched apps (optional, printed)

### Win32-specific
- [ ] `setx` for persistent env vars
- [ ] `winget` for system tools (node, ffmpeg, docker, desktop)
- [ ] `npm prefix -g` under mise → shim may be shadowed (document, don't fight)
- [ ] No POSIX `which` — use `where` or Bun.spawnSync with `where.exe`
- [ ] clack prompts render correctly on Windows Terminal (verified in prior sessions)

## 2. Install-method-aware upgrade (drop `vidagent update` from the queue)

`vidagent upgrade` is the only command. It **detects how the current binary was installed**
and behaves accordingly:

| Install method | Detection | upgrade behavior |
|---|---|---|
| **bun link** (dev symlink) | shim path resolves inside the repo (`~/Tools/vidagent/apps/cli/...`) | BLOCKED: print "this is a dev install — git pull for the latest code" + optional `git pull --ff-only` |
| **npm/pnpm global** (from registry or `add -g .`) | shim path inside `node_modules/` of a global prefix, package.json version matches a published version | offer: `npm install -g vidagent@latest` (npm) or `pnpm add -g vidagent` |
| **standalone binary** (compiled, from install.sh/ps1 or upgrade) | shim path is a compiled binary NOT inside node_modules or the repo | download platform artifact from GitHub releases, SHA256 verify, atomic swap |
| **unknown** | no shim, no binary | print install instructions per platform |

Detection logic (in `upgrade.ts`):
```ts
const exe = resolveSelf(); // realpath of the running binary
if (exe.includes("/apps/cli/") || exe.includes("\\apps\\cli\\")) → bun-link
if (exe.includes("node_modules/")) → package-manager
else → standalone
```

The npm registry check: `GET https://registry.npmjs.org/vidagent` → `dist-tags.latest` →
compare with local package.json version. Standalone: tags API (existing).

## 3. npm publish plan
- `packages/cli/package.json` is the publishable package (name: `vidagent`, bin: `vidagent`)
- `packages/core` + `packages/manifest` are workspace deps — for publish, either:
  a. inline them into the CLI bundle at build time (bun build already does this)
  b. publish them as scoped packages (`@vidagent/core`, `@vidagent/manifest`) — cleaner but more setup
  → **a** for now: bun bundles everything, the published package is self-contained
- Replace the 0.0.0-stage stub: `npm publish` with the real version once CI passes
- The stub name `vidagent` is already reserved by zamdev — same account publishes the real one

## 4. Drop `vidagent update` from the queue
The "update upstream tools" flow (cuthol/agentcut/kinocut refresh) folds into
`vidagent install` (health probes already skip healthy, recover broken). No separate
command needed. Remove from the queue/phases.
