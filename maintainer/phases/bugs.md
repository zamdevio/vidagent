# Phase — Bug tracker (uninstall / `uni`)

**Status: OPEN** — living document for bugs found in the field; fix in a follow-up
pass. Primary subject: `vidagent uninstall` (alias `uni`). Entries are ordered by
severity. Each item has a repro, root cause, and a suggested fix so the next
pass can close them without re-discovery.

## Scope

Command surface: `vidagent uninstall [options] [ids]` → `apps/cli/src/commands/uninstall.ts`,
planner `apps/cli/src/engine/uninstall.ts`, manifest `packages/manifest/components.json`
(`apps` + `data` sections), safety model `packages/core/src/presets.ts`.

Observed on: v1.0.4 working tree, Linux (WSL) and per `maintainer/HANDOFF.md` Windows.
Repro (Linux, non-TTY):

```
$ vidagent uni
── uninstall plan — apps only (data kept) ──────────────────────
  ⚠ occli          app
       npm uninstall -g @opencode/cli 2>/dev/null || true
       rm -f ~/.local/bin/opencode
  ✗ sym is not defined
```

Exit code 1; command never reaches the picker/execution.

## P0 — blocks the command entirely

### B1. `sym` is referenced but never imported in `uninstall.ts`
- **File:** `apps/cli/src/commands/uninstall.ts` (lines ~9, 101, 107)
- **Repro:** any plan where an item has kept data paths (e.g. `occli`, `ocproxy` on a
  machine where `~/.config/opencode` / `~/.config/ocproxy` exist). The plan preview
  calls `sym.skip` / `sym.warn` without importing `sym` from `../ui`, throwing
  `ReferenceError: sym is not defined`.
- **Root cause:** import list is
  `section, row, msg, footer, fmt, askConfirm, askMulti, isTTY` — `sym` missing.
  (`doctor.ts` and `about.ts` import it correctly.)
- **Fix:** add `sym` to the import from `../ui`. One-line.

## P1 — wrong removal semantics / cross-platform

### B2. `data`-section entries are treated as app removals (not kept-by-default)
- **Files:** `apps/cli/src/engine/uninstall.ts` (`buildUninstallPlan`), manifest `data` section.
- **Repro:** on a machine where the paths resolve, `vidagent uninstall` (apps only,
  the default) plans `occfg` / `acws` as `app` rows and would `rm -rf` OpenCode
  config/data and the Agentcut workspace. They should be **kept by default** and only
  offered as data choices in the TTY picker / removed under `--delete-all`.
- **Root cause:** `buildUninstallPlan` iterates `[...m.apps, ...m.data]` without
  tracking which section an entry came from. It maps `e.paths` → `app.paths` /
  `app.actions` for every entry, including `m.data` items. The `data` part is only
  ever populated from `e.dataPaths` (apps-section field), so data-section entries
  have no "kept by default" representation.
- **Fix:** split the loop by section. For `m.apps`, keep current behaviour
  (`paths` → app, `dataPaths` → data). For `m.data` (kind `paths`), populate
  `data.paths` / `data.actions` instead, so they are kept by default and only
  removed when explicitly selected. Guard against cross-section id collisions when
  filtering `selected` ids.

### B3. Windows-style backslashes in portable manifest paths
- **File:** `packages/manifest/components.json`
- **Affected entries:** `data` section `occfg` / `acws` (`~\\.config\\opencode`,
  `~\\.local\\share\\opencode`, `~\\Agentcut`); apps `speech` (`~\\AppData\\Local\\cuthol`,
  `~\\.cache\\cuthol`); `ffmpeg` paths; `ocdesk.dir`.
- **Repro:** on Linux/macOS these expand to paths containing literal backslashes
  (e.g. `/home/x/~\.config\opencode` after `expand()`), which never exist, so the
  entries are silently skipped — data folders are never offered, speech/ffmpeg
  removal is a no-op.
- **Root cause:** `expand()` in both `uninstall.ts` files only strips a leading
  separator; embedded `\` survives. Some entries use `\` (Windows) where the
  portable contract requires `/`.
- **Fix:** convert portable entries to forward slashes (`~/.config/opencode`,
  `~/.local/share/opencode`, `~/Agentcut`). Keep backslashes only for genuinely
  win32-only kinds (`ocdesk`/`nsis`, `winget-uninstall`) and gate them via
  `isPortableKind` / `_meta.platforms` so the portable engine skips them instead
  of silently no-oping. (Or normalise `\` → `/` inside `expand()` on non-win32,
  but explicit data is clearer.)

### B4. `--data <path>` is documented as repeatable but only the first is captured
- **File:** `apps/cli/src/commands/uninstall.ts` (arg parsing ~lines 78-81, 142)
- **Repro:** `vidagent uninstall --data /a --data /b` silently ignores `/b`.
  Help text says "(repeatable)".
- **Root cause:** parsing uses `args.indexOf("--data")` once; the TTY mapping also
  hard-codes `extraData[0]`.
- **Fix:** loop over all `--data` occurrences; store each; in the TTY picker emit
  one option per path (not a single `data:extra`); map each picked value back to
  its own path.

### B5. `rm -f` splitter breaks paths containing spaces
- **File:** `apps/cli/src/commands/uninstall.ts` (`sh()`, `rm -f` branch)
- **Repro:** any removal action whose path contains a space (e.g. a user data
  folder under a spaced home or `--data "C:\My Data"`).
- **Root cause:** `core.slice(5).trim().split(/\s+/)` tokenises on whitespace, so
  a single path becomes several `rmSync` targets and fails.
- **Fix:** track quoted segments (or generate one `rm -f` action per path in the
  planner instead of joining). Simplest robust fix: emit `rm -f "<path>"` one
  action per file in `buildUninstallPlan`, and parse quotes in `sh()`.

## P2 — cosmetic / edge cases

### B6. Plan preview mislabels empty-action items as apps
- **File:** `apps/cli/src/commands/uninstall.ts` (line ~97)
- **Repro:** unknown ids or items with no actions render `⚠ <id>  app` instead
  of `skip` / `nothing`.
- **Root cause:** `const hasApp = !item.app.actions[0]?.startsWith("(nothing");`
  is `true` when `actions[0]` is `undefined` (optional chaining returns
  `undefined`, `!undefined === true`).
- **Fix:** `const hasApp = (item.app.actions.length > 0) && !item.app.actions[0].startsWith("(nothing");`

### B7. TTY picker ignores extra-data selections beyond the first path
- Covered by B4; listed separately because the mapping at
  `choices = picked.map(...)` uses `extraData[0]` for every `data:extra` pick.

### B8. `ids` positional parsing captures only the first token
- **File:** `apps/cli/src/commands/uninstall.ts` (line ~81)
- **Repro:** `vidagent uninstall a b` only plans `a`.
- **Root cause:** `args.find(...)` returns the first positional; `.split(",")`
  only handles comma form.
- **Fix:** collect all positional tokens (everything not a flag / flag value) and
  split each on commas. Help already documents comma form, so either fix or
  document "comma-separated only".

## Scan findings (2027-01-01)

Repo-wide scan (`bun test` 70 pass / 0 fail, `bun build` OK, `bun run manifest:check` OK,
command smoke for doctor/about/config/voice/new/upgrade) found no additional crashes.
Friction items already tracked in `non-technical-friction.md` (add-to layout, script→voice,
dotless `ı`, visual QA) are not duplicated here.

## Notes for the fix pass

- Reproduce with `bun run apps/cli/src/index.ts uni` on Linux; use an isolated
  `HOME` (e.g. `HOME=/tmp/vidagent-home`) to exercise execution without touching
  the real install. `--yes` is required in non-TTY contexts; otherwise the command
  exits as a dry-run.
- After fixing, run `bun test`, `bun build apps/cli/src/index.ts --target bun --outfile /dev/null`,
  and `bun run manifest:check`. Add a regression test for B1 (import) and B6
  (empty actions) at minimum; ideally a unit test for `buildUninstallPlan`
  section handling (B2) and path expansion (B3).
- Do not change manifest semantics for win32-only kinds without checking
  `maintainer/systems/windows-quirks.md` and the PowerShell mirror; keep
  `platforms/win32` self-contained.
- Keep `--delete-all` / data-kept-by-default contract intact: apps removed by
  default, user data kept unless explicitly selected.