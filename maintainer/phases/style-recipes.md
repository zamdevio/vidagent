# Phase — Style recipes + repo showcase video

**Status: PLANNED — post-v1.0.4 packaging phase.** The pre-release turnkey work
(voiceover provider, agent playbook, starter templates, `vidagent new`) shipped in
[v1.0.4](../shipped/v1.0.4.md). This phase keeps the post-release style packaging:
more showcase styles, AI-gen lane recipes, thumbnails, and docs polish beyond v1.0.4.

Drafted in the working tree (uncommitted as of 2026-12-31):
- `docs/styles.md` (style recipe book — references the voiceover provider and
  playbook shipped in [v1.0.4](../shipped/v1.0.4.md))
- `assets/vidagent-showcase.mp4` + poster (rendered free-lane promo; README
  embed to be switched to a poster link — GitHub strips `<video>`)
- README showcase section + docs table row

## Why

vidagent's pitch is "free local video editing with AI agents." The maintainer
ran the full stack end-to-end (OpenCode as the brain, cuthol/agentcut/kinocut
as the hands, ocproxy free lane as the model lane) and produced four finished
shorts without paying anything. That proof should live in the repo, not in a
chat log: new users need to see what the setup makes, and the recipe for each
style.

## Proven in practice (Dec 30–31, 2026)

Six reference shorts were transcribed locally (parakeet), frame-sampled, and
decoded into formulas. Three ocproxy promos were then produced with the stack:

| Output | Style | Generation used |
|---|---|---|
| `ocproxy_short.mp4` (62s) | dark data-viz explainer | none — HTML/GSAP only |
| `ocproxy_gateway.mp4` (67s) | dark cinematic v2, synth music bed | none |
| `ocproxy_gateway_light.mp4` (67s) | light editorial, real dashboard screenshots | none |
| `ocproxy_end_to_end.mp4` (144s) | 10-scene flagship tour, live-traffic proof shots | none |

Reusable machinery built along the way (all project-local, portable):

- **edge-tts TTS provider extension** (`tts-command` shape) with per-word
  timing — persistent, works in every project; free neural voices
- **Karaoke caption engine** driven by VO word timings, restylable
  (dark chip, light-paper, yellow ALL-CAPS variants)
- **Synth music/SFX generator** (numpy): 100 BPM bed + whoosh/tick/chime,
  beat grid detected by cuthol for beat-locked cuts
- **Word-locked scene system**: every visual beat keyed to `C.word()` on the
  voiceover; counters via `C.value()`, typing/pans via `C.drive()`
- **QA loop**: `monitor.frame` at full res + `verify` (0 errors) before render

Reference styles decoded from real shorts (rating = fit for this stack):

1. **HTML/data-viz explainer** (Strata-style) — 100% free lane
2. **Photoreal 3D part story** ("factories break this part") — needs AI image
   gen + 2–3 gen video clips; assembly/QA free
3. **Low-poly archviz walkthrough** ("How The Hive") — friendliest AI-gen
   target; highest hit rate
4. **Photoreal hardware + real UI screens** ("Linux vs Windows") — compositing
   play: real screen captures on real devices, gen for the hardware shots
5. **Cartoon 3D metaphor** (xAI galley) — gen-friendly, restyled captions
6. **Faceless documentary** — pure editing lane, no gen needed

## Work items

1. `docs/styles.md` — the style recipe book (two lanes: free HTML lane, AI-gen
   lane; per-style formula, needs, and which MCP server leads)
2. `docs/examples.md` — add a "from scratch" section: prompt recipes that
   produce a full short (script → VO → scenes → captions → mix → render),
   not just edits of existing footage
3. **Showcase video** — a clean ~60s vidagent promo, 100% free lane (no
   generation), rendered by the stack itself; shipped to `assets/` and
   embedded in the README
4. ~~Vendor the portable pieces (TTS extension, synth script, caption engine)~~
   **Shipped in `v1.0.4`** — vendored pre-release so the recipes
   and `vidagent new` work out of the box
5. README "what it makes" section with thumbnails per style
6. Package the cinematic-photo + kinetic-headline short look as a `vidagent new
   --style cinematic-short` template, with bundled fonts and an automated
   OCR/layout QA gate — full decoded formula and evidence in
   [non-technical-friction.md](non-technical-friction.md) (P0 #1, P1 #4)

## Non-goals

- No cloud text-to-video — stays an honest limit
- No paid services in any documented path; AI-gen lane is opt-in with the
  user's own provider keys
