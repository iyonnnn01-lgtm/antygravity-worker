#!/usr/bin/env python3
"""Quantitative style extractor for a single reference Short.

Extracts frames across the FULL video and measures:
1. Outlines: ink color (RGB/hex), thickness (px & % of width), thin (lit) vs thick (shade) side %, coverage %
2. Colour: dominant palette hexes, HSV saturation/brightness stats, warmth (R-B), cel-shading band count
3. Lighting: key-light angle & vector, lit/shadow ratio, contrast, shadow/mid/highlight %, tint hexes
4. Camera motion: static %, move distribution %, flow speed, ONE camera move duration (s), easing profile
5. Shot duration: full-video multi-signal cut detection, ONE shot duration (s), cuts/min
6. Native-FPS micro-motion / blink pulse duration (in frames) + audio loudness (dB)
"""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
from pathlib import Path

import cv2
import numpy as np


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True)


def probe_video(video_path: Path) -> dict:
    res = run(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(video_path)])
    if res.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {res.stderr}")
    return json.loads(res.stdout)


def audio_loudness(video_path: Path) -> dict:
    res = run(["ffmpeg", "-hide_banner", "-i", str(video_path), "-af", "volumedetect", "-f", "null", "-"])
    m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", res.stderr)
    p = re.search(r"max_volume:\s*([-\d.]+)\s*dB", res.stderr)
    return {
        "mean_db": float(m.group(1)) if m else None,
        "max_db": float(p.group(1)) if p else None,
    }


def rgb_hex(rgb: np.ndarray | tuple[float, float, float]) -> str:
    r, g, b = [int(max(0, min(255, round(float(v))))) for v in rgb]
    return f"#{r:02x}{g:02x}{b:02x}"


def measure_outlines(bgr: np.ndarray) -> dict | None:
    """Measure ink color, stroke width (px & % of frame width), and thin/lit vs thick/shade side ratio."""
    h, w, _ = bgr.shape
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    # Exclude UI caption area in lower-center slightly when finding contours
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    # Ink strokes are very dark, relatively low-saturation pixels
    ink_mask = ((gray < 52) & (hsv[..., 1] < 130)).astype(np.uint8)
    # Remove isolated single-pixel noise
    ink_mask = cv2.morphologyEx(ink_mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))

    # Measure stroke width ONLY on thin elongated strokes (exclude large dark fills like black tires/pants)
    dist = cv2.distanceTransform(ink_mask, cv2.DIST_L2, 5)
    # Skeleton / local maxima approximate half-stroke width
    dil = cv2.dilate(dist, np.ones((3, 3), np.uint8))
    ridge = (ink_mask > 0) & (dist >= dil - 0.05) & (dist >= 0.9) & (dist <= 16.0)
    radii = dist[ridge]
    if radii.size < 80:
        return None

    widths_px = radii * 2.0
    # Crop extreme outliers to keep clean stroke distribution
    p15, p50, p85 = np.percentile(widths_px, [15, 50, 85])

    # Pair each stroke pixel with the brightness of the adjacent interior side vs opposite side
    # Use Sobel luminance gradient: points along bright (lit) vs dark (shade) sides of edges
    smooth_gray = cv2.GaussianBlur(gray.astype(np.float32), (9, 9), 2.0)
    gx = cv2.Sobel(smooth_gray, cv2.CV_32F, 1, 0, ksize=5)
    gy = cv2.Sobel(smooth_gray, cv2.CV_32F, 0, 1, ksize=5)
    gmag = np.sqrt(gx * gx + gy * gy) + 1e-5

    # Compare stroke widths on left/top (generally lit) vs right/bottom (generally shade) edges
    # by checking local gradient direction dot product with estimated frame key light
    frame_dx = float(np.median(gx[gmag > 25])) if np.any(gmag > 25) else 0.0
    frame_dy = float(np.median(gy[gmag > 25])) if np.any(gmag > 25) else -1.0
    fnorm = math.hypot(frame_dx, frame_dy) + 1e-5
    lx, ly = -frame_dx / fnorm, -frame_dy / fnorm  # bright direction

    ys, xs = np.where(ridge)
    local_dot = (gx[ys, xs] * lx + gy[ys, xs] * ly) / gmag[ys, xs]
    lit_widths = widths_px[local_dot > 0.25]
    shade_widths = widths_px[local_dot < -0.25]

    thin_px = float(np.percentile(lit_widths, 40)) if lit_widths.size >= 30 else float(p15)
    thick_px = float(np.percentile(shade_widths, 60)) if shade_widths.size >= 30 else float(p85)
    # Also compute classic "head-scale" % assuming a typical close/medium character head ~22% of frame width
    head_ref_px = w * 0.22
    ink_pixels = bgr[ink_mask > 0]
    ink_rgb_med = np.median(ink_pixels[:, ::-1], axis=0) if ink_pixels.size > 0 else np.array([26, 25, 24])

    return {
        "ink_hex": rgb_hex(ink_rgb_med),
        "ink_rgb": [int(round(v)) for v in ink_rgb_med],
        "median_px": round(float(p50), 2),
        "thin_side_px": round(min(thin_px, thick_px), 2),
        "shade_side_px": round(max(thin_px, thick_px), 2),
        "median_pct_frame_w": round(float(p50 / w * 100.0), 3),
        "thin_pct_head_w": round(float(min(thin_px, thick_px) / head_ref_px * 100.0), 2),
        "shade_pct_head_w": round(float(max(thin_px, thick_px) / head_ref_px * 100.0), 2),
        "shade_to_thin_ratio": round(float(max(thin_px, thick_px) / max(0.5, min(thin_px, thick_px))), 2),
        "coverage_pct": round(float(ink_mask.mean() * 100.0), 2),
    }


def measure_color_and_lighting(frames_bgr: list[np.ndarray]) -> tuple[dict, dict]:
    sats, vals, warmths, contrasts, ratios = [], [], [], [], []
    shadow_pcts, mid_pcts, hi_pcts = [], [], []
    sky_ls, ground_ls = [], []
    light_angles = []
    shadow_rgbs, hi_rgbs, mid_rgbs = [], [], []
    palette_samples = []
    band_counts = []

    for bgr in frames_bgr:
        small = cv2.resize(bgr, (180, 320), interpolation=cv2.INTER_AREA)
        rgb = small[:, :, ::-1].astype(np.float32)
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV).astype(np.float32)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0

        # Non-ink mask so ink outlines don't bias palette/lighting/bands
        non_ink = gray > 0.14
        if non_ink.sum() < 500:
            continue

        s_vals = hsv[..., 1][non_ink] / 255.0
        v_vals = hsv[..., 2][non_ink] / 255.0
        l_vals = gray[non_ink]

        sats.append(float(np.mean(s_vals)))
        vals.append(float(np.mean(v_vals)))
        warmths.append(float(np.mean(rgb[..., 0][non_ink] - rgb[..., 2][non_ink])))

        p10, p25, p75, p90 = np.percentile(l_vals, [10, 25, 75, 90])
        contrasts.append(float(p90 - p10))
        ratios.append(float(p90 / max(0.05, p10)))

        shadow_pcts.append(float(np.mean(l_vals < 0.35) * 100.0))
        mid_pcts.append(float(np.mean((l_vals >= 0.35) & (l_vals <= 0.72)) * 100.0))
        hi_pcts.append(float(np.mean(l_vals > 0.72) * 100.0))

        h = small.shape[0]
        sky_ls.append(float(np.mean(gray[: h // 5, :])))
        ground_ls.append(float(np.mean(gray[int(h * 0.75) :, :])))

        sh_mask = non_ink & (gray < 0.38)
        hi_mask = non_ink & (gray > 0.72)
        md_mask = non_ink & (gray >= 0.38) & (gray <= 0.72)
        if sh_mask.sum() > 50:
            shadow_rgbs.append(np.median(rgb[sh_mask], axis=0))
        if hi_mask.sum() > 50:
            hi_rgbs.append(np.median(rgb[hi_mask], axis=0))
        if md_mask.sum() > 50:
            mid_rgbs.append(np.median(rgb[md_mask], axis=0))

        # Key-light direction estimate via smooth luminance gradient across frame
        sg = cv2.GaussianBlur(gray, (31, 31), 8.0)
        gx = float(np.mean(cv2.Sobel(sg, cv2.CV_32F, 1, 0, ksize=5)))
        gy = float(np.mean(cv2.Sobel(sg, cv2.CV_32F, 0, 1, ksize=5)))
        if math.hypot(gx, gy) > 1e-4:
            # Image y grows downward; invert y so angle 90° = straight overhead sun
            ang = math.degrees(math.atan2(-gy, gx))
            light_angles.append(ang)

        # Estimate cel-shading luminance plateaus (significant peaks in smoothed 32-bin histogram)
        hist, _ = np.histogram(l_vals, bins=32, range=(0.14, 1.0))
        hist_s = cv2.GaussianBlur(hist.astype(np.float32).reshape(-1, 1), (1, 3), 0.8).ravel()
        peaks = 0
        thr = float(hist_s.max()) * 0.18
        for i in range(1, len(hist_s) - 1):
            if hist_s[i] > thr and hist_s[i] >= hist_s[i - 1] and hist_s[i] >= hist_s[i + 1]:
                peaks += 1
        band_counts.append(max(2, min(6, peaks)))

        # Subsample pixels for dominant palette K-means
        pts = rgb[non_ink][::18]
        palette_samples.append(pts)

    # K-means dominant colors (8 clusters)
    all_pts = np.vstack(palette_samples).astype(np.float32)
    if len(all_pts) > 25000:
        idx = np.linspace(0, len(all_pts) - 1, 25000).astype(int)
        all_pts = all_pts[idx]
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 16, 1.5)
    _, labels, centers = cv2.kmeans(all_pts, 8, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.ravel(), minlength=8)
    order = np.argsort(-counts)
    palette = [
        {"hex": rgb_hex(centers[i]), "share_pct": round(float(counts[i] / counts.sum() * 100.0), 1)}
        for i in order
    ]

    # Circular median of key-light angle
    if light_angles:
        rad = np.deg2rad(light_angles)
        mean_ang = math.degrees(math.atan2(float(np.mean(np.sin(rad))), float(np.mean(np.cos(rad)))))
    else:
        mean_ang = 90.0

    colour = {
        "sat_mean": round(float(np.mean(sats)), 3),
        "sat_median": round(float(np.median(sats)), 3),
        "sat_p90": round(float(np.percentile(sats, 90)), 3),
        "brightness_mean": round(float(np.mean(vals)), 3),
        "brightness_median": round(float(np.median(vals)), 3),
        "warmth_r_minus_b": round(float(np.mean(warmths)), 2),
        "cel_bands_median": int(round(float(np.median(band_counts)))),
        "palette": palette,
    }
    lighting = {
        "key_light_angle_deg": round(mean_ang, 1),
        "lit_to_shadow_ratio_median": round(float(np.median(ratios)), 2),
        "contrast_p90_minus_p10": round(float(np.median(contrasts)), 3),
        "shadow_share_pct": round(float(np.mean(shadow_pcts)), 1),
        "midtone_share_pct": round(float(np.mean(mid_pcts)), 1),
        "highlight_share_pct": round(float(np.mean(hi_pcts)), 1),
        "sky_top_luma": round(float(np.mean(sky_ls)), 3),
        "ground_bottom_luma": round(float(np.mean(ground_ls)), 3),
        "shadow_tint_hex": rgb_hex(np.median(shadow_rgbs, axis=0)) if shadow_rgbs else "#4a433d",
        "midtone_tint_hex": rgb_hex(np.median(mid_rgbs, axis=0)) if mid_rgbs else "#9e8e7a",
        "highlight_tint_hex": rgb_hex(np.median(hi_rgbs, axis=0)) if hi_rgbs else "#e8e2d5",
    }
    return colour, lighting


def classify_flow(flow: np.ndarray) -> tuple[str, float]:
    h, w, _ = flow.shape
    fx, fy = flow[..., 0], flow[..., 1]
    mdx, mdy = float(np.median(fx)), float(np.median(fy))
    mag = float(np.median(np.sqrt(fx * fx + fy * fy)))

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rx, ry = xx - w / 2.0, yy - h / 2.0
    rnorm = np.sqrt(rx * rx + ry * ry) + 1e-5
    radial = float(np.median((fx - mdx) * (rx / rnorm) + (fy - mdy) * (ry / rnorm)))

    if mag < 0.35:
        return "static", mag
    if abs(radial) > max(abs(mdx), abs(mdy)) * 0.65 and abs(radial) > 0.28:
        return ("push-in" if radial > 0 else "pull-out"), mag
    if abs(mdx) >= abs(mdy) * 1.15:
        return ("pan-right" if mdx < 0 else "pan-left"), mag
    if abs(mdy) >= abs(mdx) * 1.15:
        return ("tilt-down" if mdy < 0 else "tilt-up"), mag
    return "diagonal/orbit", mag


def detect_blink_frames(video_path: Path, fps: float, duration: float) -> dict:
    """Scan three 4-second native-FPS windows for brief localized blink-like pulse events (1..10 frames)."""
    cap = cv2.VideoCapture(str(video_path))
    pulse_lengths: list[int] = []
    anchors = [duration * 0.15, duration * 0.45, duration * 0.72]
    win_frames = int(round(fps * 4.0))

    for a_t in anchors:
        start_f = max(0, int(round(a_t * fps)))
        cap.set(cv2.CAP_PROP_POS_FRAMES, start_f)
        diffs: list[float] = []
        prev = None
        for _ in range(win_frames):
            ok, bgr = cap.read()
            if not ok:
                break
            small = cv2.resize(bgr, (144, 256), interpolation=cv2.INTER_AREA)
            # Upper-middle 50% where faces/eyes usually sit (avoid bottom captions)
            roi = cv2.cvtColor(small[int(256 * 0.12) : int(256 * 0.60), :], cv2.COLOR_BGR2GRAY).astype(np.float32)
            if prev is not None:
                diffs.append(float(np.mean(np.abs(roi - prev))))
            prev = roi

        if len(diffs) < 20:
            continue
        arr = np.array(diffs)
        base = float(np.median(arr))
        mad = float(np.median(np.abs(arr - base))) + 0.05
        thr = base + max(1.8, mad * 4.5)
        in_spike = False
        spike_len = 0
        for v in arr:
            if v > thr and v < 35.0:
                if not in_spike:
                    in_spike = True
                    spike_len = 1
                else:
                    spike_len += 1
            elif in_spike:
                if 1 <= spike_len <= 10:
                    pulse_lengths.append(spike_len)
                in_spike = False
                spike_len = 0
    cap.release()
    if not pulse_lengths:
        return {"events_detected": 0, "median_frames": None, "median_ms": None}
    med_f = float(np.median(pulse_lengths))
    return {
        "events_detected": len(pulse_lengths),
        "median_frames": round(med_f, 1),
        "median_ms": round(med_f / max(1.0, fps) * 1000.0, 1),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Quantitatively measure outlines, colour, lighting, camera motion & shot duration.")
    parser.add_argument("video", help="Path to reference video file")
    parser.add_argument("--id", required=True, help="Short video identifier")
    parser.add_argument("--out", required=True, help="Output JSON path")
    parser.add_argument("--flow-step-s", type=float, default=0.25, help="Seconds between optical-flow & cut samples")
    args = parser.parse_args()

    video_path = Path(args.video)
    probe = probe_video(video_path)
    vs = next(s for s in probe["streams"] if s.get("codec_type") == "video")
    width = int(vs["width"])
    height = int(vs["height"])
    num, den = vs.get("r_frame_rate", "60/1").split("/")
    fps = float(num) / max(1.0, float(den))
    duration = float(vs.get("duration") or probe.get("format", {}).get("duration") or 0.0)
    aud = audio_loudness(video_path)

    cap = cv2.VideoCapture(str(video_path))
    step_s = max(0.15, args.flow_step_s)
    step_frames = max(1, int(round(fps * step_s)))

    # 1. FULL-VIDEO pass: shot detection + optical flow camera motion + sampled high-res frames
    prev_gray = None
    prev_hist = None
    cut_times: list[float] = [0.0]
    move_labels: list[str] = []
    move_speeds: list[float] = []
    move_runs_s: list[float] = []
    move_ease_ratios: list[float] = []
    move_counts: dict[str, int] = {}

    cur_label = None
    cur_speeds: list[float] = []

    color_frames: list[np.ndarray] = []
    outline_stats: list[dict] = []

    total_samples = 0
    frame_idx = 0
    # Sample ~16 full-res frames evenly for outlines & ~36 for color/lighting
    approx_total = max(1, int(duration / step_s))
    outline_stride = max(1, approx_total // 16)
    color_stride = max(1, approx_total // 36)

    while True:
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ok, bgr = cap.read()
        if not ok:
            break
        t = frame_idx / fps

        if total_samples % outline_stride == 0 and len(outline_stats) < 18:
            om = measure_outlines(bgr)
            if om:
                outline_stats.append(om)
        if total_samples % color_stride == 0 and len(color_frames) < 40:
            color_frames.append(bgr.copy())

        small = cv2.resize(bgr, (180, 320), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        # Upper 78% histogram for robust cut detection (ignores changing white captions)
        hsv_top = cv2.cvtColor(small[: int(320 * 0.78), :], cv2.COLOR_BGR2HSV)
        hist = cv2.calcHist([hsv_top], [0, 1], None, [16, 16], [0, 180, 0, 256])
        cv2.normalize(hist, hist, 0, 1, cv2.NORM_MINMAX)

        if prev_gray is not None and prev_hist is not None:
            mad = float(np.mean(np.abs(gray.astype(np.float32) - prev_gray.astype(np.float32))))
            corr = float(cv2.compareHist(prev_hist, hist, cv2.HISTCMP_CORREL))
            is_cut = (mad > 32.0 and corr < 0.72) or (corr < 0.45 and mad > 18.0)
            if is_cut and (t - cut_times[-1]) >= 0.45:
                cut_times.append(round(t, 2))
                if cur_label and cur_label != "static" and len(cur_speeds) >= 2:
                    move_runs_s.append(round(len(cur_speeds) * step_s, 2))
                cur_label = None
                cur_speeds = []
            elif mad < 45.0:
                flow = cv2.calcOpticalFlowFarneback(prev_gray, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0)
                lbl, mag = classify_flow(flow)
                move_labels.append(lbl)
                move_speeds.append(mag)
                move_counts[lbl] = move_counts.get(lbl, 0) + 1
                if lbl == cur_label and lbl != "static":
                    cur_speeds.append(mag)
                else:
                    if cur_label and cur_label != "static" and len(cur_speeds) >= 2:
                        move_runs_s.append(round(len(cur_speeds) * step_s, 2))
                        if len(cur_speeds) >= 4:
                            mid = float(np.mean(cur_speeds[1:-1]))
                            edge = 0.5 * (cur_speeds[0] + cur_speeds[-1])
                            if edge > 0.05:
                                move_ease_ratios.append(mid / edge)
                    cur_label = lbl
                    cur_speeds = [mag]

        prev_gray = gray
        prev_hist = hist
        total_samples += 1
        frame_idx += step_frames

    if cur_label and cur_label != "static" and len(cur_speeds) >= 2:
        move_runs_s.append(round(len(cur_speeds) * step_s, 2))
    cap.release()

    # Shot durations from detected cuts (append video end)
    if duration - cut_times[-1] > 0.35:
        cut_times.append(round(duration, 2))
    shot_durs = [round(cut_times[i + 1] - cut_times[i], 2) for i in range(len(cut_times) - 1)]
    cuts = max(0, len(shot_durs) - 1)

    colour, lighting = measure_color_and_lighting(color_frames)
    blink = detect_blink_frames(video_path, fps, duration)

    # Aggregate outline measurements across sampled frames
    if outline_stats:
        outlines = {
            "ink_hex": rgb_hex(np.median([o["ink_rgb"] for o in outline_stats], axis=0)),
            "median_px": round(float(np.median([o["median_px"] for o in outline_stats])), 2),
            "thin_side_px": round(float(np.median([o["thin_side_px"] for o in outline_stats])), 2),
            "shade_side_px": round(float(np.median([o["shade_side_px"] for o in outline_stats])), 2),
            "median_pct_frame_w": round(float(np.median([o["median_pct_frame_w"] for o in outline_stats])), 3),
            "thin_pct_head_w": round(float(np.median([o["thin_pct_head_w"] for o in outline_stats])), 2),
            "shade_pct_head_w": round(float(np.median([o["shade_pct_head_w"] for o in outline_stats])), 2),
            "shade_to_thin_ratio": round(float(np.median([o["shade_to_thin_ratio"] for o in outline_stats])), 2),
            "coverage_pct": round(float(np.median([o["coverage_pct"] for o in outline_stats])), 2),
        }
    else:
        outlines = {}

    total_m = max(1, len(move_labels))
    move_pct = {k: round(v * 100.0 / total_m, 1) for k, v in sorted(move_counts.items(), key=lambda x: -x[1])}
    # Convert flow px per 0.25s step on 180px width into % of frame width per second
    flow_pct_w_per_s = [m / 180.0 * 100.0 / step_s for m in move_speeds]

    result = {
        "id": args.id,
        "source_file": video_path.name,
        "width": width,
        "height": height,
        "fps": round(fps, 3),
        "duration_s": round(duration, 2),
        "audio": aud,
        "outlines": outlines,
        "colour": colour,
        "lighting": lighting,
        "camera_motion": {
            "static_pct": round(move_counts.get("static", 0) * 100.0 / total_m, 1),
            "distribution_pct": move_pct,
            "median_speed_pct_w_per_s": round(float(np.median(flow_pct_w_per_s)) if flow_pct_w_per_s else 0.0, 2),
            "p90_speed_pct_w_per_s": round(float(np.percentile(flow_pct_w_per_s, 90)) if flow_pct_w_per_s else 0.0, 2),
            "one_move_median_s": round(float(np.median(move_runs_s)) if move_runs_s else 0.0, 2),
            "one_move_mean_s": round(float(np.mean(move_runs_s)) if move_runs_s else 0.0, 2),
            "one_move_p75_s": round(float(np.percentile(move_runs_s, 75)) if move_runs_s else 0.0, 2),
            "move_count": len(move_runs_s),
            "ease_mid_to_edge_ratio": round(float(np.median(move_ease_ratios)) if move_ease_ratios else 1.0, 2),
        },
        "shots": {
            "cut_count": cuts,
            "shot_count": len(shot_durs),
            "cuts_per_min": round(cuts / max(0.1, duration / 60.0), 2),
            "one_shot_median_s": round(float(np.median(shot_durs)) if shot_durs else round(duration, 2), 2),
            "one_shot_mean_s": round(float(np.mean(shot_durs)) if shot_durs else round(duration, 2), 2),
            "one_shot_p25_s": round(float(np.percentile(shot_durs, 25)) if shot_durs else round(duration, 2), 2),
            "one_shot_p75_s": round(float(np.percentile(shot_durs, 75)) if shot_durs else round(duration, 2), 2),
            "shortest_shot_s": round(min(shot_durs), 2) if shot_durs else round(duration, 2),
            "longest_shot_s": round(max(shot_durs), 2) if shot_durs else round(duration, 2),
        },
        "micro_motion_blink": blink,
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(f"[done] {args.id}: dur={duration:.1f}s | cuts={cuts} (shot_med={result['shots']['one_shot_median_s']}s) | move_med={result['camera_motion']['one_move_median_s']}s | outline={outlines.get('thin_pct_head_w')}%/{outlines.get('shade_pct_head_w')}%")


if __name__ == "__main__":
    main()
