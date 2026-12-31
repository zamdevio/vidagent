# Phase — turnkey setup: `vidagent new`, agent wiring, voiceover, playbook

**Status: implemented — R1–R6 complete; validated on Linux/WSL and Windows-native `new`/dry-run; manual WSL/Windows full-session gate + release tag pending.**

Goal: a new user runs `vidagent install`, then `vidagent new`, opens any of the
three supported agents (OpenCode, Claude Code, Codex) and talks. No manual MCP
config, no manual skills copy, no manual TTS install, no guessing the workflow.
Everything the maintainer did by hand to produce the showcase videos is either
installed by `vidagent` or described in a playbook the agent itself can read.

## Ground truth (2026-12-31 — code at `10791fe`, before writing any of this)

Facts the plan must respect, because the wiring already half-exists:

- **`vidagent install`**
  - installs lane-preset components from `packages/manifest/components.json`
    (`claude`/`codex` driver CLIs via `claudedriver`/`codexdriver` kinds, OpenCode
    via `opencode` kind, ocproxy via script, speech via `cuthol-speech` action).
  - **MCP wiring is OpenCode-only**: `install.ts` → `mcpSpecsFor()` →
    `wireMcpServers()` → `writeUserConfigSafely()` writes `~/.config/opencode/opencode.json`
    (`mcp.servers.<id>`). It runs unconditionally, even for lane B presets that
    don't include OpenCode.
  - **`setupArgs` in the manifest is dead**: cuthol declares
    `setupArgs: ["setup","--agent","opencode","--apply"]` but nothing in
    `plan.ts`/`runner.ts`/`install.ts` consumes `setupArgs`. So `cuthol setup`
    never runs during install → no cuthol skills are installed anywhere today.
  - claude/codex drivers get ONLY the CLI and the "run `vidagent wire ...`" hint.
- **`vidagent wire claude|codex`** (`commands/wire.ts`, `engine/drivers.ts`)
  - mints/updates an ocproxy client token, writes provider env + `/model`
    catalog/picker, activates shell env. **No MCP registration, no skills.**
  - `vidagent claude` / `vidagent codex` (`commands/launch.ts`) are zero-write
    launchers (session settings / `-c` overrides); they assume the user config
    is already wired by `wire`.
- **cuthol capabilities we can call** (cuthol 0.4.0, verified locally):
  - `cuthol setup --agent <id> --apply` accepts ids `opencode`, `claude-code`,
    `codex`, `cursor`, `gemini-cli`, `agents` (note: `claude-code`, not `claude`).
    It registers the **cuthol** MCP server (`claude mcp add --scope user cuthol -- …`
    for Claude Code; `~/.codex/config.toml` for Codex) AND installs the 10 cuthol
    skills for the selected agent ids.
  - OpenCode has **no writable config** for cuthol setup (`manual` registration
    only) — vidagent's own `config.ts` is what wires OpenCode, and must stay the
    owner there.
  - Skills install targets exist only when the agent's home folder exists
    (`~/.claude/skills`, `~/.codex/skills`, `$XDG_CONFIG_HOME/opencode/skills`
    or `~/.config/opencode/skills`) → **agent CLI must be installed before skills
    are written**.
  - `cuthol speech providers --tts ext:<name>` stores a project-default TTS
    provider (journaled); `cuthol speech synthesize --provider ext:<name> --voice <id>`
    takes `--voice`.
  - Extensions live in `~/.cuthol/extensions/<name>/` (persistent) or
    `<project>/.cuthol/extensions/<name>/`; a TTS provider is a sandboxed node
    script on the `cuthol.provider.tts/1` contract; API-backed providers need
    `"network": true` in their manifest.
- **Voiceover state**: local speech installs parakeet (transcription) only.
  The working edge-tts provider extension exists only in the maintainer's
  `~/.cuthol/extensions/tts-command/` (4 files: `cuthol-extension.json`,
  `edge-tts-provider.js`, `edge-tts-words.py`, `tts.js`). It shells out to
  `python3` + `import edge_tts` (broken on Windows where `python3` may not
  exist) and does not exist in the repo/manifest. `docs/styles.md` currently
  claims vidagent seeds it — false until R3 lands.
- **`vidagent doctor`** checks OpenCode MCP + driver env only; no skills, no
  claude/codex MCP entries, no TTS provider check.
- **Manifest schema**: `OptionalComponent.kind` enum must be extended for any
  new component kind (`packages/manifest/src/schema.ts`), plus plan/runner/
  health/uninstall/doctor switches.
- **Already done and not to redo**: `wire-launchers.md` (token update-in-place,
  modelPickers, zero-write launchers), `ocproxy-translation.md` (waiting on
  WSL/Windows validation before v1.0.4 tag), `cross-platform-sweep.md`
  (`Bun.which` etc. landed in `0dfe260`), style docs/showcase in the working tree.
- **Docs that will be wrong the moment R1–R4 land** (fix in R6):
  `docs/guide.md` (Lane B currently implies Claude/Codex get editing tools),
  `docs/ocproxy.md` ("register MCP manually in `~/.claude.json` / codex toml"
  paragraph), `docs/styles.md` ("seeded by vidagent" claim, "script + library
  ingest" synth home), `README.md` command table + video embed (`<video>` is
  stripped by GitHub), manifest labels for `claudedriver`/`codexdriver`
  ("agentcut Studio chat" only), `agents/{opencode,claude-code,codex}.md`.

## Design rules

1. **Order per agent**: ensure CLI → ensure its home folder → skills (cuthol's
   10 + vidagent playbook) → MCP server entries → model/provider wire. Never
   write skills/MCP for an agent that isn't installed; install first (the user's
   "on demand, ensure available if missing" rule).
2. **One owner per config**:
   - OpenCode config stays owned by vidagent (`config.ts`).
   - Claude/Codex: prefer the agent's own CLI for MCP (`claude mcp add --scope user`)
     where it is idempotent-safe; cuthol owns the `cuthol` entry when it runs
     `setup --agent`; vidagent adds `agentcut`/`kinocut` (+ `yabbe`) with marked,
     idempotent writes. Do not double-write the same entry from two owners.
   - Never clobber user content: reuse `backupUserFile`, `writeUserConfigSafely`,
     and the marked-block TOML merge pattern (`codexMerge`).
3. **Idempotent** everywhere: re-running `install`, `wire`, or `new` must skip
   healthy/already-present things; no duplicate MCP entries; stale entries for
   unselected components are removed only by the existing OpenCode logic and by
   explicit removal of our marked blocks.
4. **Cross-platform**: `Bun.which`, `join()`, `homedir()`/`APPDATA`, embed all
   shipped assets in the CLI bundle so the standalone binary, npm package and
   dev (`bun link`) all have extensions/skills/templates without a repo checkout.
5. **Free lane stays free**: TTS default (edge-tts) is free, keyless, but is an
   online service — say so honestly in docs/doctor; offline piper is later.
6. **No regressions to lane semantics**: lane A (OpenCode), lane B (ocproxy +
   claude/codex, optionally both), and `vidagent claude|codex` zero-write
   launchers keep working.

## Release gate — required before v1.0.4 tag

### R1. Agent inventory + ensure-agent (foundation)

- New `apps/cli/src/engine/agents.ts`: single source of supported agents and
  their wiring descriptors:
  - `opencode` — probe `opencode --version`, install `opencode` component
    (existing plan action), skills dir `$XDG_CONFIG_HOME/opencode/skills` else
    `~/.config/opencode/skills`, MCP target OpenCode `opencode.json`.
  - `claude` — probe `claude --version`, install `claudedriver`
    (`@anthropic-ai/claude-code` via detected pm), skills `~/.claude/skills`,
    MCP target Claude user scope (`claude mcp ...`; fall back to
    `~/.claude.json` safe JSON write only if CLI route is unavailable).
  - `codex` — probe `codex --version`, install `codexdriver` (`@openai/codex`),
    skills `~/.codex/skills`, MCP target `~/.codex/config.toml`.
  - cuthol agent ids mapping (`claude` → `claude-code`, `codex` → `codex`,
    `opencode` → `opencode`).
- `ensureAgent(id)` used by `install` and `wire`: if missing, run the existing
  install action (TTY confirms; `--yes` proceeds; non-TTY fails with exact next
  command), verify the binary, ensure home dir exists.
- `install`: gate OpenCode config writing on OpenCode being selected/present
  (today lane B install writes `~/.config/opencode/opencode.json` even without
  OpenCode). `--lane` presets remain: a → opencode; b-claude → claude; b-codex
  → codex; b-both → both. Explicit `--agents`/`--id` can add agents.
- Tests: `agents.test.ts` (pure command/plan builders), `plan.test.ts` updates.

### R2. Skills + MCP for OpenCode, Claude Code, Codex

Per-client matrix (all wired at the end of `install`, again in `wire <driver>`
so existing users upgrade by re-running wire):

| Client | Skills (cuthol 10 + vidagent playbook) | MCP servers |
|---|---|---|
| OpenCode | `cuthol setup --agent opencode --apply` (or `cuthol skills install --agent opencode`) + copy vidagent skill | `mcpSpecsFor()` → `wireMcpServers()` (cuthol, agentcut, kinocut, +yabbe) — existing |
| Claude Code | `cuthol setup --agent claude-code --apply` (installs cuthol MCP + skills) + copy vidagent skill | cuthol via cuthol setup; agentcut + kinocut via `claude mcp add --scope user <name> -- <cmd…>` (idempotent: check `claude mcp get`, remove/re-add only if changed) |
| Codex | `cuthol setup --agent codex --apply` + copy vidagent skill | cuthol via cuthol setup; agentcut + kinocut in `~/.codex/config.toml` under a vidagent marked block `[mcp_servers.<name>]` (pure merge function, tested) |

- Wire cuthol's dead `setupArgs` or remove it; decide in implementation and
  document in `maintainer/systems/manifest.md`. Recommended: vidagent calls
  cuthol setup itself (via a runner action) so agent id selection and failure
  handling are controlled.
- Add `doctor` rows per client: CLI version, MCP entries found (list names),
  skills count/state (cuthol + vidagent), with fix hint (`vidagent install` /
  `vidagent wire <driver>`).
- Update `mcpSpecsFor()` to a per-client spec (or add `mcpSpecFor(client, ids,
  platform)`); keep existing OpenCode tests green.
- Help text / manifest labels: `claudedriver` / `codexdriver` now mean "Claude
  Code / Codex CLI agent — direct editing + Studio chat", not Studio chat only.
- Verification: fresh-CLI checks on Linux (this machine has all three: claude,
  codex, opencode) → `claude mcp list`, `codex` config parse, `opencode`
  config; re-run twice → identical files; `doctor` shows all; WSL + Windows in R6.
- Watch-outs: `cuthol setup` only installs skills to existing agent home dirs;
  `claude mcp add` CLI needs `claude` on PATH (use `Bun.which`; on win32 spawn
  via the shim correctly); Codex TOML has user tables — only append/replace our
  marked block; cuthol setup writes its own `cuthol` entry, so vidagent must not
  also own that entry in Claude/Codex.

### R3. Voiceover out of the box (safe default + voice list)

- Vendor the edge-tts provider as a first-class repo asset (canonical source
  under `packages/extensions/tts-command/`, embedded into the CLI bundle as TS
  string assets so standalone/npm/dev all ship it).
- Manifest component `tts` (new kind `extension` in schema/plan/health/
  uninstall/doctor; label "Voiceover — edge-tts neural voices (free, no key)"),
  included in every lane preset by default so a default `vidagent install`
  delivers it. Action installs to `~/.cuthol/extensions/tts-command/` (idempotent;
  file-set comparison; only our files removed on uninstall).
- Make the provider cross-platform: replace `python3` with
  `uv run --with edge-tts python edge-tts-words.py …` (uv is already core;
  self-provisions edge-tts without global pip/PEP-668; verify the provider's
  sandbox allows child `uv`). Keep `"network": true`; keep ffmpeg 24 kHz mono
  WAV encode; keep word timing interpolation.
- Voices:
  - Safe default `andrew` → `en-US-AndrewMultilingualNeural`; curated aliases
    (`andrew`, `ava`, `aria`, `ana`, `brian`, `emma`, …) + any full edge-tts
    voice id passthrough; speed default 1.0.
  - `vidagent voice list [--lang <code>] [--json]`: prints curated aliases; when
    network is available, asks edge-tts for its full voice list and filters by
    language (graceful offline message, never a hard failure).
  - `vidagent new` sets the project's default TTS provider via
    `cuthol speech providers --tts ext:tts-command` (journaled) so agents call
    `speech.synthesize` without a `--provider` flag; `--voice` selects/carries
    the default.
- Doctor row `tts`: extension present + manifest valid; note network needed at
  synth time. Docs note honestly: edge-tts is free/keyless but online; offline
  piper voice is parked post-release.
- Acceptance: fresh install → `cuthol speech synthesize --text "test" --voice
  andrew` returns audio + word alignment; `vidagent voice list` works online and
  degrades cleanly offline; uninstall removes the extension.

### R4. Agent playbook + starter templates

- Ship the playbook as a vidagent-owned skill (`packages/skills/vidagent/SKILL.md`
  + `references/*.md`, embedded in CLI): tells the agent the whole production
  recipe we proved —
  - start: `vidagent doctor`; `vidagent new <name> [--style …]`;
  - spine: write script (150–210 wpm, one idea per sentence) → `speech.synthesize`
    (default provider ext:tts-command, default voice) → word-locked scenes
    (`C.word`) → karaoke captions from word timings → music/SFX (synth script)
    → `monitor.frame` QA at full res → `verify` 0 errors → `mix.normalize -14
    LUFS` → `mix.duck` → render master_1080p;
  - the pitfalls we actually hit: `C.word()` first-match (`{after}`/phrase),
    `position:absolute` on positioned elements, captions are spine-only so
    karaoke lives in the composition, `composition.preview` for G430/G431,
    ffmpeg G212 version warning harmless, edge-tts word timings, `--overlay-res
    native`, MCP tool arg validation workarounds documented where relevant;
  - style menu: light editorial (default), dark data-viz, faceless edit; when
    to use each and when AI generation is needed (opt-in, later).
- Starter templates under `packages/templates/`: `light-editorial/` (index.html
  with caption engine + word-lock helpers, generalized from the showcase),
  `dark-dataviz/`, plus `tools/synth_assets.py` (100 BPM synth bed + whoosh/
  tick/chime) and a short project `BRIEF.md`/README template.
- Seeding: copy `vidagent` skill into the same skills dirs as R2 for each
  selected agent; mark ownership (`.vidagent-skill.json` version/hash) so
  updates are safe and uninstall can remove only ours.
- User-facing mirror: `docs/playbook.md`; `docs/styles.md` links to it; R6 adds
  `docs/examples.md` "from scratch" prompts.

### R5. `vidagent new <name>`

- Command (new `apps/cli/src/commands/new.ts`, help entry, alias `n` optional):
  `vidagent new <name> [--style light|dark|blank] [--aspect 9:16|16:9|1:1|4:5]
  [--fps 30] [--title <text>] [--voice <id>] [--add-to <existing dir>] [--force]`.
  Default style `light`, aspect `9:16`, fps 30, voice `andrew`.
- Flow (no network, no AI):
  1. verify `cuthol` on PATH (error: run `vidagent install` first);
  2. create project dir (refuse non-empty unless `--force`);
  3. `cuthol workspace init <dir> --aspect … --fps … --title …`;
  4. scaffold `compositions/main` (`cuthol composition scaffold … --preset blank`)
     then overwrite `index.html` with the selected template + copy template
     assets; write `SCRIPT.md`/`README.md` with the exact prompt to paste and
     which agent to open;
  5. set project default TTS provider `ext:tts-command` (and voice in README);
  6. print next steps for the installed agents (`cd <dir> && opencode` /
     `vidagent claude` / `vidagent codex`), never auto-launch an agent.
- Template selection works from embedded assets (compiled binary safe).
- Tests: pure file-plan tests; optional integration test invoking `cuthol` when
  present. Update `help.ts` command table + README.

### R6. Docs accuracy + validation + tag

- Fix every doc listed in "Ground truth": `guide.md` Lane B flow (install → new
  → `vidagent claude|codex` or bare CLI; tools in roster), `ocproxy.md` (remove
  manual MCP note; update Studio-driver section to reflect direct agent use),
  `styles.md` (TTS now true; point to playbook/templates), `brain-lane.md`,
  `examples.md` (from-scratch prompts + `vidagent new`), `troubleshooting.md`
  (new command failures: claude mcp add, uv/edge-tts, codex toml), README
  (commands table + feature list + **replace `<video>` embed with poster image
  linking the mp4** — GitHub strips `<video>`), manifest labels for driver
  components, `maintainer/agents/{opencode,claude-code,codex}.md` (skills dirs,
  MCP ownership, cuthol agent ids, verified commands), `maintainer/systems/
  manifest.md` (new kind/setupArgs decision), `wire-launchers.md` cross-note
  (wire now also registers skills/MCP; launch stays zero-write).
- Validation gate before tag (same pass as ocproxy-translation + wire-launchers):
  `bun test`, typecheck/build, `vidagent install --dry-run`, fresh-profile
  install on Linux + WSL + Windows native → `vidagent new` → `vidagent doctor`
  → TTS synth → each selected agent lists skills + MCP servers → re-run
  install/wire idempotent → release pipeline on the `v1.0.4` tag.
- Then move this phase + `ocproxy-translation.md` + `wire-launchers.md` receipts
  into `maintainer/shipped/v1.0.4.md`; update `style-recipes.md`.

## After v1.0.4 (parked — do not block the release)

- **Style packaging / showcases** (`style-recipes.md`): AI-gen lane recipes,
  second showcase video (low-poly Hive-style), per-style thumbnails, optional
  vendoring of more templates.
- **Offline TTS**: piper voice (cuthol local engine) as a no-network default /
  alternative; language-aware default voice.
- **More clients**: Cursor and Gemini CLI adapters (cuthol already supports
  them; out of scope for the 3-client release promise).
- **`vidagent new` extras**: `--from-footage`, podcast/faceless presets, remote
  template index, recipe packs.
- **Generation lane**: AI image/video provider wiring (user keys/billing) —
  needs separate design + cost guardrails.
- **Skill distribution robustness**: versioned update flow beyond marker/hash,
  user-editable overrides.

## Order & dependencies

```
R1 (agent inventory/ensure) ─┬─► R2 (skills + MCP for 3 clients) ─┐
                             │                                    │
R3 (voiceover) ──────────────┼────────────────────────────────────┼─► R5 (new) ─► R6 (docs + validation + tag)
                             │                                    │
R4 (playbook + templates) ───┴────────────────────────────────────┘
```

- R3 and R4 content can run in parallel with R1/R2.
- R2 depends on R1's `ensureAgent` and agent descriptors; R4's skill seeding
  reuses R2's skill-copy helper.
- R5 depends on R3 (default TTS provider) and R4 (templates).
- R6 is one final pass; fold its WSL/Windows validation into the existing
  v1.0.4 pre-tag validation so the extra cost is controlled.

## Open details (settle while implementing)

- Claude MCP idempotency: exact `claude mcp get/remove/add` flags on current
  version; fallback to `~/.claude.json` `mcpServers` safe-merge only if the CLI
  route proves unstable.
- Codex MCP table name/shape (`[mcp_servers.<name>] command=… args=[…]`) —
  verify against installed Codex 0.180; keep user `[mcp_servers.*]` untouched
  except our marked block (distinct marker from `[model_providers.ocproxy]`).
- Whether `wire claude|codex` should auto-install a missing agent CLI
  (recommended: yes with TTY confirm, `--yes` implied; non-TTY prints the exact
  install command).
- Exact curated voice alias list; `vidagent voice list` output format.
- Template file layout (`compositions/main/index.html` + `assets/` linking to
  cuthol runtime assets created by scaffold).
- Whether `install` also sets `ext:tts-command` as a *global* default
  (`CUTHOL_TTS_PROVIDER`) or only per project via `new` (recommended: project
  only, keep global env clean).

## Validation receipt (2026-12-31, working tree before v1.0.4 tag)

- `bun test`: **61 pass / 0 fail** (adds agents, agent-setup merge/CLI args,
  voices/extensions, template builders, new integration test).
- Typecheck/build: `bun build apps/cli/src/index.ts --target bun --outfile /dev/null`
  passes.
- `vidagent install --dry-run --lane a` / `--agents claude,codex`: plans show
  node, uv, opencode, cuthol, agentcut, kinocut, tts (+ ocproxy + claude/codex drivers
  for lane B); no OpenCode config writes when OpenCode is not selected.
- Fresh profile (`HOME=/tmp/vidagent-fresh-home`, XDG_CONFIG_HOME isolated):
  `install --lane a --yes` installed the tts extension, seeded 10 cuthol skills +
  vidagent playbook into `~/.config/opencode/skills`, wired `cuthol, agentcut, kinocut`
  into `opencode.json`; re-run produced identical config hashes.
- `cuthol speech synthesize --text "Fresh profile voiceover works." --voice andrew`
  (fresh profile) returned audio + `alignment_kind: word` word timings via
  `uv run --with edge-tts`; one transient edge-tts 1006 error retried cleanly.
- `vidagent new` (light 9:16 + dark 16:9, isolated HOME): scaffold + template + tools +
  SCRIPT/README + project TTS provider `ext:tts-command`; `composition.preview`
  0 contract findings / 0 diagnostics; `verify` ok with 0 errors (only G212/G308/G407
  warnings in an empty test project; G212 harmless).
- `vidagent voice list --lang en-GB` returned curated + online voices; offline
  simulation returned curated list with `offline: true`.
- TTS uninstall: removes only the 4 managed files; extra user file kept; clean dir removed.
- Real CLIs: `vidagent wire claude --yes` and `wire codex --yes` (no token rotation)
  ran cuthol setup + agentcut/kinocut/yabbe MCP wiring + playbook seeding; `claude mcp
  list` shows browse/cuthol/agentcut/kinocut/yabbe; `codex mcp list` shows the same;
  doctor shows per-client CLI/skills/MCP rows.
- Fixed during validation: `vidagent uninstall --yes` was stripped by index routing
  (always dry-run); fixed. `codexMerge` normalized blank lines so re-running `wire codex`
  is byte-idempotent (no daemon restart / backup churn). Install skips OpenCode backup/write
  when config already matches. Fresh-profile TTS synth confirmed word alignment (first
  edge-tts attempt hit transient 1006, retry clean — synthesis is online).
- Windows native (compiled `bun-windows-x64`, isolated USERPROFILE/APPDATA):
  `vidagent new win-demo --style dark --aspect 16:9` created the project, template,
  tools, README/SCRIPT and set TTS provider; `install --dry-run --lane a` plans healthy
  tools + tts.
- Not yet done (manual gate): full agent session on Windows, `install.ps1` on a fresh
  Windows machine, and the release pipeline on the `v1.0.4` tag. No commit/tag/release yet.
