# Phase — Non-technical user friction backlog

**Status: PLANNED — post-v1.0.4; handoff prompt + current repo state in [../HANDOFF.md](../HANDOFF.md).** Fuel for the [field feedback loop](feedback-loop-upgrade.md):
each item came from a live end-to-end run on v1.0.4, not from speculation.

## Evidence (2027-01-01, Windows native + WSL)

`vidagent doctor` 16 ok · 7 skip; 7 downloaded shorts inventoried (46s–224s, 9:16
and 16:9); one full remake produced in the Elon/Grok short's visual template with a
new topic (Blood): `vidagent new` → `andrew` edge-tts → 17 word-locked HyperFrames
scenes → 100 BPM bed + SFX → −14.1 LUFS → 1080p master, `verify` 0 errors /
0 warnings, 0 blank frames. The pipeline works. These are the things that would
stop a non-technical friend from getting there alone.

## P0 — blocks completion

### 1. Visual QA is blind for text-only agents
`monitor.frame` / `monitor.sheet` return PNGs. Neither this session's model nor the
free VL subagent could ingest them (`this model does not support image input`).
Recovering the reference UI required installing `pillow`, `numpy`,
`rapidocr-onnxruntime` via `uv` and writing three ad-hoc Python scripts; a clipped
final headline (`WATCH WHAT AGENTS BUIL`) was only caught by OCR-ing the draft.

**Plan:** add a `vidagent qa` helper (stdlib + optional `uv` OCR, no vision model
required) that samples every scene midpoint and prints: recognized text, its
normalized y-band, dominant/tint palette, and warnings for overflow / clipped text /
off-band headlines. Emit a contact sheet for the human to eyeball. Relax the
playbook's "monitor.frame at full res on every beat" gate for non-vision agents:
`verify` + `vidagent qa` becomes the automated gate, contact sheet the human gate.

### 2. G-codes and upstream errors give no next step
Hit live: Cuthol MCP `guide`/`render` rejected `action: null`
(`- action: Expected "explain"` / `- action: Missing key`), `CUTHOL-G234` on
edge-tts close code 1006 (transient, retry worked), `CUTHOL-G407` for unfaced
fonts, `CUTHOL-G509` (unchecked composition), `CUTHOL-G212` (harmless ffmpeg).
`cuthol workspace undo` is not a command — it is `workspace journal undo`.

**Plan:** append a plain-English "what to do next" column to
`docs/troubleshooting.md` and `packages/skills/vidagent/references/pitfalls.md`;
document the CLI fallback for MCP arg-validation bugs and record the Cuthol MCP
`action` quirk in `maintainer/systems/windows-quirks.md` / `agents/opencode.md`.

### 3. Script → voice → word-lock footguns
- Passing all of `SCRIPT.md` to `cuthol speech synthesize` read the markdown header
  (`# blood-short — script — Style: ...`) and produced 84.17s of narration instead
  of 41s; fixing it needed two journal undos and `--speed 1.12`.
- edge-tts word alignment came back with Turkish dotless `ı` (`aı`, `ıts`,
  `dont`, `prealpha`), so `C.word("It's called Blood")` failed silently and fell
  back. Safe phrases had to be chosen by hand.

**Plan:** provide `vidagent synth <script.md>` (or make `vidagent new` write a
script-only `.txt` alongside `SCRIPT.md`) that extracts `## Script` only; normalize
dotless `ı` → `i` in `packages/extensions/tts-command/edge-tts-words.py` before
emitting word alignment; document both in `references/pitfalls.md`.

## P1 — hurts quality / confuses

### 4. No ready-made template for the reference short-video look
`vidagent new --style dark` produces a dark-grid / hero-counter / terminal
dashboard. The `@download_it_bot` shorts (6 of 7 with matching encode tags) are
full-bleed cinematic photo +
white bold uppercase kinetic headline at **y = 0.67–0.71** + upper-middle stat /
arc-gauge panel at **y = 0.26–0.50** + cool/warm color cuts. Matching that meant
writing ~300 lines of custom HTML/CSS/GSAP and sourcing fonts from
`C:\Windows\Fonts`.

**Plan:** add 1–2 packaged styles under `packages/templates/` built from the
decoded formulas in [style-recipes.md](style-recipes.md), exposed via
`vidagent new --style cinematic-short`. Ship the `@font-face` fonts with the
template so `verify` is 0 warnings on every OS.

### 5. `vidagent new --add-to <dir>` layout surprise
`vidagent new blood-short --add-to <root>` failed on a non-empty root
(`directory is not empty`), then wrote `SCRIPT.md`, `README.md`,
`cuthol.sequence.json`, `compositions/` **directly into `<root>`** instead of
`<root>/blood-short/`. Project name ≠ folder name.

**Plan:** always create `<add-to>/<name>` (or document the exact contract in
`vidagent new --help` and `docs/guide.md`), and make the error message say what
directory it tried to write.

## P2 — setup clarity

### 6. Optional deps and half-wired servers aren't explained up front
Local ASR (Parakeet 640 MB, 25 European languages only; Whisper for Turkish) is
not installed, so exact word timings for arbitrary downloaded videos require a
manual `cuthol setup --local-speech ... --apply`. Kinocut optional extras
(whisper/pillow/numpy/torch/hyperframes) are absent. Agentcut returns
`No Agentcut page is connected` without its browser studio. `doctor` reports
`16 ok · 7 skip`, which a newcomer may read as failure.

**Plan:** add a short "what you can do right now" summary to `doctor` and
`docs/guide.md`: free/keyless path (TTS + HyperFrames + Cuthol/Kinocut headless),
what needs one extra install, and what requires the browser studio.

## Acceptance

- [ ] A tester can go from a topic sentence to a rendered 1080p short with no
      hand-written HTML, no `@font-face` hunting, and no raw diagnostic codes.
- [ ] `vidagent qa` flags a clipped/overflowing headline before master render.
- [ ] Passing the generated `SCRIPT.md` straight to synthesis yields only the
      spoken script, and `C.word()` resolves phrases containing `It's` / `Its`.
- [ ] Both v1.0.4 templates and the new short-video style pass `verify` with
      0 errors, 0 warnings on Windows and Linux/WSL.
