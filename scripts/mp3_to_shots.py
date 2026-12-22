#!/usr/bin/env python3
"""Scaffold spec.json & multi-shot shots.json from a Whisper transcript.json."""

from __future__ import annotations

import argparse
import json
import math
from fractions import Fraction
from pathlib import Path

CAMERA_CYCLE = [
    "dolly-in",
    "orbit-right",
    "push-low",
    "orbit-left",
    "crane-up",
    "pull-back",
]
SUBJECT_CYCLE = [
    "knot",
    "icosahedron",
    "rings",
    "pillars",
    "sphere-grid",
]
TRANSITION_CYCLE = [
    "cut",
    "flash-soft",
    "zoom-punch",
    "fade",
]
ACCENT_CYCLE = [
    "#22d3ee",
    "#f59e0b",
    "#10b981",
    "#f472b6",
    "#818cf8",
]


def make_even(n: int) -> int:
    n = max(2, int(round(n)))
    return n if n % 2 == 0 else n - 1


def extract_headline(text: str, max_words: int = 5) -> str:
    clean = " ".join(text.replace("\n", " ").split())
    words = clean.split(" ")
    if len(words) <= max_words:
        return clean
    return " ".join(words[:max_words]).rstrip(",.;:!?")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate spec.json & shots.json scaffold from transcript.json.")
    parser.add_argument("transcript", help="Path to output/transcript.json")
    parser.add_argument("--width", type=int, default=1080)
    parser.add_argument("--height", type=int, default=1920)
    parser.add_argument("--fps", default="30", help="Numeric or rational FPS (e.g. 30, 60, 30000/1001)")
    parser.add_argument("--max-duration", type=float, default=0.0)
    parser.add_argument("--out-dir", default="output")
    parser.add_argument("--reference-spec", default="", help="Optional spec.json from a reference video to copy resolution & FPS")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    transcript = json.loads(Path(args.transcript).read_text(encoding="utf-8"))
    duration = float(transcript["duration"])
    if args.max_duration and args.max_duration > 0:
        duration = min(duration, args.max_duration)

    width, height = make_even(args.width), make_even(args.height)
    fps_frac = Fraction(args.fps)
    if args.reference_spec and Path(args.reference_spec).exists():
        ref = json.loads(Path(args.reference_spec).read_text(encoding="utf-8"))
        width = make_even(int(ref["width"]))
        height = make_even(int(ref["height"]))
        fps_frac = Fraction(int(ref["fps_num"]), int(ref["fps_den"]))

    fps_float = float(fps_frac)
    fps_str = f"{fps_frac.numerator}/{fps_frac.denominator}" if fps_frac.denominator != 1 else f"{fps_frac.numerator}"
    total_frames = max(1, int(math.ceil(duration * fps_float)))

    spec = {
        "source_file": transcript.get("source_audio", ""),
        "source_width": width,
        "source_height": height,
        "source_duration": round(duration, 4),
        "width": width,
        "height": height,
        "scale": 1.0,
        "aspect_ratio": round(width / height, 6),
        "orientation": "portrait" if height > width else ("square" if height == width else "landscape"),
        "fps_num": fps_frac.numerator,
        "fps_den": fps_frac.denominator,
        "fps_str": fps_str,
        "fps": round(fps_float, 6),
        "duration": round(duration, 4),
        "total_frames": total_frames,
        "has_audio": True,
        "audio_sample_rate": 44100,
    }
    (out_dir / "spec.json").write_text(json.dumps(spec, indent=2), encoding="utf-8")

    # Group Whisper segments into clean shots (target ~2.5s–6s per shot)
    raw_segments = [s for s in transcript.get("segments", []) if float(s["start"]) < duration]
    shots: list[dict] = []

    if raw_segments:
        cursor = 0.0
        for idx, seg in enumerate(raw_segments):
            st = max(cursor, float(seg["start"]))
            en = min(duration, float(seg["end"]))
            if en - st < 0.4:
                continue
            shots.append(
                {
                    "id": f"shot_{len(shots) + 1:02d}",
                    "start": round(cursor if len(shots) == 0 else st, 3),
                    "end": round(en, 3),
                    "duration": round(en - (cursor if len(shots) == 0 else st), 3),
                    "camera": CAMERA_CYCLE[len(shots) % len(CAMERA_CYCLE)],
                    "subject": SUBJECT_CYCLE[len(shots) % len(SUBJECT_CYCLE)],
                    "transition": "cut" if len(shots) == 0 else TRANSITION_CYCLE[len(shots) % len(TRANSITION_CYCLE)],
                    "accentColor": ACCENT_CYCLE[len(shots) % len(ACCENT_CYCLE)],
                    "headline": extract_headline(seg["text"]),
                    "subline": "",
                    "spokenText": seg["text"],
                }
            )
            cursor = en
        if shots:
            shots[-1]["end"] = round(duration, 3)
            shots[-1]["duration"] = round(duration - shots[-1]["start"], 3)

    if not shots:
        shots.append(
            {
                "id": "shot_01",
                "start": 0.0,
                "end": round(duration, 3),
                "duration": round(duration, 3),
                "camera": "dolly-in",
                "subject": "knot",
                "transition": "cut",
                "accentColor": "#22d3ee",
                "headline": "Antygravity Worker",
                "subline": "",
                "spokenText": "",
            }
        )

    shots_payload = {
        "source_method": "whisper-transcript",
        "duration": round(duration, 4),
        "width": width,
        "height": height,
        "fps_str": fps_str,
        "shot_count": len(shots),
        "cuts": [s["start"] for s in shots[1:]],
        "shots": shots,
    }
    (out_dir / "shots.json").write_text(json.dumps(shots_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Generated spec.json ({width}x{height} @ {fps_str}fps, {total_frames} frames) and {len(shots)} shots.")


if __name__ == "__main__":
    main()
