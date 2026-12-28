# System: CI + release workflows (`.github/workflows/`)

## ci.yml — parse guard
- Triggers: every push + PR
- windows-latest, pwsh: `Parser::ParseFile` on **all** `.ps1` files, exit 1 on any error
- Purpose: our entire toolchain is PowerShell; one syntax slip would brick user machines.
  This file is the reason that can't ship.

## release.yml — auto publisher
- Trigger: `v*` tags
- Steps: parse-check (again, on the tag) → `Compress-Archive` the checkout →
  `softprops/action-gh-release@v2` with `generate_release_notes: true` + the zip artifact
- Permissions: `contents: write` (github.token)
- Result: a GitHub Release per tag with `vidagent-vX.Y.Z.zip` — non-git users install from
  the Releases page; `upgrade.ps1` keeps using the tags API + codeload

## Notes
- `VERSION` file must match the tag (release.yml stamps the zip name from VERSION)
- Workflow failures are visible in Actions tab; the tag remains — delete + re-tag to re-release
- If we ever add tests, plug them into ci.yml **before** the parse step conclusion
