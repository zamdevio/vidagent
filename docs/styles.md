# Style recipes — what this setup can make

Two lanes cover everything. The **free lane** needs zero generation, zero keys,
zero spend: the video is drawn in code (HTML/CSS/GSAP rendered frame-by-frame)
and assembled with your own footage, your own screenshots, a local TTS voice,
and a synthesized music bed. The **AI-gen lane** adds image/video generation
for styles that need photoreal or 3D visuals — everything else stays free.

Every recipe below was proven end-to-end on this exact setup (OpenCode / Claude Code /
Codex brain + cuthol/agentcut/kinocut + the bundled edge-tts voiceover extension).
Copy the prompt, swap the subject — or run `vidagent new <name> --style light|dark`
to start from a working template. The exact agent recipe is in
[playbook.md](playbook.md).

## The common spine (both lanes)

1. **Script** — write it for the voice, 150–210 wpm, one idea per sentence.
   Paradox hooks beat feature lists ("this part isn't defective — the factory
   broke it on purpose").
2. **Voiceover** — `cuthol speech synthesize --voice andrew` (the project default
   provider is `ext:tts-command`, installed by vidagent) → per-word timing comes free.
   edge-tts is **free and keyless but online** (network required at synthesis); offline
   piper is parked post-release. `vidagent voice list` shows curated aliases + online voices.
3. **Scenes** — every visual beat is locked to a spoken word
   (`C.word("seven four one zero")`), so nothing floats.
4. **Captions** — karaoke engine driven by the VO word timings; restyle with
   one CSS block (dark chips, paper+ink, yellow ALL-CAPS…).
5. **Music** — synthesized bed (100 BPM class) or your own file; cuthol
   detects the beat grid and cuts land on it; auto-ducked −12 dB under voice.
6. **QA before render** — `monitor.frame` at full resolution for every beat,
   `verify` must report 0 errors, then master render at −14 LUFS.

## Lane A — free, code-drawn (no generation)

### A1. Data-viz explainer (dark)
Dark stage, one hero object per beat: gauges, counters, chip rows, node
ladders, terminal typing. Everything is a function of spoken time.

```
Make a 60s 9:16 explainer about <product> in the style of my docs:
dark background, one accent color, a counter that lands exactly on the spoken
number, provider chips that pop word-by-word, a terminal that types the real
command when the voice says it. Voice: Andrew. Karaoke captions. Synth music
bed, cuts on beat. Show me monitor frames of each scene before rendering.
```

### A2. Light editorial (paper)
Warm paper, ink type, one accent, hairline rules, numbered sections. Real
screenshots framed in browser chrome, slow Ken Burns pans under the voice.
This is the flagship look — see the repo showcase video.

```
Light editorial style: paper background, ink-black type, one orange accent.
Numbered kicker per section. My real screenshots framed in a browser chrome
with a slow pan. Karaoke captions ink-to-accent. Same audio pipeline as before.
```

### A3. Faceless documentary (editing lane)
No generation at all — your footage + the spine. Transcribe, clean pauses,
restructure, captions, music, done.

## Lane B — AI-generated visuals (user's own keys)

The assembly/QA/audio half is identical to lane A. Only the picture source
changes: `generate_image` per hero shot (chain references to keep the subject
consistent), `generate_video` for the 2–4 motion beats that earn their cost.

| Style | Reference feel | Gen budget | Difficulty |
|---|---|---|---|
| Photoreal 3D part story | "why factories break this part" | 10–16 images + 2–3 clips | medium |
| Low-poly archviz walkthrough | "how the hive was designed" | 8–12 images | easiest |
| Photoreal hardware + real UI | "Linux vs Windows" | hardware stills; screens are YOUR real captures | hardest |
| Cartoon 3D metaphor | "xAI supercomputer as a galley" | 8–12 images | medium |

Gen-lane prompt shape:

```
Style B video about <topic>. Generate a consistent hero: <describe object>,
studio light, <bg>. First image is the master reference — every other shot
must match it. Motion beats: <the 2–3 moments that need video generation>.
Assemble with the standard spine: edge-tts voice, word-locked scenes,
karaoke captions, beat-aligned synth bed, -14 LUFS master.
```

## What lives where

| Piece | Home | Notes |
|---|---|---|
| edge-tts bridge extension | `~/.cuthol/extensions/tts-command/` (installed/managed by vidagent) | free/keyless/online; per-word timings via uv + edge-tts |
| Karaoke caption engine | inside both starter templates (`vidagent new`) | word-timed spans, one CSS block to restyle |
| Synth music/SFX | `tools/synth_assets.py` in every new project | deterministic 100 BPM bed + whoosh/tick/chime, stdlib only |
| Word-locked scenes | `compositions/main/index.html` (`vidagent new`) | `C.word()` / `C.value()` / `C.drive()` |
| Starter templates | `packages/templates/light-editorial/` + `dark-dataviz/` | selected by `vidagent new --style light|dark|blank` |

## Honest limits

- Gen lane costs the user's own provider credits — lane A never will
- Photoreal consistency across many shots needs reference chaining and
  re-rolls; flat/cartoon styles hit faster
- The spine makes a short, not a documentary — 30–150s is the sweet spot
