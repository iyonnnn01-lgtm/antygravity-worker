#!/usr/bin/env python3
"""Download and extract technical + visual DNA from one reference video."""

from __future__ import annotations

import argparse
import colorsys
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw


def run_cmd(cmd: list[str], check: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, check=check)


def extract_metadata(url: str) -> dict:
    cmd = ["yt-dlp", "--no-playlist", "--dump-single-json", "--skip-download", url]
    res = run_cmd(cmd)
    if res.returncode != 0:
        return {"error": (res.stderr or res.stdout)[-400:].strip()}
    try:
        info = json.loads(res.stdout)
        return {
            "id": info.get("id", ""),
            "title": info.get("title", ""),
            "uploader": info.get("uploader", "") or info.get("channel", ""),
            "duration_meta": info.get("duration"),
            "view_count": info.get("view_count"),
            "width_meta": info.get("width"),
            "height_meta": info.get("height"),
            "fps_meta": info.get("fps"),
            "description": (info.get("description") or "")[:300],
            "has_subtitles": bool(info.get("subtitles") or info.get("automatic_captions")),
        }
    except Exception as exc:
        return {"error": str(exc)}


def download_video(url: str, out_dir: Path) -> Path | None:
    tmpl = str(out_dir / "ref.%(ext)s")
    # Try best mp4 up to 1080p for balanced quality/speed; fallback to best
    for fmt in [
        "bestvideo[height<=1920][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "best",
    ]:
        cmd = [
            "yt-dlp",
            "--no-playlist",
            "-f",
            fmt,
            "--merge-output-format",
            "mp4",
            "-o",
            tmpl,
            url,
        ]
        res = run_cmd(cmd)
        files = sorted(out_dir.glob("ref.*"))
        if res.returncode == 0 and files:
            return files[0]
    return None


def make_contact_sheet_and_stats(video_path: Path, duration: float, is_portrait: bool, out_png: Path) -> dict:
    cols, rows = (3, 2) if is_portrait else (2, 3)
    tile_w, tile_h = (216, 384) if is_portrait else (384, 216)
    pad = 8
    header = 24
    sheet = Image.new(
        "RGB",
        (pad + cols * (tile_w + pad), header + pad + rows * (tile_h + pad)),
        (10, 14, 24),
    )
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 5), f"{video_path.name}  ({duration:.1f}s)", fill=(203, 213, 225))

    brightness_vals: list[float] = []
    saturation_vals: list[float] = []
    palette_hex: list[str] = []
    tmp_frame = out_png.parent / "_tmp_tile.png"

    total = cols * rows
    for idx in range(total):
        t = duration * (idx + 0.5) / total
        cmd = [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-ss",
            f"{max(0.0, t):.3f}",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-vf",
            f"scale={tile_w}:{tile_h}:force_original_aspect_ratio=decrease,pad={tile_w}:{tile_h}:(ow-iw)/2:(oh-ih)/2:black",
            str(tmp_frame),
        ]
        res = run_cmd(cmd)
        if res.returncode != 0 or not tmp_frame.exists():
            continue
        img = Image.open(tmp_frame).convert("RGB")
        r = idx // cols
        c = idx % cols
        x = pad + c * (tile_w + pad)
        y = header + pad + r * (tile_h + pad)
        sheet.paste(img, (x, y))
        draw.rectangle([x, y, x + 58, y + 18], fill=(0, 0, 0))
        draw.text((x + 4, y + 3), f"{t:.1f}s", fill=(255, 255, 255))

        small = img.resize((32, 32))
        px = list(small.getdata())
        b_sum = s_sum = 0.0
        best_rgb = (128, 128, 128)
        best_score = -1.0
        for rr, gg, bb in px:
            h, s, v = colorsys.rgb_to_hsv(rr / 255.0, gg / 255.0, bb / 255.0)
            b_sum += v
            s_sum += s
            score = s * 0.75 + v * 0.25
            if 0.2 <= v <= 0.96 and score > best_score:
                best_score = score
                best_rgb = (rr, gg, bb)
        brightness_vals.append(b_sum / len(px))
        saturation_vals.append(s_sum / len(px))
        palette_hex.append(f"#{best_rgb[0]:02x}{best_rgb[1]:02x}{best_rgb[2]:02x}")

    if tmp_frame.exists():
        tmp_frame.unlink()

    sheet.save(out_png)
    return {
        "avg_brightness": round(sum(brightness_vals) / max(1, len(brightness_vals)), 3),
        "avg_saturation": round(sum(saturation_vals) / max(1, len(saturation_vals)), 3),
        "sample_accents": palette_hex,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze a single reference video URL or local video file.")
    parser.add_argument("--url", default="")
    parser.add_argument("--local-file", default="")
    parser.add_argument("--index", type=int, required=True)
    parser.add_argument("--vid", default="vid")
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--run-rea-video", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    is_local = bool(args.local_file)
    if is_local:
        local_path = Path(args.local_file)
        result: dict = {
            "index": args.index,
            "id": args.vid,
            "url": str(local_path),
            "status": "ok",
            "meta": {"id": args.vid, "title": local_path.name, "uploader": "local-upload"},
        }
        video_path = local_path if local_path.exists() else None
    else:
        meta = extract_metadata(args.url)
        result = {
            "index": args.index,
            "id": args.vid,
            "url": args.url,
            "status": "ok",
            "meta": meta,
        }
        video_path = download_video(args.url, out_dir)

    if video_path is None:
        result["status"] = "missing_local_file" if is_local else "download_failed"
        (out_dir / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(f"[{args.vid}] video unavailable ({result['status']})")
        return

    # 1. Exact resolution & FPS via probe_spec.py
    spec_path = out_dir / "spec.json"
    probe_res = run_cmd([sys.executable, "scripts/probe_spec.py", str(video_path), "-o", str(spec_path)])
    if probe_res.returncode != 0 or not spec_path.exists():
        result["status"] = "probe_failed"
        result["error"] = probe_res.stderr[-400:]
        (out_dir / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        return
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    result["spec"] = spec

    # 2. Scene cuts & dominant colors via build_shots.py
    shots_path = out_dir / "shots.json"
    run_cmd([sys.executable, "scripts/build_shots.py", "--spec", str(spec_path), "--video", str(video_path), "-o", str(shots_path)])
    if shots_path.exists():
        shots = json.loads(shots_path.read_text(encoding="utf-8"))
        dur = max(0.5, float(spec["duration"]))
        result["shots"] = {
            "source_method": shots.get("source_method"),
            "shot_count": shots.get("shot_count"),
            "cuts": shots.get("cuts", []),
            "avg_shot_duration": round(dur / max(1, int(shots.get("shot_count", 1))), 3),
            "cuts_per_min": round(len(shots.get("cuts", [])) / (dur / 60.0), 2),
            "accent_colors": [s.get("accentColor") for s in shots.get("shots", []) if s.get("accentColor")],
        }

    # 3. Contact sheet & brightness/saturation stats
    sheet_path = out_dir / "sheet.png"
    result["visual_stats"] = make_contact_sheet_and_stats(
        video_path,
        float(spec["duration"]),
        spec.get("orientation") == "portrait",
        sheet_path,
    )

    # 4. Optional rea-video breakdown (only summary kept to stay lean)
    if args.run_rea_video:
        rea_dir = out_dir / "rea-video"
        run_cmd(["rea-video", "decompose", str(video_path), "-o", str(rea_dir)])
        bd = rea_dir / "breakdown.json"
        if bd.exists():
            try:
                bdata = json.loads(bd.read_text(encoding="utf-8"))
                result["rea_summary"] = {
                    "shot_count": len(bdata.get("shots", [])),
                    "kinds": [s.get("kind") or s.get("label") for s in bdata.get("shots", [])[:15]],
                }
            except Exception:
                pass

    # Clean temporary downloaded video file (never delete committed local files)
    if not is_local:
        try:
            video_path.unlink()
        except OSError:
            pass

    (out_dir / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"[{args.vid}] OK: {spec['width']}x{spec['height']} @ {spec['fps_str']} fps, {spec['duration']}s")


if __name__ == "__main__":
    main()
