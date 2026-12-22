#!/usr/bin/env python3
"""Measure real camera motion patterns & build dense motion strips from a reference video."""

from __future__ import annotations

import argparse
import json
import math
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw


def probe_duration(video_path: Path) -> float:
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(video_path)],
        capture_output=True, text=True, check=True,
    )
    return float(res.stdout.strip())


def classify_flow(flow: np.ndarray) -> dict:
    """Estimate dominant camera motion from dense optical flow field."""
    h, w, _ = flow.shape
    fx = flow[..., 0]
    fy = flow[..., 1]
    mean_dx = float(np.median(fx))
    mean_dy = float(np.median(fy))
    mag = np.sqrt(fx * fx + fy * fy)
    mean_mag = float(np.median(mag))

    # Radial divergence around center (positive = push/zoom in, negative = pull/zoom out)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rx = xx - w / 2.0
    ry = yy - h / 2.0
    rnorm = np.sqrt(rx * rx + ry * ry) + 1e-5
    ux, uy = rx / rnorm, ry / rnorm
    radial = float(np.median((fx - mean_dx) * ux + (fy - mean_dy) * uy))
    # Tangential curl around center (rotation / roll / orbit twist)
    tangential = float(np.median(-(fx - mean_dx) * uy + (fy - mean_dy) * ux))

    # Classify dominant move
    if mean_mag < 0.35:
        label = "static"
    elif abs(radial) > max(abs(mean_dx), abs(mean_dy)) * 0.65 and abs(radial) > 0.3:
        label = "push-in/zoom-in" if radial > 0 else "pull-out/zoom-out"
    elif abs(mean_dx) >= abs(mean_dy) * 1.15:
        label = "pan/truck-right" if mean_dx < 0 else "pan/truck-left"
    elif abs(mean_dy) >= abs(mean_dx) * 1.15:
        label = "tilt/pedestal-down" if mean_dy < 0 else "tilt/pedestal-up"
    else:
        label = "diagonal/orbit"

    return {
        "label": label,
        "dx": round(mean_dx, 3),
        "dy": round(mean_dy, 3),
        "radial": round(radial, 3),
        "curl": round(tangential, 3),
        "mag": round(mean_mag, 3),
    }


def analyze_video_camera(video_path: Path, vid_id: str, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    dur = probe_duration(video_path)

    cap = cv2.VideoCapture(str(video_path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 60.0
    step_sec = 0.25
    step_frames = max(1, int(round(fps * step_sec)))

    prev_gray = None
    prev_t = 0.0
    samples: list[dict] = []
    counts: dict[str, int] = {}

    frame_idx = 0
    while True:
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ok, bgr = cap.read()
        if not ok:
            break
        t = frame_idx / fps
        small = cv2.resize(bgr, (180, 320), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        if prev_gray is not None:
            # Skip hard scene cuts (huge luminance diff)
            mad = float(np.mean(np.abs(gray.astype(np.float32) - prev_gray.astype(np.float32))))
            if mad < 42.0:
                flow = cv2.calcOpticalFlowFarneback(
                    prev_gray, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0
                )
                info = classify_flow(flow)
                info["t"] = round(t, 2)
                samples.append(info)
                counts[info["label"]] = counts.get(info["label"], 0) + 1
            else:
                samples.append({"t": round(t, 2), "label": "CUT", "mag": round(mad, 2)})
                counts["CUT"] = counts.get("CUT", 0) + 1
        prev_gray = gray
        prev_t = t
        frame_idx += step_frames
        if t > min(dur, 90.0):
            break

    # Extract 3 dense motion strips (5 consecutive frames spaced by 0.35s each)
    # Pick start, middle, and late moments
    anchors = [min(dur - 2.0, 2.0), max(2.0, dur * 0.42), max(4.0, dur * 0.78)]
    tw, th = 192, 341
    pad = 8
    header = 26
    cols = 5
    rows = len(anchors)
    sheet = Image.new("RGB", (pad + cols * (tw + pad), rows * (header + th + pad) + pad), (10, 14, 24))
    draw = ImageDraw.Draw(sheet)

    for r, a_t in enumerate(anchors):
        y0 = pad + r * (header + th + pad)
        draw.text((pad, y0 + 5), f"{vid_id} | sequence #{r + 1} starting at t={a_t:.1f}s (step=0.35s)", fill=(226, 232, 240))
        for c in range(cols):
            ts = min(dur - 0.1, a_t + c * 0.35)
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(round(ts * fps)))
            ok, bgr = cap.read()
            if not ok:
                continue
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            im = Image.fromarray(rgb)
            im.thumbnail((tw, th))
            x = pad + c * (tw + pad)
            y = y0 + header
            sheet.paste(im, (x, y))
            draw.rectangle([x, y, x + 60, y + 18], fill=(0, 0, 0))
            draw.text((x + 4, y + 3), f"{ts:.2f}s", fill=(255, 255, 255))

    cap.release()
    sheet.save(out_dir / "camera_strip.png")

    mags = [s["mag"] for s in samples if s["label"] != "CUT" and "mag" in s]
    total_valid = max(1, sum(v for k, v in counts.items() if k != "CUT"))
    pct = {k: round(v * 100.0 / total_valid, 1) for k, v in sorted(counts.items(), key=lambda x: -x[1]) if k != "CUT"}

    # Detect motion runs (continuous same-direction camera segments)
    runs: list[dict] = []
    cur_label = None
    cur_start = 0.0
    cur_len = 0
    for s in samples:
        lb = s["label"]
        if lb == cur_label and lb not in {"CUT", "static"}:
            cur_len += 1
        else:
            if cur_label and cur_label not in {"CUT", "static"} and cur_len >= 2:
                runs.append({"move": cur_label, "start": cur_start, "dur_s": round(cur_len * step_sec, 2)})
            cur_label = lb
            cur_start = s["t"]
            cur_len = 1

    summary = {
        "id": vid_id,
        "duration_s": round(dur, 2),
        "fps": round(fps, 2),
        "samples": len(samples),
        "cuts_detected": counts.get("CUT", 0),
        "move_distribution_pct": pct,
        "median_flow_speed": round(float(np.median(mags)), 3) if mags else 0.0,
        "p90_flow_speed": round(float(np.percentile(mags, 90)), 3) if mags else 0.0,
        "longest_moves": sorted(runs, key=lambda x: -x["dur_s"])[:8],
    }
    (out_dir / "camera_stats.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("video")
    parser.add_argument("--id", default="vid")
    parser.add_argument("--out-dir", default="cam_out")
    args = parser.parse_args()
    analyze_video_camera(Path(args.video), args.id, Path(args.out_dir))


if __name__ == "__main__":
    main()
