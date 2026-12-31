// apps/cli/src/commands/new.ts - turnkey project bootstrap: `vidagent new <name>`
// No network, no AI calls, never auto-launches an agent.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { section, row, msg, footer, cmdLine } from "../ui";
import { probeAgent, type AgentId } from "../engine/agents";
import { embeddedExtensionState, installEmbeddedExtension } from "../engine/extensions";
import { AGENT_IDS } from "../engine/agents";
import {
  PROJECT_ASPECTS,
  PROJECT_STYLES,
  aspectSize,
  renderTemplateHtml,
  scriptMarkdown,
  readmeMarkdown,
  synthAssetsScript,
  type ProjectStyle,
  type ProjectAspect,
  type ProjectTemplateContext,
} from "../engine/project-template";

export interface NewFlags {
  name?: string;
  style?: string;
  aspect?: string;
  fps?: number;
  title?: string;
  voice?: string;
  addTo?: string;
  force?: boolean;
}

function runCuthol(args: string[], cwd: string): { ok: boolean; out: string; err: string } {
  try {
    const p = Bun.spawnSync(["cuthol", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
    return {
      ok: p.exitCode === 0,
      out: String(p.stdout).trim(),
      err: String(p.stderr).trim(),
    };
  } catch (e) {
    return { ok: false, out: "", err: (e as Error).message };
  }
}

export async function newCommand(flags: NewFlags): Promise<void> {
  const t0 = performance.now();
  const name = (flags.name ?? "").trim();
  if (!name && !flags.addTo) {
    msg.fail("usage: vidagent new <name> [--style light|dark|blank] [--aspect 9:16|16:9|1:1|4:5] [--fps 30] [--title <text>] [--voice andrew] [--add-to <existing dir>] [--force]");
    return;
  }
  const style = (flags.style ?? "light").toLowerCase() as ProjectStyle;
  if (!PROJECT_STYLES.includes(style)) {
    msg.fail(`unknown style '${flags.style}' — use light|dark|blank`);
    return;
  }
  const aspect = (flags.aspect ?? "9:16") as ProjectAspect;
  if (!PROJECT_ASPECTS.includes(aspect)) {
    msg.fail(`unknown aspect '${flags.aspect}' — use 9:16|16:9|1:1|4:5`);
    return;
  }
  const fps = flags.fps ?? 30;
  if (!Number.isFinite(fps) || fps < 1 || fps > 120) {
    msg.fail(`invalid fps '${flags.fps}' — use 24, 25, 30 or 60`);
    return;
  }
  const voice = (flags.voice ?? "andrew").trim() || "andrew";

  if (!Bun.which("cuthol")) {
    msg.fail("cuthol not found on PATH — run 'vidagent install' first");
    return;
  }

  const target = flags.addTo ? resolve(flags.addTo) : resolve(name);
  if (flags.addTo && !existsSync(target)) {
    msg.fail(`--add-to directory does not exist: ${target}`);
    return;
  }
  if (existsSync(target)) {
    const entries = readdirSync(target);
    if (entries.length && !flags.force) {
      msg.fail(`directory is not empty: ${target} — use --force to overwrite template files`);
      return;
    }
  } else {
    mkdirSync(target, { recursive: true });
  }

  const title = (flags.title ?? name ?? basename(target)).trim();
  const { width, height } = aspectSize(aspect);
  let ctx: ProjectTemplateContext = {
    title, style, aspect, width, height, fps, duration: 5, voice,
  };

  section(`new — ${title}`);
  if (style !== "blank") cmdLine(`template: ${style} · ${aspect} · ${fps} fps · voice ${voice}`);

  // 1. ensure embedded voiceover extension (turnkey, offline-safe)
  if (!embeddedExtensionState("tts").healthy) {
    const ext = installEmbeddedExtension("tts");
    if (ext.ok) row("ok", "tts", ext.wrote.length ? `installed -> ${ext.dir}` : `up to date -> ${ext.dir}`);
    else msg.warn(`could not install tts extension: ${ext.error ?? "error"}`);
  } else {
    row("skip", "tts", embeddedExtensionState("tts").detail);
  }

  // 2. workspace init (reuse an existing project on --force)
  const hasWorkspace = existsSync(join(target, "cuthol.sequence.json"));
  if (hasWorkspace) {
    msg.info("existing Cuthol workspace detected — keeping its sequence settings");
  } else {
    row("run", "cuthol", "workspace init");
    const init = runCuthol(["workspace", "init", target, "--aspect", aspect, "--fps", String(fps), "--title", title], target);
    if (!init.ok) {
      msg.fail(`cuthol workspace init failed: ${(init.err || init.out).split("\n").slice(-2).join(" ").slice(0, 160)}`);
      return;
    }
  }

  // 3. scaffold compositions/main (blank) + overwrite with template
  row("run", "cuthol", "composition scaffold compositions/main");
  const scaffold = runCuthol(["composition", "scaffold", "--comp-dir", "compositions/main", "--preset", "blank", "--force"], target);
  if (!scaffold.ok) {
    msg.fail(`cuthol composition scaffold failed: ${(scaffold.err || scaffold.out).split("\n").slice(-2).join(" ").slice(0, 160)}`);
    return;
  }
  const scaffoldIndex = join(target, "compositions", "main", "index.html");
  if (existsSync(scaffoldIndex)) {
    const m = /data-duration="([0-9.]+)"/.exec(readFileSync(scaffoldIndex, "utf8"));
    if (m) ctx = { ...ctx, duration: Number(m[1]) || ctx.duration };
  }
  const html = renderTemplateHtml(ctx);
  if (html) {
    writeFileSync(scaffoldIndex, html);
    row("ok", "template", `${style} -> compositions/main/index.html`);
  } else {
    row("ok", "template", "blank scaffold kept");
  }

  // 4. tools/synth_assets.py
  mkdirSync(join(target, "tools"), { recursive: true });
  writeFileSync(join(target, "tools", "synth_assets.py"), synthAssetsScript());
  row("ok", "tools", "tools/synth_assets.py");

  // 5. project default TTS provider
  row("run", "cuthol", "speech providers --tts ext:tts-command");
  const prov = runCuthol(["speech", "providers", "--tts", "ext:tts-command"], target);
  if (!prov.ok) {
    msg.warn(`could not set default TTS provider: ${(prov.err || prov.out).split("\n").slice(-2).join(" ").slice(0, 140)}`);
  } else {
    row("ok", "tts provider", "ext:tts-command (project default)");
  }

  // 6. script + readme + metadata
  const presentAgents = AGENT_IDS.filter((a) => probeAgent(a).present) as AgentId[];
  const agentNames = presentAgents.map((a) => a as string);
  writeFileSync(join(target, "SCRIPT.md"), scriptMarkdown(ctx));
  writeFileSync(join(target, "README.md"), readmeMarkdown(ctx, target, agentNames));
  writeFileSync(join(target, ".vidagent-project.json"), JSON.stringify({
    name: name || basename(target),
    title,
    style,
    aspect,
    width,
    height,
    fps,
    voice,
    ttsProvider: "ext:tts-command",
    composition: "compositions/main/index.html",
  }, null, 2) + "\n");
  row("ok", "docs", "SCRIPT.md, README.md");

  section("next steps");
  msg.info(`cd ${target}`);
  if (presentAgents.includes("opencode")) msg.info("opencode   # then paste the prompt from README.md");
  if (presentAgents.includes("claude")) msg.info("vidagent claude   # zero-write session; paste the prompt");
  if (presentAgents.includes("codex")) msg.info("vidagent codex    # zero-write session; paste the prompt");
  if (!presentAgents.length) msg.info("install an agent first: vidagent install --yes");
  msg.info(`voice check: cuthol speech synthesize --text "Hello from vidagent." --voice ${voice}`);
  msg.info(`music/SFX:  python tools/synth_assets.py --out assets/synth`);
  footer([`${title} ready`, style, aspect, `${fps} fps`], performance.now() - t0);
}
