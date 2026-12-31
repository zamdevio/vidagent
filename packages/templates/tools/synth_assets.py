#!/usr/bin/env python3
"""Deterministic synth assets for vidagent projects (stdlib only).

Generates a soft 100 BPM music bed plus whoosh / tick / chime SFX as WAV
files. No samples, no network, no third-party packages.

Usage:
  python tools/synth_assets.py [--out assets/synth] [--bpm 100] [--seconds 30]
"""
import argparse
import math
import os
import random
import struct
import wave

SR = 48000


def write_wav(path: str, samples: list[float], sr: int = SR) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames += struct.pack("<h", int(v * 32767))
        w.writeframes(frames)


def env_ad(t: float, attack: float, decay: float) -> float:
    if t < 0:
        return 0.0
    if t < attack:
        return t / attack if attack > 0 else 1.0
    return math.exp(-(t - attack) / max(decay, 1e-4))


def music_bed(bpm: int, seconds: float) -> list[float]:
    n = int(SR * seconds)
    beat = 60.0 / bpm
    bar = beat * 4
    # warm minor-ish progression (relative frequencies), loops every 4 bars
    prog = [
        (110.00, 164.81, 220.00, 261.63),
        (98.00, 146.83, 196.00, 246.94),
        (130.81, 196.00, 261.63, 329.63),
        (87.31, 130.81, 174.61, 220.00),
    ]
    out = [0.0] * n
    noise_seed = random.Random(42)
    for i in range(n):
        t = i / SR
        bar_idx = int(t // bar) % len(prog)
        chord = prog[bar_idx]
        # pad: slow attack per bar, soft harmonics
        phase_in_bar = (t % bar) / bar
        pad_env = 0.55 + 0.45 * math.sin(math.pi * phase_in_bar)
        pad = 0.0
        for k, f in enumerate(chord):
            detune = 1.0 + (k - 1.5) * 0.0015
            pad += math.sin(2 * math.pi * f * detune * t) * (0.16 / (k + 1))
            pad += math.sin(2 * math.pi * f * 2 * t) * 0.025
        pad *= pad_env * 0.55

        # soft kick on every beat (100 BPM)
        beat_pos = (t % beat) / beat
        kick_phase = (t % beat)
        kick = math.sin(2 * math.pi * (62.0 + 34.0 * math.exp(-kick_phase * 18)) * kick_phase) * env_ad(kick_phase, 0.004, 0.11) * 0.28

        # plucked arp on off-beats, deterministic
        half = beat / 2
        hp = t % half
        arp_note = chord[int(t / half) % len(chord)] * 2
        arp = math.sin(2 * math.pi * arp_note * hp) * env_ad(hp, 0.003, 0.12) * 0.06

        # hat tick on 8ths
        eighth = beat / 4
        ep = t % eighth
        hat = (noise_seed.random() * 2 - 1) * env_ad(ep, 0.001, 0.025) * 0.025

        out[i] = (pad + kick + arp + hat) * 0.8
    # gentle fade in/out to avoid clicks at loop boundaries
    fade = int(SR * 0.15)
    for i in range(min(fade, n)):
        g = i / fade
        out[i] *= g
        out[n - 1 - i] *= g
    return out


def whoosh(seconds: float = 0.9) -> list[float]:
    n = int(SR * seconds)
    rng = random.Random(7)
    out = [0.0] * n
    # band-ish noise via one-pole low-pass with sweeping cutoff
    y = 0.0
    for i in range(n):
        t = i / SR
        p = t / seconds
        a = 0.02 + 0.35 * math.sin(math.pi * p) ** 2
        y += a * ((rng.random() * 2 - 1) - y)
        amp = math.sin(math.pi * p) ** 2
        out[i] = y * amp * 1.4
    return out


def tick(seconds: float = 0.09) -> list[float]:
    n = int(SR * seconds)
    return [math.sin(2 * math.pi * 1800 * (i / SR)) * env_ad(i / SR, 0.001, 0.018) * 0.55 for i in range(n)]


def chime(seconds: float = 1.4) -> list[float]:
    n = int(SR * seconds)
    freqs = [523.25, 659.25, 783.99, 1046.5]
    out = []
    for i in range(n):
        t = i / SR
        v = sum(math.sin(2 * math.pi * f * t) * env_ad(t, 0.006, 0.35 + 0.1 * k) for k, f in enumerate(freqs))
        out.append(v * 0.13)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description="Generate deterministic synth music/SFX WAVs")
    ap.add_argument("--out", default="assets/synth")
    ap.add_argument("--bpm", type=int, default=100)
    ap.add_argument("--seconds", type=float, default=30.0)
    args = ap.parse_args()
    out = args.out
    assets = {
        "music_bed.wav": music_bed(args.bpm, args.seconds),
        "whoosh.wav": whoosh(),
        "tick.wav": tick(),
        "chime.wav": chime(),
    }
    for name, samples in assets.items():
        path = os.path.join(out, name)
        write_wav(path, samples)
        print(f"wrote {path} ({len(samples) / SR:.2f}s)")
    print(f"100 BPM bed + SFX ready in {out} — ingest with cuthol library.ingest")


if __name__ == "__main__":
    main()
