# Production pipeline (exact calls)

## 1. Workspace + composition
```bash
cuthol workspace init --aspect 9:16 --fps 30 --title "My short"
cuthol composition scaffold --comp-dir compositions/main --preset blank --force
cuthol speech providers --tts ext:tts-command
```
(`vidagent new` already does all of this and fills `compositions/main/index.html`.)

## 2. Voiceover with word timings
```bash
cuthol speech synthesize --text "Your script line." --voice andrew --place-on-lane ln_vo
```
MCP: `speech.synthesize(text, voice="andrew", place_on_lane="ln_vo")`.
The default project TTS provider resolves to `ext:tts-command` (edge-tts via
`uv run --with edge-tts`). It is free and keyless, but needs network at synth
time. Word timings are stored on the `vo_XX` asset and exposed to compositions
mounted over that window.

## 3. Mounting the composition
```bash
cuthol lane add-composition compositions/main --anchor cue_01 --duration <vo-duration> --lane ln_motion
```
MCP: `lane.add_composition("compositions/main", anchor="cue_01", duration=...)`.
Use `mode="overlay_alpha"` (default) for normal overlays; `scene_host` only when
CSS needs to read the video underneath (backdrop-filter/blend modes).

## 4. Synth music + SFX
```bash
python tools/synth_assets.py --out assets/synth --bpm 100 --seconds 30
```
Generates deterministic WAVs: `music_bed.wav` (100 BPM bed), `whoosh.wav`,
`tick.wav`, `chime.wav`. Ingest with `library.ingest` (or Kinocut), place the bed
on `ln_bgm`, accents on `ln_sfx`.

## 5. Words → scenes → karaoke
In `compositions/main/index.html`:
```js
const C = window.__cuthol;
const tl = gsap.timeline({ paused: true });
const num = C.word("ninety", { after: 0, fallback: 1.2 });
C.value(tl, { from: 0, to: 990, at: num.start - 0.5, duration: 0.8 }, v => {
  document.getElementById("count").textContent = Math.round(v);
});
C.drive(tl, t => { /* seek-safe per-frame updates */ });
tl.set({}, {}, C.duration);
window.__timelines["main"] = tl;
```
Read `C.data.words` (local times) or `C.global.words` (sequence times) for the
karaoke caption engine; both templates include one.

## 6. QA + mix + render
- `monitor.frame` at full resolution for each scene (and `monitor.sheet` for a contact sheet).
- `cuthol composition preview --cue <cue_XX>` after any HTML/JS edit (G430/G431/G432).
- `verify` → must be **0 errors**.
- `mix.normalize(target_lufs=-14, true_peak=-1)` then `mix.duck(bgm_lane="ln_bgm", duck_db=-12, attack="120ms", release="350ms")`.
- `render` preset `draft_480p` while iterating, then `master_1080p` (or
  `master_2160p`) as the deliverable. `--overlay-res native` on the draft→master handoff.
