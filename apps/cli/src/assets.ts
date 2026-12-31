// apps/cli/src/assets.ts - embedded repo assets (text imports bundled by Bun).
// Canonical sources live under packages/; standalone, npm and bun-link all use these.
import vidagentSkill from "../../../packages/skills/vidagent/SKILL.md" with { type: "text" };
import ttsManifest from "../../../packages/extensions/tts-command/cuthol-extension.json" with { type: "text" };
import ttsProvider from "../../../packages/extensions/tts-command/edge-tts-provider.js" with { type: "text" };
import ttsWordsPy from "../../../packages/extensions/tts-command/edge-tts-words.py" with { type: "text" };
import ttsGeneric from "../../../packages/extensions/tts-command/tts.js" with { type: "text" };
import pipelineRef from "../../../packages/skills/vidagent/references/pipeline.md" with { type: "text" };
import pitfallsRef from "../../../packages/skills/vidagent/references/pitfalls.md" with { type: "text" };
import stylesRef from "../../../packages/skills/vidagent/references/styles.md" with { type: "text" };
import lightTemplate from "../../../packages/templates/light-editorial/index.html" with { type: "text" };
import darkTemplate from "../../../packages/templates/dark-dataviz/index.html" with { type: "text" };
import synthAssetsPy from "../../../packages/templates/tools/synth_assets.py" with { type: "text" };

export interface EmbeddedFile {
  path: string; // relative path inside the target skill/extension/template dir
  content: string;
}

export const VIDAGENT_SKILL_FILES: EmbeddedFile[] = [
  { path: "SKILL.md", content: vidagentSkill },
  { path: "references/pipeline.md", content: pipelineRef },
  { path: "references/pitfalls.md", content: pitfallsRef },
  { path: "references/styles.md", content: stylesRef },
];

export const TEMPLATE_FILES: Record<"light" | "dark", { "index.html": string }> = {
  light: { "index.html": lightTemplate },
  dark: { "index.html": darkTemplate },
};

export const SYNTH_ASSETS_PY = synthAssetsPy;

export const TTS_EXTENSION_FILES: EmbeddedFile[] = [
  { path: "cuthol-extension.json", content: ttsManifest },
  { path: "edge-tts-provider.js", content: ttsProvider },
  { path: "edge-tts-words.py", content: ttsWordsPy },
  { path: "tts.js", content: ttsGeneric },
];
