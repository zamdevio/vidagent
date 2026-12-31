// apps/cli/src/commands/new.test.ts - pure project template context builders.
import { describe, test, expect } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  aspectSize,
  renderTemplateHtml,
  scriptMarkdown,
  readmeMarkdown,
  escapeHtml,
  projectPrompt,
  type ProjectTemplateContext,
} from "../engine/project-template";

const ctx = (over: Partial<ProjectTemplateContext> = {}): ProjectTemplateContext => ({
  title: "My <Short>", style: "light", aspect: "9:16", width: 1080, height: 1920, fps: 30, duration: 3, voice: "andrew", ...over,
});

describe("vidagent new template builders", () => {
  test("aspect sizes cover all supported ratios", () => {
    expect(aspectSize("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(aspectSize("16:9")).toEqual({ width: 1920, height: 1080 });
    expect(aspectSize("1:1")).toEqual({ width: 1080, height: 1080 });
    expect(aspectSize("4:5")).toEqual({ width: 1080, height: 1350 });
  });

  test("renders light/dark templates with substituted tokens and no leftovers", () => {
    for (const style of ["light", "dark"] as const) {
      const html = renderTemplateHtml(ctx({ style, aspect: "16:9", width: 1920, height: 1080 }))!;
      expect(html).toContain("data-width=\"1920\"");
      expect(html).toContain("data-height=\"1080\"");
      expect(html).toContain("My &lt;Short&gt;");
      expect(html).toContain("assets/cuthol-runtime.js");
      expect(html).toContain("window.__timelines[\"main\"]");
      expect(html).toContain("C.word(");
      expect(html).not.toContain("{{");
    }
    expect(renderTemplateHtml(ctx({ style: "blank" }))).toBeNull();
  });

  test("script/readme include voice, provider, prompt and QA/mix steps", () => {
    const script = scriptMarkdown(ctx({ voice: "ava" }));
    expect(script).toContain("ext:tts-command");
    expect(script).toContain("ava");
    const readme = readmeMarkdown(ctx({ voice: "ava" }), "/tmp/proj", ["opencode", "claude"]);
    expect(readme).toContain("cd \"/tmp/proj\" && opencode");
    expect(readme).toContain("vidagent claude");
    expect(readme).toContain("C.word()");
    expect(readme).toContain("-14 LUFS");
    expect(readme).toContain("--overlay-res native");
    expect(projectPrompt(ctx())).toContain("verify must report 0 errors");
  });

  test("escapeHtml escapes markup", () => {
    expect(escapeHtml('a & "b" <c>')).toBe("a &amp; &quot;b&quot; &lt;c&gt;");
  });
});

const CLI = resolve(import.meta.dir, "../index.ts");
const hasCuthol = Boolean(Bun.which("cuthol"));

describe("vidagent new integration", () => {
  test.skipIf(!hasCuthol)("creates a working project in an isolated HOME and refuses non-empty dirs", () => {
    const root = mkdtempSync(join(tmpdir(), "vidagent-new-int-"));
    try {
      const env = { ...process.env, HOME: join(root, "home"), XDG_CONFIG_HOME: join(root, "home", ".config") };
      const init = Bun.spawnSync([process.execPath, "run", CLI, "new", "demo", "--style", "dark", "--aspect", "16:9", "--force"], { cwd: root, env, stdout: "pipe", stderr: "pipe" });
      expect(init.exitCode).toBe(0);
      const proj = join(root, "demo");
      expect(existsSync(join(proj, "cuthol.sequence.json"))).toBe(true);
      expect(existsSync(join(proj, "compositions/main/index.html"))).toBe(true);
      expect(existsSync(join(proj, "tools/synth_assets.py"))).toBe(true);
      expect(existsSync(join(proj, "SCRIPT.md"))).toBe(true);
      const html = readFileSync(join(proj, "compositions/main/index.html"), "utf8");
      expect(html).toContain('data-width="1920"');
      expect(html).not.toContain("{{");
      const meta = JSON.parse(readFileSync(join(proj, ".vidagent-project.json"), "utf8"));
      expect(meta.style).toBe("dark");
      expect(meta.width).toBe(1920);
      // non-empty directory without --force must refuse
      const again = Bun.spawnSync([process.execPath, "run", CLI, "new", "demo"], { cwd: root, env, stdout: "pipe", stderr: "pipe" });
      expect(again.exitCode).toBe(0);
      expect(String(again.stdout)).toContain("directory is not empty");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

import { codexSpawnArgv } from "./launch";
describe("codex launcher invocation", () => {
  test("win32 uses node + npm JS wrapper when codex resolves to a cmd shim", () => {
    const js = "C:\\Users\\me\\AppData\\Roaming\\npm\\node_modules\\@openai\\codex\\bin\\codex.js";
    expect(codexSpawnArgv({
      platform: "win32", appData: "C:\\Users\\me\\AppData\\Roaming", resolved: "C:\\Users\\me\\AppData\\Roaming\\npm\\codex.cmd",
      nodeAvailable: true, exists: (p) => p === js,
    })).toEqual(["node", js]);
  });
  test("win32 native .exe or non-win32 uses the resolved command directly", () => {
    expect(codexSpawnArgv({ platform: "win32", resolved: "C:\\bin\\codex.exe", exists: () => false })).toEqual(["C:\\bin\\codex.exe"]);
    expect(codexSpawnArgv({ platform: "linux", resolved: "/usr/bin/codex", exists: () => false })).toEqual(["/usr/bin/codex"]);
  });
});
