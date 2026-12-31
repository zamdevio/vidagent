// apps/cli/src/engine/voices.ts - curated edge-tts aliases + online voice list.
export interface CuratedVoice {
  alias: string;
  voice: string;
  locale: string;
  gender: string;
  description: string;
}

export interface EdgeVoice {
  voice: string;
  locale: string;
  gender: string;
}

export const DEFAULT_VOICE_ALIAS = "andrew";

export const CURATED_VOICES: CuratedVoice[] = [
  { alias: "andrew", voice: "en-US-AndrewMultilingualNeural", locale: "en-US", gender: "Male", description: "warm US male (default)" },
  { alias: "ava", voice: "en-US-AvaMultilingualNeural", locale: "en-US", gender: "Female", description: "natural US female" },
  { alias: "aria", voice: "en-US-AriaNeural", locale: "en-US", gender: "Female", description: "expressive US female" },
  { alias: "ana", voice: "en-US-AnaNeural", locale: "en-US", gender: "Female", description: "bright US female" },
  { alias: "brian", voice: "en-US-BrianMultilingualNeural", locale: "en-US", gender: "Male", description: "confident US male" },
  { alias: "emma", voice: "en-US-EmmaMultilingualNeural", locale: "en-US", gender: "Female", description: "clear US female" },
  { alias: "guy", voice: "en-US-GuyNeural", locale: "en-US", gender: "Male", description: "classic US male" },
  { alias: "jenny", voice: "en-US-JennyNeural", locale: "en-US", gender: "Female", description: "friendly US female" },
  { alias: "oliver", voice: "en-GB-OliverNeural", locale: "en-GB", gender: "Male", description: "British male" },
  { alias: "hollie", voice: "en-GB-HollieNeural", locale: "en-GB", gender: "Female", description: "British female" },
];

export function resolveVoiceAlias(input: string | undefined): string {
  const key = String(input ?? "").trim().toLowerCase();
  if (!key || key === "default" || key === "local_default") {
    return CURATED_VOICES[0]!.voice;
  }
  const hit = CURATED_VOICES.find((v) => v.alias === key);
  return hit ? hit.voice : String(input).trim();
}

export function matchesLang(locale: string, lang?: string): boolean {
  if (!lang) return true;
  const l = lang.trim().toLowerCase().replace("_", "-");
  if (!l) return true;
  return locale.toLowerCase().replace("_", "-").startsWith(l);
}

export function filterCuratedVoices(lang?: string): CuratedVoice[] {
  return CURATED_VOICES.filter((v) => matchesLang(v.locale, lang));
}

export function filterEdgeVoices(voices: EdgeVoice[], lang?: string): EdgeVoice[] {
  return voices
    .filter((v) => matchesLang(v.locale, lang))
    .sort((a, b) => a.locale.localeCompare(b.locale) || a.voice.localeCompare(b.voice));
}

export function parseEdgeVoiceJson(raw: string): EdgeVoice[] | null {
  const lines = raw.trim().split(/\r?\n/).reverse();
  const line = lines.find((l) => l.trim().startsWith("["));
  if (!line) return null;
  try {
    const arr = JSON.parse(line) as Array<{ voice?: string; locale?: string; gender?: string }>;
    if (!Array.isArray(arr)) return null;
    return arr
      .filter((v) => typeof v.voice === "string" && v.voice)
      .map((v) => ({ voice: v.voice!, locale: String(v.locale ?? ""), gender: String(v.gender ?? "") }));
  } catch {
    return null;
  }
}

const EDGE_SCRIPT = [
  "import asyncio, json, edge_tts",
  "async def main():",
  "    voices = await edge_tts.list_voices()",
  "    print(json.dumps([{'voice': v.get('ShortName',''), 'locale': v.get('Locale',''), 'gender': v.get('Gender','')} for v in voices]))",
  "asyncio.run(main())",
].join("\n");

/** Ask edge-tts for its full voice list via uv. Gracefully returns null offline/timeout. */
export async function queryEdgeVoices(timeoutMs = 15000): Promise<EdgeVoice[] | null> {
  if (!Bun.which("uv")) return null;
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn(["uv", "run", "--no-project", "--with", "edge-tts", "python", "-c", EDGE_SCRIPT], {
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
    });
  } catch {
    return null;
  }
  const timer = setTimeout(() => {
    try { proc.kill(); } catch {}
  }, timeoutMs);
  try {
    const [out, code] = await Promise.all([
      new Response(proc.stdout as ReadableStream).text(),
      proc.exited,
    ]);
    clearTimeout(timer);
    if (code !== 0) return null;
    return parseEdgeVoiceJson(out);
  } catch {
    clearTimeout(timer);
    return null;
  }
}
