# Decision 0003 — Upgrade feed: tags API, not Releases API

**Date:** 2026-12-28 · **Status:** accepted

## Context
Self-upgrade needed a "what's latest?" feed. The Releases API requires an actual Release
object; the project started with zero releases and the maintainer rituals should stay
minimal (bump VERSION → tag → push).

## Decision
`upgrade.ps1` queries `repos/<repo>/tags` (public, no auth, UA header) and treats any
`v?X.Y.Z` tag as a release. Artifacts come from `codeload.github.com` zip of the tag.

## Consequences
- No GitHub Release object required for upgrades to work
- Release pipeline (added v1.0.3) publishes Releases anyway (visibility + zip + notes) —
  belt and suspenders
- SHA256 verification is a planned phase (005) since codeload has no checksum feed
