#!/usr/bin/env python3
"""Probe a reference video with ffprobe and write a deterministic render spec.json."""

from __future__ import annotations

import argparse
import json
import math
import subprocess
from fractions import Fraction
from pathlib import Path


def parse_fps(raw: str | None) -> Fraction:
    if not raw or raw in {"0/0", "0"}:
        return Fraction(30, 1)
    try:
        frac = Fraction(raw)
        if frac <= 0:
            return Fraction(30, 1)
        return frac
    except Exception:
        return Fraction(30, 1)


def make_even(value: int) -> int:
    value = max(2, int(round(value)))
    return value if value % 2 == 0 else value - 1


def probe_video(path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract resolution & FPS spec from a reference video.")
    parser.add_argument("video", help="Path to reference video file")
    parser.add_argument("-o", "--output", default="output/spec.json", help="Output spec JSON path")
    parser.add_argument("--scale", type=float, default=1.0, help="Resolution multiplier (1.0 = exact source)")
    parser.add_argument("--max-duration", type=float, default=0.0, help="Optional max duration in seconds (0 = full)")
    args = parser.parse_args()

    video_path = Path(args.video)
    data = probe_video(video_path)

    streams = data.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    if v_stream is None:
        raise RuntimeError(f"No video stream found in {video_path}")

    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    src_width = int(v_stream["width"])
    src_height = int(v_stream["height"])

    # Prefer avg_frame_rate when valid and close to real cadence, fallback to r_frame_rate
    r_fps = parse_fps(v_stream.get("r_frame_rate"))
    avg_fps = parse_fps(v_stream.get("avg_frame_rate"))
    fps_frac = avg_fps if v_stream.get("avg_frame_rate") not in {None, "0/0", "0"} and 1 <= float(avg_fps) <= 240 else r_fps
    if float(fps_frac) < 1 or float(fps_frac) > 240:
        fps_frac = Fraction(30, 1)

    # Simplify rational FPS for ffmpeg compatibility
    fps_num = fps_frac.numerator
    fps_den = fps_frac.denominator
    fps_str = f"{fps_num}/{fps_den}" if fps_den != 1 else f"{fps_num}"
    fps_float = float(fps_frac)

    raw_duration = (
        v_stream.get("duration")
        or data.get("format", {}).get("duration")
        or "3.0"
    )
    src_duration = max(0.5, float(raw_duration))
    duration = src_duration
    if args.max_duration and args.max_duration > 0:
        duration = min(src_duration, args.max_duration)

    out_width = make_even(src_width * args.scale)
    out_height = make_even(src_height * args.scale)
    total_frames = max(1, int(math.ceil(duration * fps_float)))

    spec = {
        "source_file": str(video_path),
        "source_width": src_width,
        "source_height": src_height,
        "source_duration": round(src_duration, 4),
        "width": out_width,
        "height": out_height,
        "scale": args.scale,
        "aspect_ratio": round(out_width / out_height, 6),
        "orientation": "portrait" if out_height > out_width else ("square" if out_height == out_width else "landscape"),
        "fps_num": fps_num,
        "fps_den": fps_den,
        "fps_str": fps_str,
        "fps": round(fps_float, 6),
        "duration": round(duration, 4),
        "total_frames": total_frames,
        "has_audio": a_stream is not None,
        "audio_sample_rate": int(a_stream["sample_rate"]) if a_stream and a_stream.get("sample_rate") else 44100,
    }

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(spec, indent=2), encoding="utf-8")
    print(json.dumps(spec, indent=2))


if __name__ == "__main__":
    main()
