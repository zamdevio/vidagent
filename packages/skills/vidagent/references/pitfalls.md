# Pitfalls and diagnostics

- **`C.word(query, opts)` finds the first match only.** For repeated words pass
  `{ after: <previous word start or time> }` or use a longer unique phrase.
  Numbers must be spelled as spoken (`"ninety"` not `"90"`). A miss sets
  `found:false`, uses `fallback ?? 0`, and appends a `C.warnings` entry.
- **Positioned elements require `position:absolute`** (inside the positioned
  `#root`/`.clip`). Animate `x/y/scale/opacity` with GSAP; never animate layout
  props (`left/top/width/height/fontSize`) or `visibility/display/autoAlpha` on
  `.clip`. Avoid CSS starting transforms on animated elements; use `tl.set`.
- **Captions on `ln_captions` are spine-only.** Voiceover lane audio needs a
  karaoke engine inside the composition driven by word timings.
- **`composition.preview --cue <id>`** is the fast check for page errors:
  G430 ERROR before timeline registration (render then stops with G503),
  G431 WARN while running, G432 WARN on console.error. `lane.add_composition`
  itself does not open a browser (G509) — preview/verify/render do.
- **ffmpeg `G212` version warning is harmless** — ignore it.
- **Edge-tts word timings** are sentence-boundary interpolated (±30ms); enough
  for karaoke; don't invent an extra ASR pass for synthesized VO.
- **Overlay resolution** — use `--overlay-res native` when handing a draft to
  master render so animated overlays re-render at full resolution.
- **Overlay cache** keys include composition files + used data slices +
  props/backdrop; if a render looks stale, check the reported re-render reason
  (`html_changed`, `global_used_changed`, `props_changed`, ...).
- **MCP argument validation** — if an MCP tool rejects an optional or list arg,
  pass the documented type (array vs scalar) or run the same action via the
  `cuthol` CLI flags; do not add invented fields. JSON envelopes expose the
  exact error + suggestion.
- **`verify` before `render`** — fix every ERROR; warnings like G212 are benign.
