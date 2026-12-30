// apps/cli/src/commands/about.ts - clean, compact description of vidagent +
// the installed MCP editing servers (families, tool counts, what each contains).
// No usage block - it prints, it doesn't teach syntax (help does that).
import { loadManifest } from "../../../../packages/manifest/src/index";
import { readManaged, MANAGED_DIR } from "../engine/config";
import { probeComponent } from "../engine/health";
import { fmt, sym } from "../ui";
import { VERSION } from "../version";

interface McpDoc {
  id: string;
  icon: string;
  title: string;
  tools: string;
  desc: string;
  families?: Array<[string, string]>;
  requires?: string;
}

const MCP_DOCS: McpDoc[] = [
  {
    id: "cuthol", icon: "🎬", title: "Cuthol — timeline editor", tools: "15 tools",
    desc: "Project-based NLE: workspace → ingest → build the cut on the spine → overlays " +
          "on lanes (titles, captions, music, voiceover, HTML animations) → speech → mix → " +
          "monitor frames → verify → render. Every edit journaled with undo.",
  },
  {
    id: "kinocut", icon: "⚡", title: "Kinocut — file operations", tools: "200+ ops · 8 families",
    desc: 'The "just do it to the file" server — input_path → output_path, no project state.',
    families: [
      ["edit", "44: trim, merge, overlay, split-screen, chroma key, subtitles"],
      ["effects", "28: filters, transitions, glitch, motion graphics"],
      ["audio", "17: mix, synthesize, presets, QC"],
      ["AI", "12: transcription, scene detect, upscale, quality verdicts"],
      ["plan", "53: intents, cutfiles, timelines, repurpose"],
      ["image/QC/platform", "8 + 19 + 28: hyperframes, shorts packaging"],
    ],
  },
  {
    id: "agentcut", icon: "🎨", title: "Agentcut — creative studio", tools: "65 tools",
    desc: "Full make-a-video-from-scratch pipeline: projects with scenes/layers, " +
          "export-safe animation components, licensed music + SFX, voiceover generation, " +
          "transcription, Style Spy (clone a reference video's look). Some parts need " +
          "the connected studio page.",
  },
  {
    id: "yabbe", icon: "🧩", title: "YABBE — browser editor", tools: "30+ tools",
    desc: "Self-hosted browser editor: keyframes with easing, 70+ transitions, " +
          "chroma key, roto brush, motion tracking, word-synced lyrics. " +
          "Needs Docker; watch edits live in the browser.",
    requires: "Docker Desktop",
  },
];

export async function aboutCommand(): Promise<void> {
  const m = loadManifest();
  const managed = readManaged();
  const lane = managed.lane ?? null;

  console.log(fmt.bold("vidagent") + fmt.dim(` ${VERSION} — free local video editing with AI agents.`));
  console.log("");
  console.log("  Installs and wires a local editing stack of MCP servers that an AI");
  console.log("  agent client drives. Your footage never leaves the machine.");
  console.log("");

  // lane state
  const laneA = Bun.spawnSync(["which", "opencode"], { stdout: "pipe" }).exitCode === 0;
  const laneB = Bun.spawnSync(["which", "ocproxy"], { stdout: "pipe" }).exitCode === 0;
  const laneLine = laneA && laneB ? "A + B (both active)" : laneA ? "A — OpenCode (active)" : laneB ? "B — ocproxy (active)" : "none — run 'vidagent install' to pick one";
  console.log(`  ${fmt.bold("brain lane:")} ${laneLine}`);

  // MCP servers: installed state + docs
  console.log("");
  console.log(fmt.bold("  editing servers (MCP):"));
  for (const doc of MCP_DOCS) {
    const comp = [...m.core, ...m.optional].find((c) => c.id === doc.id);
    const h = comp ? probeComponent(doc.id, comp.kind, (comp as { container?: string })?.container) : { present: false, healthy: false, detail: "" };
    const mark = h.healthy ? fmt.green(sym.ok) : h.present ? fmt.yellow(sym.warn) : fmt.dim(sym.skip);
    const state = h.healthy ? "installed" : h.present ? "present" : "not installed";
    console.log("");
    console.log(`  ${mark} ${fmt.cyan(`${doc.icon} ${doc.title}`)} ${fmt.dim(`(${doc.tools} · ${state})`)}`);
    console.log(`     ${fmt.dim(doc.desc)}`);
    if (doc.families) {
      for (const [f, d] of doc.families) console.log(`     ${fmt.dim(`- ${f}: ${d}`)}`);
    }
    if (doc.requires) console.log(`     ${fmt.dim(`requires: ${doc.requires}`)}`);
  }

  // rule of thumb
  console.log("");
  console.log(`  ${fmt.bold("rule of thumb:")}`);
  console.log(`   ${fmt.dim("fast file op → kinocut · real edited timeline → cuthol · produced video → agentcut")}`);

  // next step per state
  console.log("");
  const anyMcp = MCP_DOCS.some((d) => {
    const comp = [...m.core, ...m.optional].find((c) => c.id === d.id);
    return comp ? probeComponent(d.id, comp.kind).healthy : false;
  });
  if (!laneA && !laneB) console.log(`  ${fmt.cyan("→")} ${fmt.dim("start: vidagent install (picks a brain lane)")}`);
  else if (!anyMcp) console.log(`  ${fmt.cyan("→")} ${fmt.dim("next: vidagent install --yes (installs + wires the editing servers)")}`);
  else console.log(`  ${fmt.cyan("→")} ${fmt.dim("next: open your lane's client and talk — docs at github.com/zamdevio/vidagent")}`);
}
