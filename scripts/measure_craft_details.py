#!/usr/bin/env python3
"""Deep craft extractor for a single reference Short (AUDIO, PACING, ACTING, TYPOGRAPHY, COMPOSITION, VFX).

Intentionally skips #2 (script/storytelling transcription). Measures:
1. Audio & Sound Design: RMS floor/median/p90, dynamic range, music-bed presence & ducking ratio,
   high-freq SFX transient rate/min, spectral centroid, low/mid/high band energy, pause stats.
3. Pattern Interrupts / Retention Pacing: cuts + zoom-punches + callout pops + badge pops +
   color-shift spikes -> inter-interrupt median/p25/p75 seconds & events/min.
4. Facial Micro-Acting & Blinks: tight localized ROI blink/eye-shut pulses vs head-turn shifts.
5. Typography & Label Precision: exact white caption Y-center %, height %, stroke px;
   yellow callout X/Y center %, height %, stroke px; accent label color shares (yellow/red/green/cyan).
6. Composition & 9:16 Scale: horizon/sky ratio, foreground salient subject height %, area %,
   wide / medium / close-up shot share.
7. VFX & Particles: fire/ember frame share & flicker Hz, bright spark spikes/min,
   cartoon smoke puff area %, X-ray/cyan overlay share, red warning badge share.
"""

from __future__ import annotations

import argparse
import json
import math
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


def analyze_audio_design(video_path: Path, duration: float) -> dict:
    sr = 16000
    res = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video_path), "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
        capture_output=True,
    )
    if res.returncode != 0 or len(res.stdout) < sr * 2:
        return {}
    pcm = np.frombuffer(res.stdout, dtype=np.float32)
    win = int(sr * 0.025)  # 25ms frames
    hop = int(sr * 0.010)  # 10ms hop
    n = max(1, (len(pcm) - win) // hop)
    rms = np.zeros(n, dtype=np.float32)
    hf_e = np.zeros(n, dtype=np.float32)
    centroids = []
    band_low, band_mid, band_high = [], [], []
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    hann = np.hanning(win).astype(np.float32)

    low_m = (freqs >= 40) & (freqs < 300)
    mid_m = (freqs >= 300) & (freqs < 2500)
    hi_m = (freqs >= 2500) & (freqs <= 7800)

    for i in range(n):
        seg = pcm[i * hop : i * hop + win]
        rms[i] = float(np.sqrt(np.mean(seg * seg) + 1e-12))
        if i % 5 == 0:
            mag = np.abs(np.fft.rfft(seg * hann)) + 1e-8
            msum = float(np.sum(mag))
            centroids.append(float(np.sum(freqs * mag) / msum))
            band_low.append(float(np.sum(mag[low_m]) / msum))
            band_mid.append(float(np.sum(mag[mid_m]) / msum))
            band_high.append(float(np.sum(mag[hi_m]) / msum))
            hf_e[i] = float(np.sum(mag[hi_m]))
        elif i > 0:
            hf_e[i] = hf_e[i - 1]

    def db(x: float) -> float:
        return round(20.0 * math.log10(max(1e-6, float(x))), 1)

    p10, p25, p50, p90, p99 = np.percentile(rms, [10, 25, 50, 90, 99])
    # Music bed heuristic: steady background floor above -48 dBFS during "quiet" p10 windows
    floor_db = db(p10)
    speech_db = db(p90)
    music_bed_likely = floor_db > -48.0
    ducking_ratio_db = round(speech_db - floor_db, 1)

    # Pause detection (segments below 22% of median speech RMS lasting >= 180ms)
    quiet_thr = max(1e-4, float(p50) * 0.25)
    quiet = rms < quiet_thr
    pause_durs = []
    i = 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            dur_s = (j - i) * 0.010
            if 0.18 <= dur_s <= 4.0:
                pause_durs.append(dur_s)
            i = j
        else:
            i += 1

    # SFX transient spikes: sharp positive jump in RMS or high-freq energy
    dr = np.maximum(0.0, np.diff(rms))
    dr_thr = max(float(np.percentile(dr, 92)), float(p50) * 0.85)
    sfx_events = []
    last_t = -1.0
    for k, val in enumerate(dr):
        if val > dr_thr:
            t_s = k * 0.010
            if t_s - last_t >= 0.35:
                sfx_events.append(round(t_s, 2))
                last_t = t_s

    # Speech cadence proxy (syllable-like RMS peaks per minute during active audio)
    active = rms > quiet_thr
    active_s = max(1.0, float(np.sum(active)) * 0.010)
    syl_count = 0
    last_syl = -1.0
    syl_thr = float(p50) * 0.9
    for k in range(1, n - 1):
        if rms[k] > syl_thr and rms[k] >= rms[k - 1] and rms[k] >= rms[k + 1]:
            t_s = k * 0.010
            if t_s - last_syl >= 0.14:
                syl_count += 1
                last_syl = t_s
    syl_per_s = syl_count / active_s
    est_wpm = round(syl_per_s / 1.55 * 60.0, 1)  # ~1.55 syllables/word typical English Shorts

    return {
        "floor_p10_db": floor_db,
        "median_db": db(p50),
        "speech_p90_db": speech_db,
        "peak_p99_db": db(p99),
        "dynamic_range_db": ducking_ratio_db,
        "music_bed_likely": music_bed_likely,
        "spectral_centroid_hz": round(float(np.median(centroids)), 0) if centroids else None,
        "band_share_low_pct": round(float(np.mean(band_low) * 100.0), 1) if band_low else None,
        "band_share_mid_pct": round(float(np.mean(band_mid) * 100.0), 1) if band_mid else None,
        "band_share_high_pct": round(float(np.mean(band_high) * 100.0), 1) if band_high else None,
        "sfx_transients_per_min": round(len(sfx_events) / max(0.05, duration / 60.0), 1),
        "pause_count": len(pause_durs),
        "pause_median_s": round(float(np.median(pause_durs)), 3) if pause_durs else 0.0,
        "pauses_per_min": round(len(pause_durs) / max(0.05, duration / 60.0), 1),
        "est_speech_rate_wpm": est_wpm,
    }


def measure_typography_on_frame(bgr: np.ndarray) -> dict:
    """Measure white caption and yellow callout geometry + ink stroke width at full-ish res."""
    h, w, _ = bgr.shape
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    # White captions live in lower-center (56%..82% height, 8%..92% width)
    y0, y1 = int(h * 0.56), int(h * 0.82)
    x0, x1 = int(w * 0.08), int(w * 0.92)
    c_hsv = hsv[y0:y1, x0:x1]
    c_gray = gray[y0:y1, x0:x1]
    # Pure crisp white text surrounded by dark outline
    wmask = ((c_hsv[..., 1] < 32) & (c_hsv[..., 2] > 235)).astype(np.uint8)
    # Check dark ring adjacent to white letters
    dark_ring = cv2.dilate(wmask, np.ones((9, 9), np.uint8)) - wmask
    dark_ratio = float(np.mean(c_gray[dark_ring > 0] < 55)) if np.any(dark_ring > 0) else 0.0

    cap = None
    if wmask.sum() > (w * h * 0.0012) and dark_ratio > 0.35:
        ys, xs = np.where(wmask > 0)
        bh = float(ys.max() - ys.min() + 1)
        bw = float(xs.max() - xs.min() + 1)
        if 0.015 * h <= bh <= 0.14 * h and bw <= 0.88 * w:
            # Measure approximate black stroke thickness around white glyphs
            stroke_mask = ((dark_ring > 0) & (c_gray < 55)).astype(np.uint8)
            stroke_px = 0.0
            if stroke_mask.sum() > 20:
                dist = cv2.distanceTransform(stroke_mask, cv2.DIST_L2, 3)
                mx = dist[stroke_mask > 0]
                stroke_px = float(np.percentile(mx, 75))
            cap = {
                "y_center_pct": round((y0 + float(np.mean(ys))) / h * 100.0, 1),
                "x_center_pct": round((x0 + float(np.mean(xs))) / w * 100.0, 1),
                "height_pct": round(bh / h * 100.0, 2),
                "width_pct": round(bw / w * 100.0, 1),
                "stroke_px_1080w": round(stroke_px * (1080.0 / w), 1),
            }

    # Yellow comic callout in upper 58%
    t_hsv = hsv[: int(h * 0.58), :]
    t_gray = gray[: int(h * 0.58), :]
    ymask = ((t_hsv[..., 0] >= 18) & (t_hsv[..., 0] <= 34) & (t_hsv[..., 1] >= 140) & (t_hsv[..., 2] >= 180)).astype(np.uint8)
    ymask = cv2.morphologyEx(ymask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    y_dark_ring = cv2.dilate(ymask, np.ones((9, 9), np.uint8)) - ymask
    y_dark_ratio = float(np.mean(t_gray[y_dark_ring > 0] < 60)) if np.any(y_dark_ring > 0) else 0.0

    callout = None
    if ymask.sum() > (w * h * 0.002) and y_dark_ratio > 0.25:
        ys, xs = np.where(ymask > 0)
        bh = float(ys.max() - ys.min() + 1)
        bw = float(xs.max() - xs.min() + 1)
        if bh <= 0.24 * h and bw <= 0.90 * w:
            callout = {
                "y_center_pct": round(float(np.mean(ys)) / h * 100.0, 1),
                "x_center_pct": round(float(np.mean(xs)) / w * 100.0, 1),
                "height_pct": round(bh / h * 100.0, 2),
                "width_pct": round(bw / w * 100.0, 1),
            }

    # Accent color presence (for badges/VFX/callout stats)
    red_pct = float(np.mean((((hsv[..., 0] < 8) | (hsv[..., 0] > 170)) & (hsv[..., 1] > 165) & (hsv[..., 2] > 140))) * 100.0)
    yel_pct = float(np.mean(((hsv[..., 0] >= 18) & (hsv[..., 0] <= 34) & (hsv[..., 1] > 140) & (hsv[..., 2] > 175))) * 100.0)
    cyan_pct = float(np.mean(((hsv[..., 0] >= 84) & (hsv[..., 0] <= 110) & (hsv[..., 1] > 120) & (hsv[..., 2] > 120))) * 100.0)
    green_pct = float(np.mean(((hsv[..., 0] >= 42) & (hsv[..., 0] <= 75) & (hsv[..., 1] > 140) & (hsv[..., 2] > 130))) * 100.0)

    return {
        "caption": cap,
        "callout": callout,
        "accent_pct": {"yellow": yel_pct, "red": red_pct, "cyan": cyan_pct, "green": green_pct},
    }


def measure_composition(bgr: np.ndarray) -> dict:
    """Estimate sky/horizon share and salient foreground subject height/area %."""
    small = cv2.resize(bgr, (180, 320), interpolation=cv2.INTER_AREA)
    h, w, _ = small.shape
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)

    # Sky/upper bright-smooth region ratio (row-wise vertical edge density + brightness)
    edges = cv2.Canny(gray, 60, 150)
    row_edge = np.mean(edges > 0, axis=1)
    sky_rows = 0
    for r in range(int(h * 0.65)):
        if row_edge[r] < 0.045 and float(np.mean(hsv[r, :, 2])) > 135:
            sky_rows += 1
        elif r > int(h * 0.08):
            break
    sky_pct = sky_rows / h * 100.0

    # Salient foreground hero approximation: center-weighted dark-inked/high-edge clusters
    ink = ((gray < 52) & (hsv[..., 1] < 130)).astype(np.uint8)
    edge_bin = (edges > 0).astype(np.uint8)
    sal = cv2.dilate((ink | edge_bin), np.ones((7, 7), np.uint8))
    # Ignore bottom caption band when estimating 3D hero bbox
    sal[int(h * 0.66) :, :] = 0
    sal[: int(h * 0.04), :] = 0

    num, labels, stats, _ = cv2.connectedComponentsWithStats(sal)
    best_area = 0
    hero_h_pct, hero_area_pct, hero_cy_pct = 0.0, 0.0, 50.0
    for i in range(1, num):
        area = int(stats[i, cv2.CC_STAT_AREA])
        bh = int(stats[i, cv2.CC_STAT_HEIGHT])
        cy = float(stats[i, cv2.CC_STAT_TOP]) + bh * 0.5
        if area > best_area and area > (w * h * 0.02):
            best_area = area
            hero_h_pct = bh / h * 100.0
            hero_area_pct = area / (w * h) * 100.0
            hero_cy_pct = cy / h * 100.0

    if hero_h_pct >= 46.0:
        shot_scale = "close-up"
    elif hero_h_pct >= 28.0:
        shot_scale = "medium"
    else:
        shot_scale = "wide"

    return {
        "sky_top_pct": round(sky_pct, 1),
        "hero_height_pct": round(hero_h_pct, 1),
        "hero_area_pct": round(hero_area_pct, 1),
        "hero_center_y_pct": round(hero_cy_pct, 1),
        "shot_scale": shot_scale,
    }


def detect_facial_micro_events(video_path: Path, fps: float, duration: float) -> dict:
    """Distinguish tiny localized blink/expression pulses (<3% area spike) from head turns (3-12%)."""
    cap = cv2.VideoCapture(str(video_path))
    anchors = [duration * 0.12, duration * 0.36, duration * 0.60, duration * 0.82]
    win_frames = int(round(fps * 3.5))
    blink_durs, turn_durs = [], []

    for at in anchors:
        cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, int(round(at * fps))))
        prev = None
        area_series, diff_series = [], []
        for _ in range(win_frames):
            ok, bgr = cap.read()
            if not ok:
                break
            sm = cv2.resize(bgr, (144, 256), interpolation=cv2.INTER_AREA)
            # Tight upper-middle portrait face zone (18%..52% H, 20%..80% W)
            roi = cv2.cvtColor(sm[int(256 * 0.18) : int(256 * 0.52), int(144 * 0.20) : int(144 * 0.80)], cv2.COLOR_BGR2GRAY).astype(np.float32)
            if prev is not None:
                d = np.abs(roi - prev)
                diff_series.append(float(np.mean(d)))
                area_series.append(float(np.mean(d > 16.0) * 100.0))
            prev = roi
        if len(diff_series) < 25:
            continue
        arr = np.array(diff_series)
        area = np.array(area_series)
        base = float(np.median(arr))
        mad = float(np.median(np.abs(arr - base))) + 0.05
        thr = base + max(1.6, mad * 4.0)

        in_ev, start_i = False, 0
        for idx, val in enumerate(arr):
            if val > thr and val < 32.0:
                if not in_ev:
                    in_ev, start_i = True, idx
            elif in_ev:
                ln = idx - start_i
                peak_area = float(np.max(area[start_i:idx]))
                if 1 <= ln <= 8 and peak_area < 4.5:
                    blink_durs.append(ln)
                elif 5 <= ln <= 28 and 4.5 <= peak_area <= 22.0:
                    turn_durs.append(ln)
                in_ev = False
    cap.release()
    return {
        "blink_events": len(blink_durs),
        "blink_median_frames": round(float(np.median(blink_durs)), 1) if blink_durs else None,
        "blink_median_ms": round(float(np.median(blink_durs)) / max(1.0, fps) * 1000.0, 1) if blink_durs else None,
        "head_turn_events": len(turn_durs),
        "head_turn_median_frames": round(float(np.median(turn_durs)), 1) if turn_durs else None,
        "head_turn_median_ms": round(float(np.median(turn_durs)) / max(1.0, fps) * 1000.0, 1) if turn_durs else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Measure audio design, pattern interrupts, acting, typography, composition & VFX.")
    parser.add_argument("video")
    parser.add_argument("--id", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    vp = Path(args.video)
    probe = probe_video(vp)
    vs = next(s for s in probe["streams"] if s.get("codec_type") == "video")
    width, height = int(vs["width"]), int(vs["height"])
    num, den = vs.get("r_frame_rate", "60/1").split("/")
    fps = float(num) / max(1.0, float(den))
    duration = float(vs.get("duration") or probe.get("format", {}).get("duration") or 0.0)

    audio_stats = analyze_audio_design(vp, duration)
    acting_stats = detect_facial_micro_events(vp, fps, duration)

    # Full-video 4Hz scan for pattern interrupts, VFX, typography & composition
    cap = cv2.VideoCapture(str(vp))
    step_s = 0.25
    step_f = max(1, int(round(fps * step_s)))
    total_f = int(round(duration * fps))

    prev_gray = None
    prev_hist = None
    prev_y_on = False
    interrupt_times: list[float] = []
    cut_times: list[float] = []
    spark_times: list[float] = []
    fire_areas, smoke_areas, xray_areas = [], [], []
    caps, callouts, comps = [], [], []
    acc_y, acc_r, acc_c, acc_g = [], [], [], []
    scale_counts = {"close-up": 0, "medium": 0, "wide": 0}

    sample_idx = 0
    for fidx in range(0, total_f, step_f):
        cap.set(cv2.CAP_PROP_POS_FRAMES, fidx)
        ok, bgr = cap.read()
        if not ok:
            break
        t = fidx / fps
        sm = cv2.resize(bgr, (180, 320), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(sm, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(sm, cv2.COLOR_BGR2HSV)
        hist = cv2.calcHist([hsv[: int(320 * 0.78), :]], [0, 1], None, [16, 16], [0, 180, 0, 256])
        cv2.normalize(hist, hist, 0, 1, cv2.NORM_MINMAX)

        # VFX tracking (every sample)
        fire_m = ((hsv[..., 0] >= 5) & (hsv[..., 0] <= 24) & (hsv[..., 1] >= 165) & (hsv[..., 2] >= 195))
        fire_p = float(np.mean(fire_m) * 100.0)
        fire_areas.append(fire_p)
        smoke_m = ((hsv[..., 1] < 38) & (hsv[..., 2] >= 165) & (hsv[..., 2] <= 232))
        smoke_areas.append(float(np.mean(smoke_m[: int(320 * 0.62), :]) * 100.0))
        xray_m = ((hsv[..., 0] >= 84) & (hsv[..., 0] <= 112) & (hsv[..., 1] >= 90) & (hsv[..., 2] >= 145))
        xray_areas.append(float(np.mean(xray_m[: int(320 * 0.66), :]) * 100.0))

        # Bright spark spike
        bright_p = float(np.mean(gray[: int(320 * 0.65), :] > 246) * 100.0)
        if bright_p > 0.45 and (not spark_times or t - spark_times[-1] > 0.6):
            spark_times.append(round(t, 2))

        # Yellow callout edge-trigger
        y_on = float(np.mean((hsv[: int(320 * 0.58), :, 0] >= 18) & (hsv[: int(320 * 0.58), :, 0] <= 34) & (hsv[: int(320 * 0.58), :, 1] >= 140) & (hsv[: int(320 * 0.58), :, 2] >= 180)) * 100.0) > 0.5
        if y_on and not prev_y_on:
            interrupt_times.append(round(t, 2))
        prev_y_on = y_on

        if prev_gray is not None and prev_hist is not None:
            mad = float(np.mean(np.abs(gray.astype(np.float32) - prev_gray.astype(np.float32))))
            corr = float(cv2.compareHist(prev_hist, hist, cv2.HISTCMP_CORREL))
            is_cut = (mad > 32.0 and corr < 0.72) or (corr < 0.45 and mad > 18.0)
            is_punch = (not is_cut) and mad > 21.0 and corr < 0.88
            if is_cut and (not cut_times or t - cut_times[-1] >= 0.45):
                cut_times.append(round(t, 2))
                interrupt_times.append(round(t, 2))
            elif is_punch and (not interrupt_times or t - interrupt_times[-1] >= 0.8):
                interrupt_times.append(round(t, 2))

        # Detailed typography & composition every ~1.25s
        if sample_idx % 5 == 0:
            ty = measure_typography_on_frame(bgr)
            if ty["caption"]:
                caps.append(ty["caption"])
            if ty["callout"]:
                callouts.append(ty["callout"])
            acc_y.append(ty["accent_pct"]["yellow"])
            acc_r.append(ty["accent_pct"]["red"])
            acc_c.append(ty["accent_pct"]["cyan"])
            acc_g.append(ty["accent_pct"]["green"])

            cm = measure_composition(bgr)
            comps.append(cm)
            scale_counts[cm["shot_scale"]] += 1

        prev_gray = gray
        prev_hist = hist
        sample_idx += 1

    cap.release()

    # Deduplicate pattern interrupts closer than 0.6s
    interrupt_times = sorted(interrupt_times)
    dedup_int: list[float] = []
    for t in interrupt_times:
        if not dedup_int or t - dedup_int[-1] >= 0.6:
            dedup_int.append(t)
    gaps = [round(dedup_int[i] - dedup_int[i - 1], 2) for i in range(1, len(dedup_int))]

    total_comps = max(1, len(comps))
    out = {
        "id": args.id,
        "width": width,
        "height": height,
        "fps": round(fps, 3),
        "duration_s": round(duration, 2),
        "audio_design": audio_stats,
        "pattern_interrupts": {
            "count": len(dedup_int),
            "events_per_min": round(len(dedup_int) / max(0.05, duration / 60.0), 1),
            "gap_median_s": round(float(np.median(gaps)), 2) if gaps else round(duration, 2),
            "gap_p25_s": round(float(np.percentile(gaps, 25)), 2) if gaps else None,
            "gap_p75_s": round(float(np.percentile(gaps, 75)), 2) if gaps else None,
        },
        "facial_acting": acting_stats,
        "typography": {
            "caption_samples": len(caps),
            "caption_y_center_pct": round(float(np.median([c["y_center_pct"] for c in caps])), 1) if caps else None,
            "caption_height_pct": round(float(np.median([c["height_pct"] for c in caps])), 2) if caps else None,
            "caption_stroke_px_1080w": round(float(np.median([c["stroke_px_1080w"] for c in caps])), 1) if caps else None,
            "callout_samples": len(callouts),
            "callout_y_center_pct": round(float(np.median([c["y_center_pct"] for c in callouts])), 1) if callouts else None,
            "callout_height_pct": round(float(np.median([c["height_pct"] for c in callouts])), 2) if callouts else None,
            "callout_width_pct": round(float(np.median([c["width_pct"] for c in callouts])), 1) if callouts else None,
            "accent_yellow_pct": round(float(np.mean(acc_y)), 2) if acc_y else 0.0,
            "accent_red_pct": round(float(np.mean(acc_r)), 2) if acc_r else 0.0,
            "accent_cyan_pct": round(float(np.mean(acc_c)), 2) if acc_c else 0.0,
            "accent_green_pct": round(float(np.mean(acc_g)), 2) if acc_g else 0.0,
        },
        "composition": {
            "sky_top_pct": round(float(np.median([c["sky_top_pct"] for c in comps])), 1) if comps else 0.0,
            "hero_height_pct": round(float(np.median([c["hero_height_pct"] for c in comps])), 1) if comps else 0.0,
            "hero_area_pct": round(float(np.median([c["hero_area_pct"] for c in comps])), 1) if comps else 0.0,
            "hero_center_y_pct": round(float(np.median([c["hero_center_y_pct"] for c in comps])), 1) if comps else 50.0,
            "shot_scale_pct": {k: round(v / total_comps * 100.0, 1) for k, v in scale_counts.items()},
        },
        "vfx": {
            "fire_frame_presence_pct": round(float(np.mean([x > 0.35 for x in fire_areas]) * 100.0), 1) if fire_areas else 0.0,
            "fire_area_p90_pct": round(float(np.percentile(fire_areas, 90)), 2) if fire_areas else 0.0,
            "smoke_area_median_pct": round(float(np.median(smoke_areas)), 1) if smoke_areas else 0.0,
            "xray_cyan_presence_pct": round(float(np.mean([x > 2.0 for x in xray_areas]) * 100.0), 1) if xray_areas else 0.0,
            "spark_flash_per_min": round(len(spark_times) / max(0.05, duration / 60.0), 1),
        },
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"[OK] {args.id} -> {args.out}")


if __name__ == "__main__":
    main()
