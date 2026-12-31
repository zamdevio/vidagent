---
name: vidagent
description: Turnkey production playbook for making videos with Cuthol in a vidagent project — script, edge-tts voiceover with word timings, word-locked HyperFrames scenes, karaoke captions, synth music/SFX, QA, -14 LUFS mix and master render.
---

# vidagent video production playbook

You are driving a **Cuthol** project bootstrapped by `vidagent new`. The editing
tools are exposed through the Cuthol MCP server (and the `cuthol` CLI); the
cuthol-* skills cover individual tool families. Read this playbook first.

## Start here (every session)

1. `vidagent doctor` — confirm cuthol/MCP/voiceover/agent wiring are healthy.
2. If there is no project yet, run `vidagent new <name> --style light|dark --voice andrew`.
   Default style is `light`, aspect `9:16`, fps `30`; templates live in
   `compositions/main/index.html`, prompt in `SCRIPT.md`/`README.md`.
3. Open the project folder and read `SCRIPT.md` / `README.md`.

## The production spine (do in order)

1. **Script** — 150–210 wpm, one idea per sentence, short lines for vertical
   video, hook in the first 3 seconds. Spell numbers the way the voice should
   say them (`"seven four one zero"`, `"ninety"`).
2. **Voiceover** — `speech.synthesize` (MCP) or
   `cuthol speech synthesize --text "..." --voice andrew --place-on-lane ln_vo`.
   The project default provider is already `ext:tts-command` (edge-tts, free,
   keyless, **online**); you get exact per-word timings with no ASR pass.
3. **Word-locked scenes** — every visual beat locks to a spoken word with
   `C.word("phrase", { after: previousWordOrTime, fallback: 0.3 })` inside the
   composition `index.html`, or `C.global.word(...)` for sequence-wide timing.
   Use `C.value()` for counters/numbers and `C.drive()` for seek-safe per-frame
   motion (never `onUpdate`).
4. **Karaoke captions** — captions on `ln_captions` are **spine-only**; for a
   voiceover lane put the karaoke caption engine inside the composition
   (`word-timed` word spans driven by `C.data.words` / `C.global.words`).
   Templates already include a karaoke engine to restyle.
5. **Music & SFX** — run `tools/synth_assets.py` (deterministic 100 BPM bed +
   whoosh/tick/chime), ingest the WAVs, put the bed on `ln_bgm`, SFX on `ln_sfx`.
6. **QA before render** — `monitor.frame` at full resolution on every beat;
   `verify` must report **0 errors**; for script errors check
   `composition.preview` (G430/G431/G432 diagnostics).
7. **Mix** — `mix.normalize(target_lufs=-14, true_peak=-1)` → `mix.duck`
   (`duck_db=-12`, attack 120ms, release 350ms) with music under `ln_vo`.
8. **Render** — `render` master_1080p (or draft_480p for review). Use
   `--overlay-res native` when doing a draft/master handoff so overlays are
   re-rendered at target resolution.

## Hard-won pitfalls

- **`C.word()` matches the first occurrence only.** If a word repeats, pass
  `{ after: <previous time or word> }` or search a longer unique phrase.
  Not found → returns `found:false`, `start = fallback` and logs in
  `C.warnings`; spell numbers as spoken words (`"ninety"`, not `"90"`).
- **Positioned elements need `position: absolute`** (or relative parent) —
  otherwise they join normal flow and jump. `#root`/`.clip` are positioned;
  give captions/panels `position:absolute` and animate only transforms/opacity
  (never layout props, never `visibility`/`display` on `.clip`).
- **Captions are spine-only** — `speech.captions` creates cues from spine clips;
  for voiceover-lane audio, drive karaoke words inside the composition.
- **Check script errors with `composition.preview`** — G430 = error before the
  timeline registers (render stops with G503), G431 = warning while running,
  G432 = console.error (e.g. failed shader). Fix and re-run preview.
- **ffmpeg `G212` version warning is harmless** — do not chase it.
- **edge-tts word timings** come from sentence-boundary interpolation (±30ms),
  fine for karaoke; no extra transcribe needed for synthesized VO.
- **`--overlay-res native`** keeps animated overlays crisp when handing a
  draft timeline to master render.
- **MCP tool arg validation**: if an MCP call rejects an optional/list argument,
  coerce it to the documented scalar/array shape (or run the same operation via
  the `cuthol` CLI with flags and read the JSON envelope) rather than guessing
  extra fields. `verify` is the source of truth before render.

## Style menu

- **light-editorial** (default) — warm paper, ink type, one orange accent,
  numbered kickers, screenshot frames, slow Ken Burns. Best for product stories,
  docs/dashboards, flagship promos.
- **dark-dataviz** — dark stage, one accent, hero counters/gauges/chips/terminal.
  Best for metrics, explainers, dev tools.
- **blank** — empty scaffold when you want a custom look.
- **faceless documentary** (editing lane) — your footage + transcribe/cleanup/
  captions/music; no generation.
- AI-generated visuals are opt-in with the user's own keys and are **not**
  required for any of the above. Say so honestly when asked.

## References

- `references/pipeline.md` — exact Cuthol calls, lanes, render presets.
- `references/pitfalls.md` — diagnostics and fixes (G430/G431/G212, exact-match
  args, overlay cache, captions, karaoke, layout).
- `references/styles.md` — when to pick each style and prompt shapes.
