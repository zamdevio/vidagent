# System: versioning + self-upgrade + release ritual

> **Historical win32 flow below.** Current releases use the Bun CLI
> (`apps/cli/src/commands/upgrade.ts`): GitHub tags API → SHA256SUMS → atomic
> binary swap. `vidagent upgrade --apply` does not yet re-sync installed skills
> or the TTS extension; the fix and field-feedback loop are planned in
> [../phases/feedback-loop-upgrade.md](../phases/feedback-loop-upgrade.md).

## Version markers
- `VERSION` file (repo root) = the version of an **installed copy**; setup/upgrade write it
- Git tags `vX.Y.Z` = released versions; GitHub tags API is the upgrade feed

## How a user copy upgrades itself (`core/upgrade.ps1`)
1. Read local `VERSION` (default 0.0.0)
2. `GET https://api.github.com/repos/zamdevio/vidagent/tags` (public, no auth, UA header required)
3. Parse semver tags, sort, take latest → compare `[version]` (try/catch → treat as newer)
4. If newer: `Invoke-VidDownload` codeload zip → `Expand-Archive` → **backup
   `config\opencode.json`** → copy contents over repo root → restore config → write VERSION
5. Never touches `.git` (cloned copies keep history), never touches user config

Entry points: launcher button 12 · `update.ps1` tail-check (exit 10 = available → confirm → apply) ·
`core\upgrade.ps1 -CheckOnly / -Yes / -Force`

## Release ritual (maintainer)
```bash
echo "1.0.4" > VERSION
git commit -am "release v1.0.4" && git tag v1.0.4 && git push && git push origin v1.0.4
```
- `release.yml` fires on the tag: parse-check → zip → GitHub Release + notes + artifact
- No manual GitHub Release creation needed (tag alone is enough for the API feed)
- Installed copies pick it up on button 11/12

## Contracts to preserve
- `upgrade.ps1 -CheckOnly` exit codes: 0 = current, 10 = update available, 1 = error
- `config\opencode.json` must NEVER be shipped or overwritten by an upgrade
- Tag format `v?X.Y.Z` (leading `v` optional in parse, required in push for the workflow trigger)
