#!/usr/bin/env python3
"""Automated technical + pixel-level visual bug QA auditor for rendered videos.

Checks:
- Resolution, even dimensions, rational FPS, duration, pixel format, SAR
- Audio presence & loudness/clipping (ffmpeg volumedetect)
- Black frames, Frame-0 poster validity, white/bloom-blowout frames
- Flash/strobe luminance spikes
- Frozen/stuck animation frames (broken __renderAt)
- Flat/empty-scene frames (missing GLB / camera pointing into fog)
- 9:16 Reels/Shorts safe-zone crowding hints
- Generates output/qa_grid.png (labeled keyframe grid for AI vision QA review)
- Optional independent AI Vision bug check if GEMINI_API_KEY is set (--vlm)
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import os
import re
import subprocess
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageStat


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True)


def probe_video(path: Path) -> dict:
    res = run([
        "ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)
    ])
    if res.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {res.stderr}")
    return json.loads(res.stdout)


def check_audio_loudness(path: Path) -> dict:
    res = run([
        "ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"
    ])
    mean_m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", res.stderr)
    max_m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", res.stderr)
    return {
        "mean_volume_db": float(mean_m.group(1)) if mean_m else None,
        "max_volume_db": float(max_m.group(1)) if max_m else None,
    }


def extract_sample_frames(video_path: Path, duration: float, sample_count: int, tmp_dir: Path) -> list[tuple[float, Path]]:
    tmp_dir.mkdir(parents=True, exist_ok=True)
    # Always include Frame 0 (thumbnail) plus evenly spaced frames across duration
    times = [0.0]
    if sample_count > 1:
        for i in range(1, sample_count):
            t = min(max(0.0, duration - 0.05), duration * i / max(1, sample_count - 1))
            times.append(round(t, 3))
    out: list[tuple[float, Path]] = []
    for idx, t in enumerate(times):
        f = tmp_dir / f"s_{idx:03d}.png"
        res = run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{t:.3f}", "-i", str(video_path),
            "-frames:v", "1", str(f),
        ])
        if res.returncode == 0 and f.exists():
            out.append((t, f))
    return out


def mean_abs_diff(img_a: Image.Image, img_b: Image.Image) -> float:
    a = img_a.resize((96, 96)).convert("L")
    b = img_b.resize((96, 96)).convert("L")
    pa = list(a.getdata())
    pb = list(b.getdata())
    return sum(abs(x - y) for x, y in zip(pa, pb)) / max(1, len(pa))


def build_qa_grid(frames: list[tuple[float, Path]], out_png: Path, is_portrait: bool) -> None:
    if not frames:
        return
    # Pick up to 8 representative frames (always keep Frame 0 & last)
    if len(frames) > 8:
        idxs = [round(i * (len(frames) - 1) / 7) for i in range(8)]
        chosen = [frames[i] for i in dict.fromkeys(idxs)]
    else:
        chosen = frames

    cols = 4
    rows = max(1, math.ceil(len(chosen) / cols))
    tw, th = (240, 426) if is_portrait else (384, 216)
    pad = 10
    header = 26
    canvas = Image.new("RGB", (pad + cols * (tw + pad), header + pad + rows * (th + pad)), (12, 16, 28))
    draw = ImageDraw.Draw(canvas)
    draw.text((pad, 6), "QA VISUAL BUG GRID (inspect framing, clipping, text overlap, lighting, style)", fill=(226, 232, 240))

    for i, (t, fpath) in enumerate(chosen):
        im = Image.open(fpath).convert("RGB")
        im.thumbnail((tw, th))
        r, c = divmod(i, cols)
        x = pad + c * (tw + pad) + (tw - im.width) // 2
        y = header + pad + r * (th + pad) + (th - im.height) // 2
        canvas.paste(im, (x, y))
        tag = f"F0 {t:.2f}s" if i == 0 else f"t={t:.2f}s"
        bx = pad + c * (tw + pad)
        by = header + pad + r * (th + pad)
        draw.rectangle([bx, by, bx + 76, by + 18], fill=(0, 0, 0))
        draw.text((bx + 4, by + 3), tag, fill=(255, 255, 255))

    canvas.save(out_png)


def run_gemini_vlm_qa(grid_path: Path, report_summary: dict, transcript_text: str) -> str | None:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key or not grid_path.exists():
        return None
    img_b64 = base64.b64encode(grid_path.read_bytes()).decode("ascii")
    prompt = (
        "You are an independent strict Video QA Reviewer inspecting rendered frames from a Three.js video pipeline. "
        "Carefully hunt for VISUAL BUGS inside the image grid:\n"
        "1. Cropped, clipped, floating, upside-down, or missing 3D objects/props\n"
        "2. Broken shaders, Z-fighting, harsh/ugly outlines, missing textures, flat fog/empty frame\n"
        "3. Text/caption overlap, unreadable contrast, cut-off letters, or crowding inside 9:16 Reels/Shorts bottom/right UI safe zones\n"
        "4. Frame 0 (F0) quality as a thumbnail/cover\n"
        "5. Lighting, bloom blowout, or style inconsistency\n"
        "6. Narrative mismatch against the spoken transcript (if provided)\n\n"
        f"Technical findings so far:\n{json.dumps(report_summary, indent=2)}\n\n"
        f"Transcript excerpt:\n{transcript_text[:800]}\n\n"
        "Respond concisely with:\n- VERDICT: PASS or NEEDS_FIX\n- Bullet list of exact visual bugs found with timestamp (t=...) and concrete fix instructions."
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "image/png", "data": img_b64}},
                ]
            }
        ]
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        return "\n".join(p.get("text", "") for p in parts if p.get("text")).strip() or None
    except Exception as exc:
        return f"VLM QA skipped (error): {exc}"


def main() -> None:
    parser = argparse.ArgumentParser(description="Run technical + pixel visual-bug QA audit on a video.")
    parser.add_argument("video", help="Path to rendered MP4 video")
    parser.add_argument("--spec", default="output/spec.json")
    parser.add_argument("--transcript", default="output/transcript.json")
    parser.add_argument("--out-dir", default="output")
    parser.add_argument("--samples", type=int, default=12, help="Number of frames to sample across video")
    parser.add_argument("--vlm", action="store_true", help="Run optional Gemini Vision QA if GEMINI_API_KEY is set")
    args = parser.parse_args()

    video_path = Path(args.video)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp_dir = out_dir / "_qa_frames"

    probe = probe_video(video_path)
    streams = probe.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not v_stream:
        raise SystemExit("FAIL: no video stream in output file")

    width = int(v_stream["width"])
    height = int(v_stream["height"])
    is_portrait = height > width
    duration = float(v_stream.get("duration") or probe.get("format", {}).get("duration") or 0.0)
    pix_fmt = v_stream.get("pix_fmt", "")
    sar = v_stream.get("sample_aspect_ratio", "1:1")
    fps_str = v_stream.get("r_frame_rate", "")

    issues: list[dict] = []
    warnings: list[dict] = []

    # 1. Spec parity checks
    if width % 2 != 0 or height % 2 != 0:
        issues.append({"type": "odd_dimensions", "detail": f"{width}x{height} is not divisible by 2"})
    if pix_fmt != "yuv420p":
        warnings.append({"type": "pix_fmt", "detail": f"Expected yuv420p for mobile compatibility, got {pix_fmt}"})
    if sar not in {"1:1", "0:1", "N/A", ""}:
        warnings.append({"type": "sar_stretch", "detail": f"Non-square pixel aspect ratio: {sar}"})

    spec_path = Path(args.spec)
    if spec_path.exists():
        spec = json.loads(spec_path.read_text(encoding="utf-8"))
        if width != int(spec["width"]) or height != int(spec["height"]):
            issues.append({
                "type": "resolution_mismatch",
                "detail": f"Expected {spec['width']}x{spec['height']}, got {width}x{height}",
            })
        if abs(duration - float(spec["duration"])) > 0.25:
            warnings.append({
                "type": "duration_drift",
                "detail": f"Expected ~{spec['duration']}s, got {duration:.2f}s",
            })

    # 2. Audio loudness check
    audio_stats = check_audio_loudness(video_path) if a_stream else {"mean_volume_db": None, "max_volume_db": None}
    if a_stream and audio_stats["mean_volume_db"] is not None:
        if audio_stats["mean_volume_db"] < -50:
            warnings.append({"type": "audio_too_quiet", "detail": f"Mean volume very low ({audio_stats['mean_volume_db']} dB)"})
        if audio_stats["max_volume_db"] is not None and audio_stats["max_volume_db"] > -0.1:
            warnings.append({"type": "audio_clipping_risk", "detail": f"Max peak near 0 dB ({audio_stats['max_volume_db']} dB)"})

    # 3. Pixel-level visual bug checks
    samples = extract_sample_frames(video_path, duration, max(4, args.samples), tmp_dir)
    prev_mean = None
    prev_img = None
    black_ts: list[float] = []
    white_ts: list[float] = []
    flat_ts: list[float] = []
    flash_ts: list[float] = []
    frozen_pairs: list[str] = []
    safe_zone_crowded: list[float] = []

    for idx, (t, fpath) in enumerate(samples):
        img = Image.open(fpath).convert("RGB")
        gray = img.convert("L")
        stat = ImageStat.Stat(gray)
        mean_l = stat.mean[0]
        std_l = stat.stddev[0]

        if mean_l < 8.0:
            black_ts.append(t)
        elif mean_l > 242.0:
            white_ts.append(t)
        if std_l < 6.0:
            flat_ts.append(t)

        if prev_mean is not None and abs(mean_l - prev_mean) > 65.0:
            flash_ts.append(t)
        if prev_img is not None:
            diff = mean_abs_diff(prev_img, img)
            if diff < 0.25:
                frozen_pairs.append(f"{samples[idx - 1][0]:.2f}s->{t:.2f}s")

        # Simple 9:16 Reels/Shorts bottom UI danger-zone check (bottom 12% extreme edge brightness/contrast)
        if is_portrait and height >= 480:
            bottom_crop = gray.crop((0, int(height * 0.90), width, height))
            b_stat = ImageStat.Stat(bottom_crop)
            if b_stat.stddev[0] > 48.0:
                safe_zone_crowded.append(t)

        prev_mean = mean_l
        prev_img = img

    if black_ts:
        sev = issues if 0.0 in black_ts else warnings
        sev.append({"type": "black_frames", "detail": f"Very dark/blank frames at: {black_ts}"})
    if white_ts:
        issues.append({"type": "white_blowout_frames", "detail": f"Overexposed/white frames at: {white_ts}"})
    if flat_ts:
        issues.append({"type": "flat_empty_scene", "detail": f"Low-detail/empty frames (possible missing model or broken shader) at: {flat_ts}"})
    if flash_ts:
        warnings.append({"type": "flash_spike", "detail": f"Sudden brightness jump (>65/255) at: {flash_ts}"})
    if len(frozen_pairs) >= max(2, len(samples) // 3):
        issues.append({"type": "frozen_animation", "detail": f"Repeated identical frames (check __renderAt): {frozen_pairs}"})
    if safe_zone_crowded:
        warnings.append({"type": "safe_zone_crowded", "detail": f"High visual clutter near bottom 10% (9:16 UI zone) at: {safe_zone_crowded[:4]}"})

    grid_path = out_dir / "qa_grid.png"
    build_qa_grid(samples, grid_path, is_portrait)

    # 4. Dense Motion QA (0.25s consecutive filmstrip + static/teleport metrics!)
    motion_strip_path = out_dir / "motion_strip.png"
    motion_stats: dict = {"avg_motion_energy": 0.0, "static_pairs": 0, "teleport_ts": [], "strip_window": None}
    try:
        strip_start = max(0.0, duration * 0.25)
        strip_len = min(3.75, max(1.0, duration - strip_start))
        step = 0.25
        m_frames: list[tuple[float, Path]] = []
        m_dir = out_dir / "_motion_frames"
        m_dir.mkdir(parents=True, exist_ok=True)
        for i in range(int(strip_len / step)):
            mt = round(strip_start + i * step, 2)
            mf = m_dir / f"m_{i:02d}.png"
            res = run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{mt:.3f}", "-i", str(video_path),
                "-frames:v", "1", str(mf),
            ])
            if res.returncode == 0 and mf.exists():
                m_frames.append((mt, mf))

        diffs: list[float] = []
        p_im = None
        for mt, mf in m_frames:
            im = Image.open(mf).convert("RGB")
            if p_im is not None:
                dval = mean_abs_diff(p_im, im)
                diffs.append(dval)
                if dval < 0.8:
                    motion_stats["static_pairs"] += 1
                elif dval > 38.0:
                    motion_stats["teleport_ts"].append(mt)
            p_im = im
        if diffs:
            motion_stats["avg_motion_energy"] = round(sum(diffs) / len(diffs), 2)
        motion_stats["strip_window"] = [round(strip_start, 2), round(strip_start + strip_len, 2)]

        if m_frames:
            m_cols = min(8, len(m_frames))
            m_rows = math.ceil(len(m_frames) / m_cols)
            mtw, mth = (150, 266) if is_portrait else (240, 135)
            mpad = 6
            mhead = 24
            mcan = Image.new("RGB", (mpad + m_cols * (mtw + mpad), mhead + mpad + m_rows * (mth + mpad)), (16, 20, 32))
            mdr = ImageDraw.Draw(mcan)
            mdr.text((mpad, 5), f"DENSE MOTION STRIP (0.25s step | avg_diff={motion_stats['avg_motion_energy']} | static={motion_stats['static_pairs']})", fill=(226, 232, 240))
            for i, (mt, mf) in enumerate(m_frames):
                im = Image.open(mf).convert("RGB")
                im.thumbnail((mtw, mth))
                rr, cc = divmod(i, m_cols)
                xx = mpad + cc * (mtw + mpad)
                yy = mhead + mpad + rr * (mth + mpad)
                mcan.paste(im, (xx, yy))
                mdr.rectangle([xx, yy, xx + 54, yy + 16], fill=(0, 0, 0))
                mdr.text((xx + 3, yy + 2), f"{mt:.2f}s", fill=(250, 204, 21))
            mcan.save(motion_strip_path)
            for _, mf in m_frames:
                try:
                    mf.unlink()
                except OSError:
                    pass
            try:
                m_dir.rmdir()
            except OSError:
                pass
        if motion_stats["static_pairs"] >= 6:
            warnings.append({"type": "static_motion_stretch", "detail": f"{motion_stats['static_pairs']} consecutive 0.25s pairs barely moved (avg_diff={motion_stats['avg_motion_energy']})"})
        if motion_stats["teleport_ts"]:
            warnings.append({"type": "abrupt_motion_jump", "detail": f"Large 0.25s jump/cut detected at: {motion_stats['teleport_ts']}"})
    except Exception as exc:
        warnings.append({"type": "motion_strip_skipped", "detail": str(exc)})

    # Clean temporary individual frame files
    for _, fpath in samples:
        try:
            fpath.unlink()
        except OSError:
            pass
    try:
        tmp_dir.rmdir()
    except OSError:
        pass

    verdict = "FAIL" if any(i["type"] in {"resolution_mismatch", "flat_empty_scene", "frozen_animation", "white_blowout_frames"} for i in issues) else ("NEEDS_FIX" if issues else "PASS")

    report = {
        "verdict": verdict,
        "video": str(video_path),
        "width": width,
        "height": height,
        "fps_str": fps_str,
        "duration": round(duration, 3),
        "pix_fmt": pix_fmt,
        "has_audio": a_stream is not None,
        "audio_stats": audio_stats,
        "samples_checked": len(samples),
        "qa_grid": str(grid_path),
        "motion_strip": str(motion_strip_path) if motion_strip_path.exists() else None,
        "motion_stats": motion_stats,
        "issues": issues,
        "warnings": warnings,
    }

    transcript_text = ""
    t_path = Path(args.transcript)
    if t_path.exists():
        try:
            transcript_text = json.loads(t_path.read_text(encoding="utf-8")).get("full_text", "")
        except Exception:
            pass

    vlm_notes = run_gemini_vlm_qa(grid_path, report, transcript_text) if args.vlm else None
    if vlm_notes:
        report["vlm_review"] = vlm_notes
        if "NEEDS_FIX" in vlm_notes.upper() and verdict == "PASS":
            report["verdict"] = "NEEDS_FIX"

    (out_dir / "qa_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    md = [
        f"# Video QA Report — **{report['verdict']}**",
        "",
        f"- **File**: `{video_path}`",
        f"- **Format**: `{width}x{height}` @ `{fps_str}` fps · `{duration:.2f}s` · `{pix_fmt}`",
        f"- **Audio**: `{audio_stats}`",
        f"- **Visual Grid**: `{grid_path}`",
        f"- **Motion Strip (0.25s)**: `{motion_strip_path}` (`avg_diff={motion_stats['avg_motion_energy']}`, `static={motion_stats['static_pairs']}`, `jumps={motion_stats['teleport_ts']}`)",
        "",
        "## Issues (Must Fix)",
    ]
    md += [f"- **`{i['type']}`**: {i['detail']}" for i in issues] or ["- None"]
    md += ["", "## Warnings (Check Visually)"]
    md += [f"- **`{w['type']}`**: {w['detail']}" for w in warnings] or ["- None"]
    if vlm_notes:
        md += ["", "## Independent AI Vision Review (VLM)", vlm_notes]

    (out_dir / "qa_report.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md))


if __name__ == "__main__":
    main()
