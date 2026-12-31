// apps/cli/src/engine/voices.test.ts - curated aliases, language filter, parser.
import { describe, test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CURATED_VOICES,
  resolveVoiceAlias,
  filterCuratedVoices,
  filterEdgeVoices,
  parseEdgeVoiceJson,
} from "./voices";

describe("edge-tts voices", () => {
  test("safe default andrew maps to the multilingual voice; aliases + raw ids pass through", () => {
    expect(resolveVoiceAlias(undefined)).toBe("en-US-AndrewMultilingualNeural");
    expect(resolveVoiceAlias("andrew")).toBe("en-US-AndrewMultilingualNeural");
    expect(resolveVoiceAlias("AVA")).toBe("en-US-AvaMultilingualNeural");
    expect(resolveVoiceAlias("en-GB-OliverNeural")).toBe("en-GB-OliverNeural");
    expect(CURATED_VOICES.some((v) => v.alias === "emma")).toBe(true);
  });

  test("language filtering matches locale prefixes", () => {
    expect(filterCuratedVoices("en-GB").map((v) => v.alias)).toEqual(["oliver", "hollie"]);
    expect(filterCuratedVoices("en").length).toBe(CURATED_VOICES.length);
    expect(filterCuratedVoices("tr")).toEqual([]);
    const online = [
      { voice: "tr-TR-EmelNeural", locale: "tr-TR", gender: "Female" },
      { voice: "en-US-AvaNeural", locale: "en-US", gender: "Female" },
    ];
    expect(filterEdgeVoices(online, "tr").map((v) => v.voice)).toEqual(["tr-TR-EmelNeural"]);
    expect(filterEdgeVoices(online, "en").length).toBe(1);
  });

  test("parses edge-tts JSON line and ignores uv noise", () => {
    const raw = 'some uv log\n[{"voice":"en-US-AvaNeural","locale":"en-US","gender":"Female"}]\n';
    expect(parseEdgeVoiceJson(raw)).toEqual([{ voice: "en-US-AvaNeural", locale: "en-US", gender: "Female" }]);
    expect(parseEdgeVoiceJson("not json")).toBeNull();
  });

  test("provider script alias map stays in sync with curated aliases", () => {
    const js = readFileSync(join(import.meta.dir, "../../../../packages/extensions/tts-command/edge-tts-provider.js"), "utf8");
    for (const v of CURATED_VOICES) {
      expect(js).toContain(`${v.alias}: "${v.voice}"`);
    }
    expect(js).toContain('"uv"');
    expect(js).toContain("--with");
    expect(js).not.toContain('run("python3"');
  });
});
