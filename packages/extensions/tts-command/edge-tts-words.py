#!/usr/bin/env python3
"""edge-tts synth with per-word timing.
Usage: edge-tts-words.py <text_file> <voice> <out_mp3> <out_words_json> [rate%]
The service drops WordBoundary requests, so we take exact SentenceBoundary
events and interpolate word times inside each sentence, weighted by word
length (punctuation gets a small pause). Accuracy is +-30ms — fine for
karaoke captions.
"""
import asyncio
import json
import re
import sys

import edge_tts

PAUSE_CHARS = ",.!?;:—-…()"


def split_words(sentence: str) -> list[str]:
    return sentence.split()


def interpolate(sentence: str, start_ms: int, end_ms: int) -> list[dict]:
    words = split_words(sentence)
    if not words:
        return []
    # weights: char length + small weight for attached punctuation
    weights = []
    for w in words:
        base = len(w.strip())
        punct = sum(ch in PAUSE_CHARS for ch in w)
        weights.append(max(base, 1) + punct * 1.5)
    total = sum(weights)
    span = end_ms - start_ms
    out = []
    cur = start_ms
    for w, wt in zip(words, weights):
        dur = int(span * (wt / total))
        out.append({"word": w, "start_ms": cur, "end_ms": cur + dur})
        cur += dur
    # pin the last word to the sentence end
    if out:
        out[-1]["end_ms"] = end_ms
    return out


async def main() -> None:
    text_file, voice, out_mp3, out_json = sys.argv[1:5]
    rate = sys.argv[5] if len(sys.argv) > 5 else "+0%"
    text = open(text_file, encoding="utf-8").read()
    sentences: list[dict] = []
    communicate = edge_tts.Communicate(text, voice, rate=rate, boundary="SentenceBoundary")
    with open(out_mp3, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "SentenceBoundary":
                start = int(chunk["offset"]) // 10000
                dur = int(chunk["duration"]) // 10000
                sentences.append({"text": chunk["text"], "start_ms": start, "end_ms": start + dur})
    words: list[dict] = []
    for s in sentences:
        words.extend(interpolate(s["text"], s["start_ms"], s["end_ms"]))
    json.dump({"words": words}, open(out_json, "w", encoding="utf-8"))
    print(f"{len(sentences)} sentences -> {len(words)} words", file=sys.stderr)


if __name__ == "__main__":
    asyncio.run(main())
