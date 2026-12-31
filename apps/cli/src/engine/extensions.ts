// apps/cli/src/engine/extensions.ts - embedded cuthol extensions (tts-command).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { TTS_EXTENSION_FILES, type EmbeddedFile } from "../assets";

export const TTS_EXTENSION_NAME = "tts-command";

export interface EmbeddedExtension {
  componentId: string;
  name: string;
  files: EmbeddedFile[];
  network: boolean;
}

export const EMBEDDED_EXTENSIONS: EmbeddedExtension[] = [
  {
    componentId: "tts",
    name: TTS_EXTENSION_NAME,
    files: TTS_EXTENSION_FILES,
    network: true,
  },
];

export function extensionForComponent(componentId: string): EmbeddedExtension | undefined {
  return EMBEDDED_EXTENSIONS.find((e) => e.componentId === componentId);
}

export function cutholExtensionsDir(): string {
  return join(homedir(), ".cuthol", "extensions");
}

export function extensionDir(ext: EmbeddedExtension): string {
  return join(cutholExtensionsDir(), ext.name);
}

export function extensionFilePaths(ext: EmbeddedExtension): string[] {
  return ext.files.map((f) => join(extensionDir(ext), f.path));
}

export interface ExtensionState {
  componentId: string;
  present: boolean;
  healthy: boolean;
  detail: string;
  dir: string;
  missing: string[];
  files: string[];
}

export function embeddedExtensionState(componentId: string): ExtensionState {
  const ext = extensionForComponent(componentId);
  if (!ext) return { componentId, present: false, healthy: false, detail: `no embedded extension for ${componentId}`, dir: "", missing: [], files: [] };
  const dir = extensionDir(ext);
  const missing: string[] = [];
  for (const f of ext.files) {
    const target = join(dir, f.path);
    if (!existsSync(target) || readFileSync(target, "utf8") !== f.content) missing.push(f.path);
  }
  const manifestOk = (() => {
    try {
      const m = JSON.parse(readFileSync(join(dir, "cuthol-extension.json"), "utf8")) as { name?: string; providers?: { tts?: { script?: string } } };
      return m.name === ext.name && Boolean(m.providers?.tts?.script);
    } catch {
      return false;
    }
  })();
  const present = existsSync(dir) && ext.files.some((f) => existsSync(join(dir, f.path)));
  const healthy = missing.length === 0 && manifestOk;
  const detail = healthy
    ? `${ext.files.length} files · online at synth (free, keyless)`
    : present
      ? `out of date: ${missing.join(", ") || "invalid manifest"}`
      : "not installed";
  return { componentId, present, healthy, detail, dir, missing, files: extensionFilePaths(ext) };
}

export function installEmbeddedExtension(componentId: string): {
  ok: boolean;
  wrote: string[];
  unchanged: string[];
  dir: string;
  output: string;
  error?: string;
} {
  const ext = extensionForComponent(componentId);
  if (!ext) return { ok: false, wrote: [], unchanged: [], dir: "", output: "", error: `no embedded extension for ${componentId}` };
  const dir = extensionDir(ext);
  try {
    mkdirSync(dir, { recursive: true });
    const wrote: string[] = [];
    const unchanged: string[] = [];
    for (const f of ext.files) {
      const target = join(dir, f.path);
      if (existsSync(target) && readFileSync(target, "utf8") === f.content) {
        unchanged.push(f.path);
      } else {
        writeFileSync(target, f.content);
        wrote.push(f.path);
      }
    }
    const manifest = JSON.parse(readFileSync(join(dir, "cuthol-extension.json"), "utf8")) as { name?: string };
    if (manifest.name !== ext.name) {
      return { ok: false, wrote, unchanged, dir, output: "", error: "installed manifest failed validation" };
    }
    const output = wrote.length
      ? `wrote ${wrote.join(", ")} -> ${dir}`
      : `already up to date -> ${dir}`;
    return { ok: true, wrote, unchanged, dir, output };
  } catch (e) {
    return { ok: false, wrote: [], unchanged: [], dir, output: "", error: (e as Error).message };
  }
}
