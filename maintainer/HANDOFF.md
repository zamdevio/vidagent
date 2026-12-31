# HANDOFF — current repo state & next agent work

**Updated:** 2027-01-01 · **Current release:** `v1.0.4` (tag `74209b0`, GitHub Latest,
npm `vidagent@1.0.4`) · **Current main:** post-v1.0.4 Windows lane B fixes + this handoff.

Read this file first, then follow the matching prompt below. Prompts are copy-paste ready.
**Do not reuse/delete tag `v1.0.4` now** — it is published on GitHub and npm. Any next release
needs a new tag (e.g. `v1.1.0` / `v1.0.5`) and maintainer approval; never tag/release without
being asked.

## Current state (verified 2027-01-01)

- **Shipped v1.0.4:** turnkey setup R1–R6 (agent wiring, skills + MCP for OpenCode/Claude/Codex,
  embedded edge-tts voiceover + `vidagent voice list`, playbook + templates, `vidagent new`),
  wire/launchers (in-place token updates, model pickers, daemon refresh), ocproxy 0.5.0
  translation integration. GitHub release has 5 compiled artifacts + `SHA256SUMS`; npm
  trusted publishing configured and validated with `vidagent@1.0.4`.
- **Live Windows lane B test (2027-01-01, via PowerShell directly from WSL):**
  - Windows ocproxy upgraded `0.4.0 → 0.5.0`; its persistent config port is **7421**
    (`ocproxy config set port 7421`). **7420 is occupied by a WSL `@domora` process**;
    WSL ocproxy is restored/running on **7410**. Windows service is running on 7421;
    built-in `opencode-free` is enabled/reachable.
  - Windows installed tools: node/uv/ffmpeg/opencode 2.6.7/cuthol 0.4.0/agentcut 0.2.40,
    Claude Code **2.1.358**, Codex **0.180.0**, vidagent release binary **1.0.4** in
    `%LOCALAPPDATA%\vidagent\vidagent.exe`. `vidagent install --agents claude,codex --yes`
    and `wire claude/codex --upstream=opencode-free` ran on Windows.
  - Post-v1.0.4 fixes now on `main` (verified with a Windows dev build from working tree,
    not yet in the v1.0.4 release binaries):
    - dynamic ocproxy port (`configuredPort()` in `engine/ocproxy.ts`) used by
      `wire`/`launch`; Codex provider `base_url` updates when port changes;
    - Claude cuthol MCP fallback when cuthol setup prints G632 manual registration on
      Windows (`wireAgent` adds cuthol via `claude mcp add`; cuthol still owns its entry
      when cuthol setup succeeds);
    - `doctor` uses `envShPath()` (managed dir on Windows is `%APPDATA%\vidagent`);
    - launcher Windows spawn fixes: resolve shims with `Bun.which()`; run npm `codex.js`
      via `node` to avoid cmd.exe quoting errors; `PORT`/port cleanup;
    - PowerShell 5.1 `SHA256SUMS` byte[] decode, BOM-stripping JSON readers, Windows backup
      filename path fix, release workflow `--draft=false --latest`.
  - Verified with dev build on Windows: `wire` both drivers on 7421; `claude mcp` includes
    `cuthol/agentcut/kinocut/yabbe`; `codex` config `base_url = http://127.0.0.1:7421/v1`;
    `doctor` **26 ok · 3 skip · 0 warn**; `vidagent claude --version` and `vidagent codex
    --version` launch; `vidagent codex debug models` shows 10 `opencode-free` models.
  - **Not confirmed:** full chat through wrappers on Windows — the `opencode-free` upstream
    quota/request hung (opencode-free is the only configured Windows upstream; no API key
    copied). Test chat with a working upstream/key on Windows when available. Details and
    quirks are in `maintainer/systems/windows-quirks.md` + `maintainer/shipped/v1.0.4.md`.
- **WSL/live configs** from earlier validation: ocproxy 7410 running; managed env tokens
  for Venice/FreeAI exist in `~/.config/vidagent`; do not copy secrets into repo.
- **Repo hygiene:** `main` contains the fix commits + this handoff; working tree should be
  clean. Maintainer phase drafts `feedback-loop-upgrade.md` and
  `non-technical-friction.md` are committed as planned work (not implemented).
  `maintainer/systems/upgrade-flow.md` was already annotated with a historical-win32 note
  and still needs the rewrite in Prompt 1.
- **Tests at handoff:** `bun test` → **70 pass / 0 fail**; clean build passes; CI/release
  scripts live in `.github/workflows/{ci,release}.yml`. CI verify commands:
  `bun install --frozen-lockfile`, `node scripts/release/sync.mjs --verify`,
  `bun build apps/cli/src/index.ts --target bun --outfile /dev/null`, `bun test`,
  `bun run manifest:check` (release workflow also builds with version injection + packs npm).
- **Version source:** `apps/cli/package.json` (currently `1.0.4`); sync root/core with
  `node scripts/release/sync.mjs` (reads cli version). No root VERSION file.
- **Windows testing helper:** from WSL invoke
  `/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command '...'`;
  start with `Set-Location $env:TEMP` to avoid UNC cwd warnings. To build a Windows dev exe
  from WSL: `bun build apps/cli/src/index.ts --compile --target bun-windows-x64 --define
  "__VIDAGENT_VERSION__:\"1.0.4\"" --outfile /tmp/vidagent-win-dev.exe` then copy to
  `C:\Users\...\AppData\Local\Temp\`. Windows ocproxy service/config port is 7421.

## Prompt 1 — Make `vidagent upgrade` complete (do this first)

Copy-paste to a fresh agent:

```text
Work in the vidagent repo at /home/amf/Tools/vidagent (WSL2 Ubuntu). From Windows the
UNC path is \\wsl.localhost\Ubuntu\home\amf\Tools\vidagent; if git complains about safe
directory from Windows, use:
  git -c safe.directory='//wsl.localhost/Ubuntu/home/amf/Tools/vidagent' -C '\\wsl.localhost\Ubuntu\home\amf\Tools\vidagent' <cmd>
Do NOT add that to global git config.

Repo state at handoff: v1.0.4 is already published on GitHub + npm; `main` should be clean
after this handoff commit. Inspect `git status` and `git log --oneline -8` first; never
revert or overwrite existing work; only make targeted additions for this task and report
which files you changed. Do NOT create/move/delete git tags or publish npm/GitHub releases
in this task — the maintainer owns releases. The next release must be a NEW tag (v1.0.5 or
later); v1.0.4 must not be reused (it is already on npm). Include the post-v1.0.4 Windows
lane B fixes already on main in your testing; don't regress dynamic ocproxy port handling.

Start by reading, in order:
1. maintainer/README.md (conventions: phases are plans, systems/ holds specs)
2. maintainer/HANDOFF.md (current state + Windows lane B receipt)
3. maintainer/phases/feedback-loop-upgrade.md (the plan + acceptance criteria)
4. apps/cli/src/commands/upgrade.ts
5. apps/cli/src/engine/agent-setup.ts (seedVidagentSkill, skillsState, probeAgent, wireAgent)
6. apps/cli/src/engine/extensions.ts (installEmbeddedExtension, embeddedExtensionState)
7. apps/cli/src/commands/install.ts (~agent + MCP wiring section)
8. apps/cli/src/commands/doctor.ts, apps/cli/src/index.ts, apps/cli/src/version.ts,
   apps/cli/src/engine/ocproxy.ts (configuredPort / env paths)
9. maintainer/systems/upgrade-flow.md, docs/guide.md, docs/troubleshooting.md

Goal: close the field feedback loop so a non-technical user can run ONE command after you
ship a fix and actually get it:

  friend uses setup -> reports friction -> maintainer fixes -> friend runs
  `vidagent upgrade --apply --yes` -> fixed

Currently upgrade.ts downloads the platform archive, verifies SHA256SUMS, and swaps the CLI
binary, but installed skills and the TTS extension stay on the old version. Implement the
phase:

1. After a successful binary swap, re-sync owned assets using existing idempotent helpers
   (no new installers, no network downloads beyond the existing binary/SHA fetch):
   - seedVidagentSkill for every agent where probeAgent(a).present
   - embedded TTS extension file-set sync (~/.cuthol/extensions/tts-command/)
   - wireAgent / wireMcpServers for already-selected agents only
   - preserve backups, never clobber user-owned config entries, skip cleanly when
     hashes/content match, and print a short "what changed" summary.
   Keep --check-only (exit codes 0 current / 10 update / 1 error) and --force semantics intact.
   Note: `wireAgent` currently owns the Windows cuthol fallback and uses dynamic ocproxy
   port; keep those working. `upgradeCommand(flags, root)` receives root for dev checkouts;
   standalone binaries have no repo package.json (already handled).

2. Version-drift detection in doctor: compare .vidagent-skill.json.version and the TTS
   extension's version/hash against VERSION; emit an actionable row such as
   "skills stale (1.0.3 -> 1.0.4) — run 'vidagent upgrade --apply --yes'" (and a similar
   TTS/extension stale row). Upstream cuthol skills stay count-checked (we don't own their
   versions). NOTE: the TTS extension currently has NO version marker; add one (e.g.
   `.vidagent-extension.json` with version/hash, written by installEmbeddedExtension and
   removed by uninstall while keeping existing "only managed files removed" semantics) or
   derive drift from the embedded file-set hash; document the choice. Keep doctor's other
   per-client rows (CLI, skills, MCP) and Windows envShPath behaviour.

3. Add `vidagent report`: paste-ready redacted diagnostic bundle for bug reports —
   vidagent version, doctor output, installed skill/extension marker versions, OS/shell,
   and current project's cuthol.sequence.json digest if inside a project (do not dump
   source/content). Redact tokens/secrets (managedEnv, tokens, Authorization, keys) and
   absolute user paths (replace home with ~ or <home>, keep relative/project info) by
   default. Add help text, wire it into apps/cli/src/index.ts, and add tests for redaction.

4. Update docs/guide.md, docs/troubleshooting.md, and maintainer/systems/upgrade-flow.md
   (currently still contains a historical win32 core/upgrade.ps1 + VERSION + launcher
   button-number flow and a note pointing at the phase) to the REAL Bun flow:
   `vidagent upgrade --apply --yes` re-syncs owned assets, then `vidagent doctor` shows
   0 stale rows; `--check-only` exit codes 0/10/1; `--force`; npm trusted publishing/release
   ritual already works. Update maintainer/phases/feedback-loop-upgrade.md status to
   in-progress -> shipped when acceptance passes, and add a release record under
   maintainer/shipped/ ONLY if a new version is actually tagged (do not tag yourself).

Constraints:
- Bun CLI codebase (TypeScript); no win32 PowerShell leftovers, no pnpm/npm dev flow
  references (npm only for published global package).
- No paid services or cloud dependencies; keep everything free/keyless.
- Do not touch upstream cuthol skills or user configs outside owned entries.
- Cross-platform: Bun.which, join()/homedir()/APPDATA; compiled standalone + npm + bun-link
  must ship embedded assets; don't regress Windows lane B or dynamic ocproxy port.
- Never reuse/delete v1.0.4 tag; no release/tag/npm publish without maintainer approval.

Verify before reporting done (repo CI does not have a `typecheck` script):
- `bun test` (currently 70 pass / 0 fail) and `bun build apps/cli/src/index.ts --target bun
  --outfile /dev/null`; `bun run manifest:check`; `node scripts/release/sync.mjs --verify`.
- `vidagent upgrade --check-only` exit code 0 on current version (or 10 if newer exists).
- idempotency: run the asset re-sync twice, second run reports no changes and leaves config
  bytes identical; test on an isolated HOME/temp config (backup/dedupe intact).
- `vidagent doctor` shows 0 stale rows after re-sync; doctor still works on Windows paths.
- `vidagent report` output contains no secrets or raw absolute paths (test with fake
  managedEnv token/home paths and assert redaction).
- Windows lane B smoke if useful: compiled dev exe via PowerShell from C:\Temp, Windows
  ocproxy is configured on port 7421 (7420 is occupied by @domora in WSL), WSL is 7410.

Return: files changed, test results, any remaining gaps.
```

## Prompt 2 — Non-technical friction fixes (after Prompt 1 ships)

Copy-paste to a fresh agent after Prompt 1:

```text
Same repo and constraints as before (/home/amf/Tools/vidagent, WSL2 Ubuntu; Windows UNC
path and git safe.directory syntax as in Prompt 1; repo should be clean; inspect git
status/log first; do not revert existing work; do NOT tag/release or reuse v1.0.4; next
release needs a maintainer-approved new tag). Read maintainer/HANDOFF.md first.

Read maintainer/phases/non-technical-friction.md (and style-recipes.md for the cinematic
template formula) and implement P0 in order, then P1/P2:

1. `vidagent qa` — automated visual QA that works without a vision model: sample scene
   midpoints from the rendered video (or composition metadata), print recognized text +
   normalized y-band + dominant/tint palette, warn on clipped/overflowing/off-band
   headlines, and write a contact sheet PNG for a human to eyeball. Optional uv OCR deps
   (pillow, numpy, rapidocr-onnxruntime) with stdout/JSON output and stdlib fallback if
   unavailable; no network at QA time once deps exist; add help/index/tests. Playbook
   update: for text-only agents, `verify` + `vidagent qa` is the automated gate; contact
   sheet is the human gate (update package skill SKILL.md + references if needed).

2. Script-to-voice footguns:
   - `vidagent synth <SCRIPT.md>` (and/or make `vidagent new` also emit a plain script-only
     .txt): extract ONLY the `## Script` section (strip markdown headers/bullets/blockquote
     markers, ignore metadata + `## Writing rules`) and pass that to cuthol speech
     synthesize (project default provider/voice), so passing SCRIPT.md never reads the
     markdown header. Add pure extraction tests using the real SCRIPT.md format.
   - Normalize Turkish dotless ı -> i in
     packages/extensions/tts-command/edge-tts-words.py before word alignment (and apply
     consistently to emitted word text) so C.word("It's called Blood") resolves; test the
     normalization and document in references/pitfalls.md. Keep provider 4-file extension
     (plus any agreed marker) synced via reinstall/upgrade paths.

3. Plain-English "what to do next" entries in docs/troubleshooting.md and
   packages/skills/vidagent/references/pitfalls.md for the live-hit quirks listed in the
   phase doc: Cuthol MCP guide/render action:null → use same operation via CLI flags
   fallback; CUTHOL-G234 transient 1006 → retry / different voice or network; G407 fonts
   (declare @font-face / ship fonts in template); G509 unchecked composition → preview;
   `cuthol workspace undo` is wrong → `workspace journal undo`; G632 manual agent config;
   G212 harmless. Record the Cuthol MCP arg quirk in maintainer/systems/windows-quirks.md
   and maintainer/agents/opencode.md.

4. P1 #5: fix `vidagent new --add-to <dir>` so it creates `<dir>/<name>` rather than
   scattering files directly into `<dir>` (recommended), or explicitly document the exact
   contract in `vidagent new --help` and docs/guide.md; make the non-empty error say which
   path it tried. Update tests (new.test.ts integration) and README/SCRIPT path output for
   the chosen contract.

5. P2 #6: add a "what works right now" summary to doctor and docs/guide.md: the free
   headless path (TTS edge-tts online + HyperFrames/Cuthol/Kinocut headless), what needs
   one extra install (Parakeet ~640 MB local ASR; Kinocut extras), and what needs the
   browser Studio (agentcut). Keep doctor's existing 26 ok / 3 skip / 0 warn style useful
   to non-technical users; avoid raw diagnostic codes without next steps.

Acceptance criteria are in maintainer/phases/non-technical-friction.md. Run repo validation:
`bun test`, `bun build apps/cli/src/index.ts --target bun --outfile /dev/null`,
`bun run manifest:check`; test templates with cuthol `composition.preview`/`verify` on
Linux/WSL and Windows if possible. Update the phase status when done (shipped only when
accepted); leave version bumps/tags/releases to the maintainer. Return files changed, test
results, remaining gaps.
```

## Other notes for the next agent

- **Prompt tip for testers:** `vidagent doctor` + exact error line, or `vidagent report`
  after Prompt 1 lands, makes the fix loop fast.
- **Bug tracker:** `maintainer/phases/bugs.md` (OPEN) — uninstall/`uni` P0 crash
  (`sym` not imported) plus 8 follow-ups (data-section semantics, Windows-style
  backslash paths, repeatable `--data`, spaced paths, empty-action mislabel,
  extra-data mapping, positional ids). Repo/docs scan found no further code crashes;
  friction items stay in `non-technical-friction.md`.
- **Do not lose:** v1.0.4 release records in `maintainer/shipped/v1.0.4.md`; Windows quirks
  in `maintainer/systems/windows-quirks.md`; phase docs in `maintainer/phases/`; embedded
  assets under `packages/`; release workflow + trusted publishing setup.
- **Do not regress:** `vidagent claude|codex` zero-write launchers; OpenCode config gating
  (only when selected+present); token update-in-place unless `--rotate`; Codex daemon
  restart after config/catalog/MCP change; dynamic ocproxy port (`configuredPort`
  reads `ocproxy config get port`); per-agent backups under managed dir; `vidagent new`
  never auto-launches an agent and requires no network.
- **Release gate:** next version must be tagged only with maintainer approval; release
  workflow needs `verify` + `github-release` + `publish-npm` green; npm trusted publisher
  for `zamdevio/vidagent` + `release.yml` is configured and validated by v1.0.4.
