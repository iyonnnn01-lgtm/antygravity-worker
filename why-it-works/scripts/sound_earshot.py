#!/usr/bin/env python3
"""Render procedural SFX for a why-it-works short using Leonxlnx/earshot (with sound.mjs fallback).

Reads `out/<slug>/info.json` (`frames`, `sounds`, `music`), synthesizes each unique SFX
prompt via `earshot make "<prompt>" -o <wav>` (cached per run), places every event at its
exact 48 kHz sample offset, adds optional quiet music bed, and writes `out/<slug>/fx.wav`.

Supports BOTH:
- Classic short types ('thud', 'whoosh', 'pop', 'buzz', ...) mapped to rich Earshot prompts
- Direct natural-language prompts in scene.js: `[tBounce, "hollow steel barrel clang", 0.35]`
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import struct
import subprocess
import wave
from pathlib import Path

import numpy as np

HZ = 48000

TYPE_TO_PROMPT = {
    "tick": "crisp mechanical ratchet tick",
    "click": "sharp metallic switch click",
    "pop": "snappy cartoon UI bubble pop",
    "thud": "heavy deep hollow metal thud impact",
    "whoosh": "clean fast airy camera whoosh",
    "sweep": "smooth low frequency transition sweep",
    "ding": "bright clear metal bell ding",
    "chime": "warm pleasant success chime",
    "zip": "fast zipper teeth zip",
    "splash": "bright water splash burst",
    "crack": "sharp brittle crack snap",
    "rumble": "low fire furnace rumble",
    "boing": "cartoon elastic metal boing",
    "buzz": "electric arc welding sizzle spark buzz",
    "rise": "quick upward tension riser",
}


def read_wav_mono_48k(wav_path: Path) -> np.ndarray:
    """Read any WAV (or resample via ffmpeg if needed) as mono float32 @ 48kHz."""
    with wave.open(str(wav_path), "rb") as wf:
        ch = wf.getnchannels()
        sr = wf.getframerate()
        sw = wf.getsampwidth()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)

    if sw == 2:
        arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif sw == 3:
        b = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 3)
        a = (b[:, 0].astype(np.int32) | (b[:, 1].astype(np.int32) << 8) | (b[:, 2].astype(np.int32) << 16))
        a = np.where(a >= 0x800000, a - 0x1000000, a)
        arr = a.astype(np.float32) / 8388608.0
    elif sw == 4:
        arr = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        arr = np.frombuffer(raw, dtype=np.uint8).astype(np.float32) / 128.0 - 1.0

    if ch > 1:
        arr = arr.reshape(-1, ch).mean(axis=1)
    if sr != HZ and arr.size > 1:
        new_len = max(1, int(round(arr.size * HZ / sr)))
        arr = np.interp(np.linspace(0.0, 1.0, new_len), np.linspace(0.0, 1.0, arr.size), arr).astype(np.float32)
    return arr


def render_earshot_prompt(prompt: str, cache_dir: Path) -> np.ndarray | None:
    key = hashlib.sha1(prompt.encode("utf-8")).hexdigest()[:12]
    wav_path = cache_dir / f"{key}.wav"
    if not wav_path.exists():
        res = subprocess.run(
            ["earshot", "make", prompt, "-o", str(wav_path)],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0 or not wav_path.exists():
            return None
    try:
        arr = read_wav_mono_48k(wav_path)
        peak = float(np.max(np.abs(arr))) if arr.size else 0.0
        if peak > 1e-4:
            arr = arr / max(1.0, peak)
        return arr
    except Exception:
        return None


def add_music_bed(out: np.ndarray, music: str) -> None:
    if music == "none" or out.size == 0:
        return
    chords = [
        (220.0, 277.18, 329.63),
        (196.0, 246.94, 293.66),
        (174.61, 220.0, 261.63),
        (196.0, 246.94, 329.63),
    ]
    total_s = out.size / HZ
    fade_out = max(0.5, min(1.5, total_s / 10.0))
    t = np.arange(out.size, dtype=np.float32) / HZ
    ci = (np.floor(t / 4.0).astype(np.int32)) % len(chords)
    ct = np.mod(t, 4.0)
    env = np.minimum(1.0, ct / 0.6) * np.minimum(1.0, (4.0 - ct) / 0.6) * 0.75 + 0.25

    bed = np.zeros_like(t)
    for idx, (f1, f2, f3) in enumerate(chords):
        mask = ci == idx
        if not np.any(mask):
            continue
        tm = t[mask]
        val = (
            np.sin(2 * math.pi * f1 * tm) + 0.25 * np.sin(2 * math.pi * f1 * 2.003 * tm)
            + np.sin(2 * math.pi * f2 * tm) + 0.25 * np.sin(2 * math.pi * f2 * 2.003 * tm)
            + np.sin(2 * math.pi * f3 * tm) + 0.25 * np.sin(2 * math.pi * f3 * 2.003 * tm)
        )
        bed[mask] = val * env[mask] / 4.0

    if music == "pulse":
        bed *= 0.65 + 0.35 * np.maximum(0.0, np.cos(2 * math.pi * 2.0 * t))
    fade = np.minimum(1.0, t / 0.8) * np.minimum(1.0, (total_s - t) / fade_out)
    out += 0.022 * bed * fade


def write_wav_16(path: Path, samples: np.ndarray) -> None:
    clipped = np.tanh(samples)
    pcm = np.clip(np.round(clipped * 32767.0), -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(HZ)
        wf.writeframes(pcm.tobytes())


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize fx.wav using earshot with sound.mjs fallback")
    parser.add_argument("slug")
    parser.add_argument("--root", default=".")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    out_dir = root / "out" / args.slug
    info_path = out_dir / "info.json"
    info = json.loads(info_path.read_text(encoding="utf-8"))

    if not shutil.which("earshot"):
        print("[WARN] earshot CLI not found — falling back to scripts/sound.mjs")
        subprocess.run(["node", str(root / "scripts" / "sound.mjs"), args.slug], check=True)
        return

    n = max(1, int(round((float(info["frames"]) / 60.0) * HZ)))
    mix = np.zeros(n, dtype=np.float32)
    cache_dir = out_dir / "_earshot_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)

    rendered = 0
    fallback_events = []
    for ev in info.get("sounds", []):
        if not isinstance(ev, list) or len(ev) < 2:
            continue
        sec = float(ev[0])
        kind = str(ev[1]).strip()
        gain = float(ev[2]) if len(ev) >= 3 else 0.22
        prompt = TYPE_TO_PROMPT.get(kind, kind)
        buf = render_earshot_prompt(prompt, cache_dir)
        if buf is None or buf.size == 0:
            fallback_events.append(ev)
            continue
        at = int(round(sec * HZ))
        if at >= n or at + buf.size <= 0:
            continue
        src_start = max(0, -at)
        dst_start = max(0, at)
        copy_len = min(buf.size - src_start, n - dst_start)
        if copy_len > 0:
            mix[dst_start : dst_start + copy_len] += buf[src_start : src_start + copy_len] * gain
            rendered += 1

    if rendered == 0 and info.get("sounds"):
        print("[WARN] earshot produced 0 SFX — falling back to scripts/sound.mjs")
        subprocess.run(["node", str(root / "scripts" / "sound.mjs"), args.slug], check=True)
        return

    add_music_bed(mix, str(info.get("music", "pad")))
    fx_path = out_dir / "fx.wav"
    write_wav_16(fx_path, mix)
    print(f"EARSHOT SOUND: {rendered} effects rendered ({len(fallback_events)} skipped), music={info.get('music', 'pad')} -> {fx_path}")


if __name__ == "__main__":
    main()
