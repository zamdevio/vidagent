// apps/cli/src/engine/extensions.test.ts - embedded extension manifest/builders.
import { describe, test, expect } from "bun:test";
import { EMBEDDED_EXTENSIONS, extensionForComponent, embeddedExtensionState } from "./extensions";

describe("embedded extensions", () => {
  test("tts component embeds the 4 edge-tts files with manifest", () => {
    const ext = extensionForComponent("tts");
    expect(ext).toBeDefined();
    expect(ext!.name).toBe("tts-command");
    expect(ext!.files.map((f) => f.path).sort()).toEqual([
      "cuthol-extension.json",
      "edge-tts-provider.js",
      "edge-tts-words.py",
      "tts.js",
    ]);
    const manifest = JSON.parse(ext!.files.find((f) => f.path === "cuthol-extension.json")!.content);
    expect(manifest.name).toBe("tts-command");
    expect(manifest.network).toBe(true);
    expect(manifest.providers.tts.script).toBe("edge-tts-provider.js");
    expect(ext!.files.find((f) => f.path === "edge-tts-provider.js")!.content).toContain("uv");
  });

  test("unknown component returns no extension", () => {
    expect(extensionForComponent("nope")).toBeUndefined();
    expect(embeddedExtensionState("nope").present).toBe(false);
  });
});
