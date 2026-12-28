# Phase 005 — Signed-checksum release artifacts

**Status:** planned

## Problem
`upgrade.ps1` trusts the codeload zip download (HTTPS is the only integrity layer).

## Plan
1. release.yml: also emit `SHA256SUMS` (hash of vidagent-vX.Y.Z.zip) as a release artifact
2. upgrade.ps1: after download, fetch SHA256SUMS, verify hash before Expand-Archive
3. Optional: consider Authenticode-signing the .bat launchers if code-signing cert becomes
   available (low priority — scripts are readable source)

## Acceptance
- Tampered/truncated download fails loudly before touching the install folder
