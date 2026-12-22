#!/usr/bin/env python3
"""Build a multi-shot timeline JSON (shots.json) from spec.json + reference video / rea-video breakdown."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

from PIL import Image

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


def detect_scene_cuts(video_path: Path, duration: float, threshold: float = 0.28) -> list[float]:
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-i",
        str(video_path),
        "-vf",
        f"select='gt(scene,{threshold})',showinfo",
        "-vsync",
        "vfr",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    cuts: list[float] = []
    for match in re.finditer(r"pts_time:([0-9]+(?:\.[0-9]+)?)", res.stderr):
        t = float(match.group(1))
        if 0.35 < t < duration - 0.35:
            if not cuts or (t - cuts[-1]) >= 0.45:
                cuts.append(round(t, 3))
    return cuts


def load_cuts_from_rea_video(breakdown_path: Path, duration: float) -> tuple[list[dict], list[float]]:
    if not breakdown_path.exists():
        return [], []
    try:
        data = json.loads(breakdown_path.read_text(encoding="utf-8"))
        raw_shots = data.get("shots", [])
        cuts: list[float] = []
        meta: list[dict] = []
        for s in raw_shots:
            start = float(s.get("start", s.get("start_time", 0.0)))
            end = float(s.get("end", s.get("end_time", duration)))
            if start > 0.2 and start < duration - 0.2:
                cuts.append(round(start, 3))
            meta.append(
                {
                    "start": start,
                    "end": end,
                    "label": str(s.get("label", s.get("kind", ""))),
                    "description": str(s.get("description", "")),
                }
            )
        return meta, sorted(set(cuts))
    except Exception:
        return [], []


def sample_dominant_hex(video_path: Path, time_sec: float, tmp_png: Path) -> str | None:
    cmd = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{max(0.0, time_sec):.3f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-vf",
        "scale=48:48",
        str(tmp_png),
    ]
    res = subprocess.run(cmd, capture_output=True)
    if res.returncode != 0 or not tmp_png.exists():
        return None
    try:
        img = Image.open(tmp_png).convert("RGB")
        # Pick the most saturated bright-ish representative color for accent extraction
        pixels = list(img.getdata())
        best = None
        best_score = -1.0
        for r, g, b in pixels:
            mx = max(r, g, b)
            mn = min(r, g, b)
            sat = (mx - mn) / max(1, mx)
            val = mx / 255.0
            score = sat * 0.75 + val * 0.25
            if 0.22 <= val <= 0.96 and score > best_score:
                best_score = score
                best = (r, g, b)
        if best is None:
            r = sum(p[0] for p in pixels) // len(pixels)
            g = sum(p[1] for p in pixels) // len(pixels)
            b = sum(p[2] for p in pixels) // len(pixels)
            best = (r, g, b)
        return f"#{best[0]:02x}{best[1]:02x}{best[2]:02x}"
    except Exception:
        return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Build multi-shot shots.json from reference video.")
    parser.add_argument("--spec", default="output/spec.json", help="Path to spec.json")
    parser.add_argument("--video", default="output/ref_input.mp4", help="Path to reference video")
    parser.add_argument("--rea-breakdown", default="output/rea-video/breakdown.json", help="Optional rea-video breakdown.json")
    parser.add_argument("--override", default="", help="Optional manual shots.json override")
    parser.add_argument("--scene-threshold", type=float, default=0.28, help="ffmpeg scene cut threshold")
    parser.add_argument("-o", "--output", default="output/shots.json", help="Output shots JSON path")
    args = parser.parse_args()

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    if args.override and Path(args.override).exists():
        data = json.loads(Path(args.override).read_text(encoding="utf-8"))
        out_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        print(f"Using manual shots override: {args.override}")
        return

    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    duration = float(spec["duration"])
    video_path = Path(args.video)

    rea_meta, cuts = load_cuts_from_rea_video(Path(args.rea_breakdown), duration)
    source_method = "rea-video"
    if not cuts and video_path.exists():
        cuts = detect_scene_cuts(video_path, duration, args.scene_threshold)
        source_method = "ffmpeg-scene-detect"

    # If the reference is a single continuous shot >= 2.2s, split into rhythmic beats so camera/subject still progress
    if not cuts and duration >= 2.2:
        step = max(1.5, min(3.0, duration / max(2, round(duration / 2.2))))
        t = step
        while t < duration - 0.5:
            cuts.append(round(t, 3))
            t += step
        source_method = "auto-beat-split"

    boundaries = [0.0] + [c for c in cuts if 0.0 < c < duration] + [duration]
    boundaries = sorted(set(round(b, 3) for b in boundaries))

    tmp_png = out_path.parent / "_tmp_sample.png"
    shots: list[dict] = []
    for idx in range(len(boundaries) - 1):
        start = boundaries[idx]
        end = boundaries[idx + 1]
        if end - start < 0.15:
            continue
        mid = (start + end) / 2.0
        accent = sample_dominant_hex(video_path, mid, tmp_png) if video_path.exists() else None
        meta_match = next(
            (m for m in rea_meta if m["start"] <= mid <= m["end"]),
            None,
        )
        shots.append(
            {
                "id": f"shot_{idx + 1:02d}",
                "start": start,
                "end": end,
                "duration": round(end - start, 3),
                "camera": CAMERA_CYCLE[idx % len(CAMERA_CYCLE)],
                "subject": SUBJECT_CYCLE[idx % len(SUBJECT_CYCLE)],
                "transition": "cut" if idx == 0 else TRANSITION_CYCLE[idx % len(TRANSITION_CYCLE)],
                "accentColor": accent,
                "sourceLabel": meta_match["label"] if meta_match else "",
                "headline": "",
                "subline": "",
            }
        )

    if tmp_png.exists():
        tmp_png.unlink()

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
                "accentColor": None,
                "sourceLabel": "",
                "headline": "",
                "subline": "",
            }
        )

    payload = {
        "source_method": source_method,
        "duration": round(duration, 4),
        "width": int(spec["width"]),
        "height": int(spec["height"]),
        "fps_str": spec["fps_str"],
        "shot_count": len(shots),
        "cuts": cuts,
        "shots": shots,
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
