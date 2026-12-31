# Example videos & prompts (test on demand)

Paste these into OpenCode (launcher buttons 3/4/5). Replace file paths with your own.
The heavy ones assume the test video: `C:\Users\abdizamed\Videos\pencil.mp4`.
Each example lists which MCP server does the work and how to verify.

## From scratch (a whole video, no footage needed)

Start a project first:

```bash
vidagent new my-short --style light --aspect 9:16 --voice andrew
cd my-short
# open opencode, or: vidagent claude / vidagent codex
```

Then paste the prompt from `my-short/README.md` (it already contains the full QA/mix/render
recipe) or use one of these:

### F1 — Light editorial product story (default template)
```
Read SCRIPT.md and the vidagent playbook. Write a 45s script for <product> at 150-210 wpm,
hook in the first 3 seconds. Synthesize the voiceover with voice andrew (default provider
ext:tts-command). Rebuild compositions/main/index.html in light editorial style: warm paper,
ink type, one orange accent, numbered kickers, framed UI panels, karaoke captions driven by
the VO word timings, every beat locked with C.word(). Run tools/synth_assets.py for the 100 BPM
bed + SFX and mix it under the voice. Show monitor frames, verify 0 errors, normalize to
-14 LUFS, duck music -12 dB, render master_1080p with --overlay-res native.
```

### F2 — Dark data-viz explainer
```
Read SCRIPT.md and the vidagent playbook. Make a 60s 9:16 dark data-viz explainer about
<product>: one hero counter locked to the spoken number, provider chips popping word-by-word,
a terminal that types the real command when the voice says it. Voice andrew, karaoke captions,
synth music bed with cuts on beat. QA frames + verify 0 errors before the -14 LUFS master.
```

### F3 — Faceless documentary (your footage)
```
Transcribe <file> locally, remove pauses/fillers, tighten the story, add karaoke-style
captions, one subtle zing on the hook, normalize to -14 LUFS and export master_1080p.
```
- All free-lane prompts: voice is edge-tts (free, keyless, **online**); AI image/video
  generation is opt-in with your own keys and not needed for these styles.

## Level 1 - Easy (one tool call each)

### 1.1 Trim + title
```
Trim the first 10 seconds of C:\Users\abdizamed\Videos\pencil.mp4, add a centered
title 'Pencil Test' at 48px, save as pencil-intro.mp4 next to the original.
```
- Does: cuthol (trim + add text). Verify: play `pencil-intro.mp4`.

### 1.2 Burn captions
```
Transcribe C:\Users\abdizamed\Videos\pencil.mp4 locally (no cloud), then burn
plain captions into the video. Keep the audio.
```
- Does: cuthol/Kinocut transcribe (local speech/Whisper) + captions render.
- Needs: "Local speech" selected in setup. Verify: captions visible.

### 1.3 Thumbnail + GIF
```
Make a thumbnail from the frame at 3 seconds and a 5-second GIF preview
of C:\Users\abdizamed\Videos\pencil.mp4.
```
- Does: Kinocut extract frame + convert. Verify: 2 new files.

## Level 2 - Medium (multi-step, still simple)

### 2.1 Vertical Short with pop captions
```
Take the best 30 seconds of C:\Users\abdizamed\Videos\pencil.mp4, reframe to 9:16
for Shorts with blurred padding, add pop-style captions, and normalize loudness
to -14 LUFS. Save as pencil-short.mp4.
```
- Does: Kinocut `video_shorts` / reframe + captions + loudnorm. Verify: 9:16 output.

### 2.2 Clean up dead air
```
Remove silences longer than 1 second from C:\Users\abdizamed\Videos\pencil.mp4
and tighten the pacing. Don't change the story.
```
- Does: Kinocut AI silence removal / cuthol cut. Verify: shorter runtime.

### 2.3 Music that ducks under voice
```
Mix C:\Users\abdizamed\Music\bg.mp3 under the voice of pencil.mp4 with sidechain
ducking and fades. Music quieter than voice.
```
- Does: cuthol/Kinocut audio mix + ducking. Verify: music dips when speaking.

## Level 3 - Heavy (full pipelines)

### 3.1 The full "Claude-edited" pipeline (pencil.mp4)
```
Full edit of C:\Users\abdizamed\Videos\pencil.mp4:
1. Probe it and list scene changes with timestamps
2. Cut the weakest 20 percent - keep the story tight
3. Add an animated title card (motion graphics, 2 seconds)
4. Burn karaoke-style captions
5. Grade it slightly warmer, normalize audio to -14 LUFS
6. Export 1080p AND a 9:16 vertical version with blurred padding
Show me a plan before rendering.
```
- Does: Kinocut scene detection + trim + Hyperframes title + captions + grade +
  loudnorm + reframe; cuthol assist. Verify: two outputs + plan shown first.

### 3.2 Motion graphics intro (code-drawn)
```
Create a 3-second animated intro for my videos: big bold text 'MY CHANNEL'
with a slide-in and count-up progress bar, rendered as a transparent overlay,
then prepend it to pencil.mp4. Style: dark background, teal accent.
```
- Does: Kinocut Hyperframes/Revideo (HTML/CSS rendered frame-by-frame). Verify:
  intro animation at video start.

### 3.3 Two-cam / salvage job (if footage is messy)
```
Inspect C:\Users\abdizamed\Videos\pencil.mp4 - if it's damaged or has glitches,
diagnose and repair it without changing the story, then give me a health report.
```
- Does: Kinocut video rescue / doctor. Verify: report + playable file.

## Level 4 - With YABBE installed (optional, needs Docker Desktop)

### 3.4 Keyframes + transitions + tracking
```
Open my project in YABBE (http://localhost:8000) and build a 30s edit from
C:\Users\abdizamed\Videos\pencil.mp4: crossfade transitions between scenes,
a slow zoom (keyframe) on the hero shot, and track the moving object so the
title follows it.
```
- Does: YABBE MCP - keyframes with easing, 70+ transitions, motion tracking,
  roto brush. Verify: open http://localhost:8000 and watch the timeline.

## Sanity checks when something looks off
- Launcher button **6** (Health check) - names any missing piece.
- Refresh the agentcut Studio page (button 2) to see edits land on the timeline.
- Ask the agent to `Show me a plan before rendering` on big jobs - cheaper to fix.

## What this stack will NOT do (honest limits)
- No cloud text-to-video generation (Sora/Veo style) - that's paid APIs.
- Roto/tracking quality is decent, not After Effects tier.
- Complex motion graphics render frame-by-frame: minutes of CPU for 60s of animation.
- Result quality tracks your ocproxy model - the guardrailed tools help a lot.
