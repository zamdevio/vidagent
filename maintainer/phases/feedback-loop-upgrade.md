# Phase — Field feedback loop & complete upgrades

**Status: PLANNED — post-v1.0.4; handoff prompt + current repo state in [../HANDOFF.md](../HANDOFF.md). Next release must be a new tag (`v1.0.5`); never reuse published `v1.0.4`.**

## Why

The intended workflow with a non-technical tester is:

> friend uses the setup → reports friction → maintainer fixes → friend runs `vidagent upgrade` → fixed

Tested live on v1.0.4 (Windows native + WSL, 2027-01-01): the first three steps work,
but **`vidagent upgrade --apply` does not deliver most fixes**. It only downloads the
platform archive, verifies SHA256SUMS, and swaps `vidagent.exe`
(`apps/cli/src/commands/upgrade.ts:62-254`). Everything written to the user's home at
install time stays on the old version.

## What `upgrade` does vs. does not update

| Asset | Source in repo | Installed location | `upgrade --apply` updates it? |
|---|---|---|---|
| CLI binary + `vidagent new` templates + `tools/synth_assets.py` | `apps/cli/src/assets.ts` (Bun text imports) | running exe | **Yes** — embedded in the new binary (affects *new* projects only) |
| vidagent playbook skill | `packages/skills/vidagent/` | `~/.config/opencode/skills/vidagent/` (also `.claude/skills`, `.codex/skills`) | **No** |
| 10 cuthol skills | `cuthol setup --agent ... --apply` | `<agent skills dir>/cuthol-*/` | **No** (owned upstream) |
| edge-tts TTS provider (4 files) | `packages/extensions/tts-command/` | `~/.cuthol/extensions/tts-command/` | **No** |
| MCP entries / agent configs | `engine/agent-setup.ts` | `opencode.json`, `~/.claude.json`, `~/.codex/config.toml` | **No** |
| Existing `vidagent new` projects | templates copied at creation | user project dir | **No** |

Workaround today: `vidagent upgrade --apply --yes && vidagent install --force --yes`.
`--force` re-runs `seedVidagentSkill`, the `tts` extension file-set compare, and MCP
wiring (`apps/cli/src/commands/install.ts:186-239`), but it is undocumented as part of
the upgrade ritual and re-checks tool installs too.

Good foundation already present:
- `seedVidagentSkill` writes `.vidagent-skill.json` with `{ version, hash, files }`
  (`engine/agent-setup.ts:214-259`) — version drift is detectable.
- `skillsState` only counts dirs with `.cuthol-skill.json` and checks marker presence
  (`engine/agent-setup.ts:261-274`) — it does not compare versions yet.
- `tts` extension installs by file-set comparison (`systems/manifest.md`), but **has no
  vidagent version marker yet** — add one (e.g. `.vidagent-extension.json` with version/hash,
  written by `installEmbeddedExtension` and removed by uninstall) or derive drift from the
  embedded file-set hash; doctor must compare it against `VERSION`.

## Plan

1. **Make `upgrade` complete by default.** After the binary swap, re-sync the
   embedded owned assets using the existing idempotent paths (no new installers):
   - `seedVidagentSkill` for every agent detected by `probeAgent`
   - `tts` extension file-set sync (`~/.cuthol/extensions/tts-command/`)
   - `wireAgent` / `wireMcpServers` for already-selected agents (configs may change
     between releases; preserve backups and never clobber user-owned entries)
   - Print a short summary of what changed; skip cleanly when hashes match.
2. **Version-drift detection in `doctor`.** Compare `.vidagent-skill.json.version`
   and the TTS extension's version against `VERSION`; emit an actionable row like
   `skills stale (1.0.3 -> 1.0.4) — run 'vidagent install --force'` instead of
   only counting skill dirs. Upstream cuthol skills stay count-checked.
3. **`vidagent report` command.** One command that produces a paste-ready bundle
   for the friend: `vidagent version`, `doctor` output, last CLI error / diagnostic
   codes, installed skill + extension marker versions, OS/shell, and the current
   project's `cuthol.sequence.json` digest (if inside a project). Redact tokens and
   user paths by default. Goal: reports are actionable without hand-holding.
4. **Plain-English upgrade ritual.** Update `docs/guide.md`, `docs/troubleshooting.md`,
   and `maintainer/systems/upgrade-flow.md` (currently still describes the retired
   win32 `core/upgrade.ps1` + `VERSION` file) to the real Bun flow:
   `vidagent upgrade --apply --yes` → `vidagent doctor`.
   Keep `--check-only` exit codes 0 / 10 / 1 (`systems/upgrade-flow.md` contract).
5. **Release ritual check.** `maintainer/shipped/v1.0.4.md` lists
   "`vidagent upgrade --apply` verified against the next tagged release" as residual;
   use the next tag to verify both binary swap and owned-asset re-sync on Windows
   and Linux/WSL.

## Acceptance

- [ ] On v1.0.4 → next release, a single `vidagent upgrade --apply --yes` updates
      binary, playbook skill marker, and TTS extension files; `vidagent doctor`
      shows 0 stale-version rows.
- [ ] Re-running `vidagent upgrade --apply --yes` on the same version is
      byte-idempotent for configs and prints no spurious changes.
- [ ] `vidagent report` output contains no secrets or raw absolute user paths and
      lets the maintainer reproduce the failure without asking follow-ups.
- [ ] `maintainer/systems/upgrade-flow.md` no longer documents `upgrade.ps1`,
      `VERSION` file, or button numbers.
