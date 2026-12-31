#!/usr/bin/env node
// Cuthol TTS provider: edge-tts with per-word alignment, sandbox-safe.
// - Works inside CUTHOL_PROVIDER_TMP (writes nothing outside the output path)
// - Runs edge-tts-words.py (sentence boundaries -> length-weighted word times)
// - Encodes to the requested output audio path with ffmpeg
// - Returns { alignment: "word", words: [...] } directly in the response JSON
// Usage: node edge-tts-provider.js <requestJsonPath> <responseJsonPath>
"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function fail(msg) {
  process.stderr.write(`edge-tts-provider: ${msg}\n`);
  process.exit(1);
}

const VOICE_MAP = {
  "": "en-US-AndrewMultilingualNeural",
  default: "en-US-AndrewMultilingualNeural",
  local_default: "en-US-AndrewMultilingualNeural",
  andrew: "en-US-AndrewMultilingualNeural",
  ava: "en-US-AvaMultilingualNeural",
  aria: "en-US-AriaNeural",
  ana: "en-US-AnaNeural",
  brian: "en-US-BrianMultilingualNeural",
  emma: "en-US-EmmaMultilingualNeural",
  guy: "en-US-GuyNeural",
  jenny: "en-US-JennyNeural",
  oliver: "en-GB-OliverNeural",
  hollie: "en-GB-HollieNeural",
};

function resolveVoice(id) {
  const key = String(id || "").trim();
  return VOICE_MAP[key.toLowerCase()] || key;
}

function run(cmd, args, extraEnv) {
  const proc = spawnSync(cmd, args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, ...(extraEnv || {}) },
  });
  if (proc.status !== 0) {
    fail(`${cmd} exited ${proc.status}: ${(proc.stderr || proc.stdout || "").trim().slice(-600)}`);
  }
  return proc;
}

function main() {
  const [requestPath, responsePath] = process.argv.slice(2);
  if (!requestPath || !responsePath) fail("expected <requestJsonPath> <responseJsonPath>.");
  const request = JSON.parse(fs.readFileSync(requestPath, "utf8"));
  const outAudio = request.output_audio_path;
  if (!outAudio) fail("request has no output_audio_path.");

  const here = path.dirname(fileURLToPathCompat());
  const pyScript = path.join(here, "edge-tts-words.py");
  const work = process.env.CUTHOL_PROVIDER_TMP || fs.mkdtempSync(path.join(os.tmpdir(), "edge-tts-"));
  fs.mkdirSync(work, { recursive: true });

  const textFile = path.join(work, "text.txt");
  fs.writeFileSync(textFile, request.text || "", "utf8");

  const mp3 = path.join(work, "audio.mp3");
  const wordsJson = path.join(work, "words.json");
  const voice = resolveVoice(request.voice_id);
  const speed = Number(request.speed ?? 1) || 1;
  const rate = `${speed >= 1 ? "+" : "-"}${Math.abs((speed - 1) * 100).toFixed(0)}%`;

  // uv self-provisions edge-tts (no global pip / PEP-668 issues) on every OS.
  run("uv", ["run", "--no-project", "--with", "edge-tts", "python", pyScript, textFile, voice, mp3, wordsJson, rate]);
  if (!fs.existsSync(mp3)) fail("edge-tts produced no audio.");

  // Encode to the exact output path (24 kHz mono WAV — the only write outside tmp).
  run("ffmpeg", ["-y", "-v", "error", "-i", mp3, "-ar", "24000", "-ac", "1", outAudio]);
  if (!fs.existsSync(outAudio)) fail("ffmpeg produced no output audio.");

  let words = [];
  try {
    words = JSON.parse(fs.readFileSync(wordsJson, "utf8")).words || [];
  } catch {
    words = [];
  }
  fs.writeFileSync(
    responsePath,
    JSON.stringify(words.length > 0 ? { alignment: "word", words } : { alignment: "none" }),
    "utf8"
  );
}

function fileURLToPathCompat() {
  // this file is plain CommonJS; __dirname is fine
  return __filename;
}

main();
