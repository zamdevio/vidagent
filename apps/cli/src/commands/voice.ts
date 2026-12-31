// apps/cli/src/commands/voice.ts - `vidagent voice list [--lang code] [--json]`
import { section, row, msg, fmt } from "../ui";
import {
  CURATED_VOICES,
  filterCuratedVoices,
  filterEdgeVoices,
  queryEdgeVoices,
} from "../engine/voices";

export async function voiceCommand(args: string[]): Promise<void> {
  const sub = args.find((a) => !a.startsWith("-")) ?? "list";
  if (sub !== "list") {
    msg.fail("usage: vidagent voice list [--lang <code>] [--json]");
    return;
  }
  let lang: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i]!.startsWith("--lang=")) lang = args[i]!.slice("--lang=".length);
    else if (args[i] === "--lang" && args[i + 1]) lang = args[++i];
  }
  const json = args.includes("--json");
  const curated = filterCuratedVoices(lang);
  const onlineRaw = await queryEdgeVoices();
  const online = onlineRaw ? filterEdgeVoices(onlineRaw, lang) : null;

  if (json) {
    console.log(JSON.stringify({
      default: CURATED_VOICES[0],
      curated,
      online,
      offline: online === null,
      note: "edge-tts is free and keyless but requires network access at synthesis",
    }, null, 2));
    return;
  }

  section(`edge-tts voices${lang ? ` — ${lang}` : ""}`);
  row("ok", "curated", "aliases -> edge-tts voice id");
  for (const v of curated) {
    const tag = v.alias === "andrew" ? fmt.dim(" (default)") : "";
    console.log(`    ${fmt.cyan(v.alias.padEnd(8))} ${fmt.dim(v.locale.padEnd(6))} ${v.gender.padEnd(6)} ${v.voice}${tag}`);
  }
  if (!curated.length) {
    msg.info(`no curated alias for '${lang}' — use any full edge-tts voice id from the online list`);
  }
  if (onlineRaw === null) {
    msg.warn("offline or edge-tts unavailable — showing curated voices only (synthesis needs network)");
  } else {
    const list = online ?? [];
    msg.ok(`online: ${list.length} edge-tts voice(s)${lang ? ` matching '${lang}'` : " available"}`);
    if (lang && list.length) {
      const cap = list.length > 80 ? 80 : list.length;
      for (const v of list.slice(0, cap)) {
        console.log(`    ${fmt.dim(v.locale.padEnd(7))} ${fmt.dim(v.gender.padEnd(6))} ${v.voice}`);
      }
      if (list.length > cap) msg.info(`... ${list.length - cap} more (use --json for the full list)`);
    } else if (!lang) {
      msg.info("pass --lang <code> (e.g. en, en-GB, tr) to list online voices for a language");
    }
  }
  msg.info("use an alias or full voice id with: cuthol speech synthesize --voice <id>");
  msg.info("edge-tts is free and keyless, but online (network required at synthesis)");
}
