#!/usr/bin/env python3
"""Create a side-by-side comparison contact sheet: Reference (left) vs Remake (right)."""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw


def grab_frame(video_path: Path, time_sec: float, out_png: Path, width: int, height: int) -> Image.Image | None:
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
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:black",
        str(out_png),
    ]
    res = subprocess.run(cmd, capture_output=True)
    if res.returncode != 0 or not out_png.exists():
        return None
    return Image.open(out_png).convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate side-by-side reference vs remake contact sheet.")
    parser.add_argument("--ref", default="output/ref_input.mp4")
    parser.add_argument("--remake", default="output/remake.mp4")
    parser.add_argument("--shots", default="output/shots.json")
    parser.add_argument("--spec", default="output/spec.json")
    parser.add_argument("-o", "--output", default="output/compare_sheet.png")
    args = parser.parse_args()

    ref_path = Path(args.ref)
    remake_path = Path(args.remake)
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    duration = float(spec["duration"])

    shots_path = Path(args.shots)
    timestamps: list[tuple[str, float]] = []
    if shots_path.exists():
        shots = json.loads(shots_path.read_text(encoding="utf-8")).get("shots", [])
        for s in shots[:6]:
            mid = (float(s["start"]) + float(s["end"])) / 2.0
            timestamps.append((f"{s['id']} ({mid:.2f}s) {s.get('camera', '')}", mid))
    if not timestamps:
        count = 4
        for i in range(count):
            t = duration * (i + 0.5) / count
            timestamps.append((f"sample {i + 1} ({t:.2f}s)", t))

    is_portrait = int(spec["height"]) > int(spec["width"])
    tile_w, tile_h = (270, 480) if is_portrait else (480, 270)
    header_h = 34
    pad = 12

    sheet_w = pad + tile_w + pad + tile_w + pad
    sheet_h = pad + len(timestamps) * (header_h + tile_h + pad)
    sheet = Image.new("RGB", (sheet_w, sheet_h), (10, 14, 24))
    draw = ImageDraw.Draw(sheet)

    tmp_a = Path(args.output).parent / "_cmp_a.png"
    tmp_b = Path(args.output).parent / "_cmp_b.png"

    y = pad
    for label, t in timestamps:
        draw.text((pad, y + 8), f"REF  |  {label}", fill=(186, 230, 253))
        draw.text((pad + tile_w + pad, y + 8), f"REMAKE  |  {spec['width']}x{spec['height']} @ {spec['fps_str']}fps", fill=(167, 243, 208))

        img_a = grab_frame(ref_path, t, tmp_a, tile_w, tile_h) if ref_path.exists() else None
        img_b = grab_frame(remake_path, t, tmp_b, tile_w, tile_h) if remake_path.exists() else None

        if img_a:
            sheet.paste(img_a, (pad, y + header_h))
        if img_b:
            sheet.paste(img_b, (pad + tile_w + pad, y + header_h))
        y += header_h + tile_h + pad

    for p in (tmp_a, tmp_b):
        if p.exists():
            p.unlink()

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    print(f"Saved comparison sheet: {out_path} ({sheet_w}x{sheet_h})")


if __name__ == "__main__":
    main()
