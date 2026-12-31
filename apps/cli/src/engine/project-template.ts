// apps/cli/src/engine/project-template.ts - pure builders for `vidagent new`.
import { TEMPLATE_FILES, SYNTH_ASSETS_PY } from "../assets";

export type ProjectStyle = "light" | "dark" | "blank";
export type ProjectAspect = "9:16" | "16:9" | "1:1" | "4:5";

export const PROJECT_ASPECTS: ProjectAspect[] = ["9:16", "16:9", "1:1", "4:5"];
export const PROJECT_STYLES: ProjectStyle[] = ["light", "dark", "blank"];

export function aspectSize(aspect: ProjectAspect): { width: number; height: number } {
  switch (aspect) {
    case "16:9": return { width: 1920, height: 1080 };
    case "1:1": return { width: 1080, height: 1080 };
    case "4:5": return { width: 1080, height: 1350 };
    default: return { width: 1080, height: 1920 };
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface ProjectTemplateContext {
  title: string;
  style: ProjectStyle;
  aspect: ProjectAspect;
  width: number;
  height: number;
  fps: number;
  duration: number;
  voice: string;
}

export function renderTemplateHtml(ctx: ProjectTemplateContext): string | null {
  if (ctx.style === "blank") return null;
  const tpl = TEMPLATE_FILES[ctx.style]["index.html"];
  const vars: Record<string, string> = {
    TITLE: escapeHtml(ctx.title),
    WIDTH: String(ctx.width),
    HEIGHT: String(ctx.height),
    FPS: String(ctx.fps),
    DURATION: String(ctx.duration),
    ASPECT: escapeHtml(ctx.aspect),
    VOICE: escapeHtml(ctx.voice),
  };
  return tpl.replace(/\{\{([A-Z_]+)\}\}/g, (m, key) => (key in vars ? vars[key]! : m));
}

export function synthAssetsScript(): string {
  return SYNTH_ASSETS_PY;
}

export function styleLabel(style: ProjectStyle): string {
  return style === "light" ? "light editorial (paper + ink + orange accent)"
    : style === "dark" ? "dark data-viz (dark stage + accent metric)"
    : "blank scaffold (custom visual system)";
}

export function scriptMarkdown(ctx: ProjectTemplateContext): string {
  return `# ${ctx.title} — script

- **Style:** ${styleLabel(ctx.style)}
- **Format:** ${ctx.aspect} · ${ctx.width}x${ctx.height} · ${ctx.fps} fps
- **Voice:** ${ctx.voice} (edge-tts, free/keyless, online)
- **TTS provider:** \`ext:tts-command\` (already set as this project's default)

## Writing rules
- 150–210 words per minute; one idea per sentence; short lines for captions.
- Hook in the first 3 seconds; end on one clear ask.
- Spell numbers as spoken words (\`seven four one zero\`, \`ninety\`).
- Each scene should lock to a spoken word/phrase.

## Script

PASTE OR WRITE YOUR SCRIPT HERE.

Example:
> This part isn't defective — the factory broke it on purpose.
> Here is the three-step proof, and what to do about it today.
`;
}

export function readmeMarkdown(ctx: ProjectTemplateContext, projectDir: string, agents: string[]): string {
  const agentLines = agents.length
    ? agents.map((a) => a === "opencode" ? `cd "${projectDir}" && opencode`
      : a === "claude" ? `cd "${projectDir}" && vidagent claude`
      : `cd "${projectDir}" && vidagent codex`).join("\n")
    : `cd "${projectDir}"\n# first install an agent: vidagent install --yes`;
  const prompt = `Read SCRIPT.md and the vidagent playbook (your vidagent skill). Produce a ${ctx.aspect} ${ctx.fps} fps video in this project (${styleLabel(ctx.style)}, voice ${ctx.voice}).

1. Write/finish SCRIPT.md at 150-210 wpm, one idea per sentence, hook in 3 seconds.
2. Synthesize the voiceover with speech.synthesize using the project default provider (ext:tts-command) and voice ${ctx.voice}; place it on ln_vo.
3. Build word-locked scenes in compositions/main/index.html: lock every beat to a spoken word with C.word() ({ after: ... } for repeats or use a unique phrase). Keep positioned elements position:absolute; animate only transforms/opacity via GSAP.
4. Add karaoke captions inside the composition driven by the VO word timings (captions on ln_captions are spine-only).
5. Run "python tools/synth_assets.py --out assets/synth" for a 100 BPM bed + whoosh/tick/chime; ingest them and add the bed on ln_bgm, accents on ln_sfx.
6. QA: monitor.frame at full resolution for each scene, composition.preview (fix G430/G431), and verify must report 0 errors (ffmpeg G212 warning is harmless).
7. Mix: mix.normalize target -14 LUFS / true peak -1, then mix.duck (-12 dB under ln_vo).
8. Render master_1080p with --overlay-res native for the draft-to-master handoff.`;
  return `# ${ctx.title}

Created by \`vidagent new\`.

- **Style:** ${styleLabel(ctx.style)}
- **Aspect / fps:** ${ctx.aspect} (${ctx.width}x${ctx.height}) · ${ctx.fps} fps
- **Voice:** ${ctx.voice} (edge-tts provider \`ext:tts-command\`, free/keyless, online)
- **Composition:** \`compositions/main/index.html\`
- **Script:** \`SCRIPT.md\`

## Open an agent

\`\`\`bash
${agentLines}
\`\`\`

Never auto-launches — pick one of the commands above.

## Paste this prompt

\`\`\`
${prompt}
\`\`\`

## Quick manual checks

\`\`\`bash
vidagent doctor
cuthol speech synthesize --text "Hello from vidagent." --voice ${ctx.voice}
python tools/synth_assets.py --out assets/synth
\`\`\`

The scaffold's \`compositions/main/assets/\` (GSAP + Cuthol runtime) is created by
Cuthol and must stay next to \`index.html\`.
`;
}

export function projectPrompt(ctx: ProjectTemplateContext): string {
  return readmeMarkdown(ctx, ".", []).split("## Paste this prompt")[1]?.split("```")[1]?.trim() ?? "";
}
