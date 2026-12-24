#!/usr/bin/env python3
"""Deep native-FPS motion style extractor for a single reference Short.

Separates TRUE camera motion from INDEPENDENT foreground subject/prop motion
using sparse LK optical flow + RANSAC affine background estimation at native FPS
(e.g. 60 fps = 16.7 ms precision — no coarse 0.25 s binning).

Measures:
1. Camera motion (pure background RANSAC): speed (% w/s), hold %, zoom/pan/roll %,
   high-freq shake/drift RMS, exact move duration (s), normalized 10-bin velocity curve,
   ramp-up vs settle %, easing class.
2. Subject / character mechanics (camera-compensated residual): animation cadence
   (true 60fps 'on 1s' vs stepped 'on 2s'/'on 3s' / hold %), action burst duration & rate,
   normalized attack/peak/settle curve, rebound/overshoot rate, travel speed, fg area %.
3. Caption & Yellow Callout UI motion: caption update rate (changes/s), caption hold (s),
   transition frames (ms), yellow comic callout pop-in frames (ms), overshoot ratio,
   on-screen hold duration (s).
4. Audio-to-Motion sync: cross-correlation between 60Hz voice onset energy and
   (a) camera move starts / cuts, (b) foreground action spikes -> lead/lag in ms.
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


def extract_audio_rms(video_path: Path, fps: float, total_duration: float) -> np.ndarray | None:
    """Decode audio via ffmpeg to 16kHz mono float32 PCM and bin RMS to video frame rate."""
    sr = 16000
    res = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(video_path), "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
        capture_output=True,
    )
    if res.returncode != 0 or len(res.stdout) < sr * 2:
        return None
    pcm = np.frombuffer(res.stdout, dtype=np.float32)
    win = max(1, int(round(sr / fps)))
    n_frames = max(1, min(int(round(total_duration * fps)), len(pcm) // win))
    trimmed = pcm[: n_frames * win].reshape(n_frames, win)
    rms = np.sqrt(np.mean(trimmed * trimmed, axis=1) + 1e-12)
    return rms


def resample_curve(arr: np.ndarray, bins: int = 10) -> list[float]:
    if arr.size < 2:
        return [0.0] * bins
    x_old = np.linspace(0.0, 1.0, arr.size)
    x_new = np.linspace(0.0, 1.0, bins)
    y = np.interp(x_new, x_old, arr)
    mx = float(np.max(y))
    if mx > 1e-6:
        y = y / mx
    return [round(float(v), 3) for v in y]


def classify_easing_curve(curve: list[float]) -> tuple[str, float, float]:
    """Return (label, peak_pos_0_to_1, mid_to_edge_ratio)."""
    if not curve or len(curve) < 5 or max(curve) <= 0:
        return "unknown", 0.5, 1.0
    arr = np.array(curve, dtype=np.float32)
    peak_idx = int(np.argmax(arr))
    peak_pos = peak_idx / max(1, len(arr) - 1)
    edges = max(0.05, float((arr[0] + arr[-1]) * 0.5))
    mid = float(np.mean(arr[2:-2]))
    ratio = mid / edges
    if ratio < 1.12 and float(np.std(arr)) < 0.16:
        return "linear / constant drift", round(peak_pos, 2), round(ratio, 2)
    if peak_pos <= 0.28:
        return "ease-out / snappy attack", round(peak_pos, 2), round(ratio, 2)
    if peak_pos >= 0.72:
        return "ease-in / accelerating", round(peak_pos, 2), round(ratio, 2)
    return "ease-in-out / smooth bell", round(peak_pos, 2), round(ratio, 2)


def detect_step_cadence(diffs: np.ndarray) -> dict:
    """Measure whether animation updates every frame (on 1s) or holds duplicate frames (on 2s/3s)."""
    if diffs.size < 30:
        return {"held_frame_pct": 0.0, "effective_fps_ratio": 1.0, "dominant_stride": 1, "cadence_label": "unknown"}
    med = float(np.median(diffs))
    # Near-zero residual frame diff relative to typical motion means a held/duplicate frame
    thr = max(0.18, min(0.8, med * 0.22))
    is_held = diffs < thr
    held_pct = float(np.mean(is_held) * 100.0)

    # Measure run lengths between non-held updates
    update_idx = np.where(~is_held)[0]
    if update_idx.size >= 8:
        strides = np.diff(update_idx)
        strides = strides[(strides >= 1) & (strides <= 10)]
        dom = int(round(float(np.median(strides)))) if strides.size > 0 else 1
        on1_pct = float(np.mean(strides == 1) * 100.0) if strides.size > 0 else 0.0
        on2_pct = float(np.mean(strides == 2) * 100.0) if strides.size > 0 else 0.0
        on3p_pct = float(np.mean(strides >= 3) * 100.0) if strides.size > 0 else 0.0
    else:
        dom, on1_pct, on2_pct, on3p_pct = 1, 0.0, 0.0, 0.0

    if dom == 1 and held_pct < 20.0:
        lbl = "on 1s (smooth native FPS)"
    elif dom == 2 or (on2_pct >= 30.0):
        lbl = "on 2s (stepped 2-frame holds)"
    elif dom >= 3:
        lbl = f"on {dom}s (limited/stepped holds)"
    else:
        lbl = "mixed (smooth + holds)"

    return {
        "held_frame_pct": round(held_pct, 1),
        "dominant_stride": dom,
        "on_1s_pct": round(on1_pct, 1),
        "on_2s_pct": round(on2_pct, 1),
        "on_3plus_pct": round(on3p_pct, 1),
        "effective_fps_ratio": round(max(0.05, 1.0 - held_pct / 100.0), 2),
        "cadence_label": lbl,
    }


def segment_runs(active: np.ndarray, fps: float, min_frames: int = 4, max_gap: int = 2) -> list[tuple[int, int]]:
    """Return list of (start, end_excl) frame ranges bridging tiny <= max_gap frame dips."""
    arr = active.astype(bool).copy()
    n = arr.size
    # Bridge tiny gaps
    i = 0
    while i < n:
        if not arr[i]:
            j = i
            while j < n and not arr[j]:
                j += 1
            if i > 0 and j < n and (j - i) <= max_gap:
                arr[i:j] = True
            i = j
        else:
            i += 1
    runs = []
    i = 0
    while i < n:
        if arr[i]:
            j = i
            while j < n and arr[j]:
                j += 1
            if (j - i) >= min_frames:
                runs.append((i, j))
            i = j
        else:
            i += 1
    return runs


def xcorr_best_lag_ms(sig_a: np.ndarray, sig_b: np.ndarray, fps: float, max_lag_s: float = 0.5) -> dict:
    """Best lag in ms where sig_b shifts relative to sig_a (positive = sig_b happens AFTER sig_a)."""
    if sig_a.size < int(fps * 2) or sig_b.size != sig_a.size:
        return {"lag_ms": None, "corr": None}
    a = sig_a - float(np.mean(sig_a))
    b = sig_b - float(np.mean(sig_b))
    sa = float(np.std(a))
    sb = float(np.std(b))
    if sa < 1e-6 or sb < 1e-6:
        return {"lag_ms": None, "corr": None}
    a /= sa
    b /= sb
    max_lag = int(round(max_lag_s * fps))
    best_c = -1.0
    best_lag = 0
    for lag in range(-max_lag, max_lag + 1):
        if lag >= 0:
            c = float(np.mean(a[: a.size - lag] * b[lag:]))
        else:
            c = float(np.mean(a[-lag:] * b[: b.size + lag]))
        if c > best_c:
            best_c = c
            best_lag = lag
    return {
        "lag_ms": round(best_lag / fps * 1000.0, 1),
        "corr": round(best_c, 3),
    }


def analyze_window(cap: cv2.VideoCapture, start_f: int, n_frames: int, fps: float, rms_slice: np.ndarray | None) -> dict:
    """Analyze a contiguous native-FPS window with RANSAC camera/foreground separation."""
    W, H = 192, 342
    cap.set(cv2.CAP_PROP_POS_FRAMES, start_f)

    cam_speeds: list[float] = []
    cam_dx_list: list[float] = []
    cam_dy_list: list[float] = []
    cam_zoom_list: list[float] = []
    cam_roll_list: list[float] = []
    cam_is_cut: list[bool] = []
    fg_energy: list[float] = []
    fg_area_pct: list[float] = []
    fg_centroid_speed: list[float] = []

    # UI tracking
    cap_diffs: list[float] = []
    yellow_area: list[float] = []
    yellow_bbox_w: list[float] = []

    prev_gray = None
    prev_cap_roi = None
    prev_centroid = None
    lk_params = dict(winSize=(17, 17), maxLevel=3, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.03))

    for idx in range(n_frames):
        ok, bgr = cap.read()
        if not ok:
            break
        small = cv2.resize(bgr, (W, H), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)

        # Caption band: lower-center high-contrast text (62%..79% height)
        cap_roi = gray[int(H * 0.62) : int(H * 0.79), int(W * 0.08) : int(W * 0.92)]
        cap_white = (cap_roi > 220).astype(np.float32)

        # Yellow comic callout detector (upper 58% of frame)
        y_top = hsv[: int(H * 0.58), :]
        ymask = ((y_top[..., 0] >= 18) & (y_top[..., 0] <= 34) & (y_top[..., 1] >= 135) & (y_top[..., 2] >= 175)).astype(np.uint8)
        ymask = cv2.morphologyEx(ymask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        y_area_val = float(ymask.mean() * 100.0)
        yellow_area.append(y_area_val)
        if y_area_val > 0.35:
            ys, xs = np.where(ymask > 0)
            yellow_bbox_w.append(float((xs.max() - xs.min() + 1) / W * 100.0))
        else:
            yellow_bbox_w.append(0.0)

        if prev_gray is not None:
            mad_all = float(np.mean(np.abs(gray.astype(np.float32) - prev_gray.astype(np.float32))))
            is_cut = mad_all > 34.0
            cam_is_cut.append(is_cut)

            # Caption binary change
            cdiff = float(np.mean(np.abs(cap_white - prev_cap_roi)) * 100.0)
            cap_diffs.append(cdiff)

            if is_cut:
                cam_speeds.append(0.0)
                cam_dx_list.append(0.0)
                cam_dy_list.append(0.0)
                cam_zoom_list.append(0.0)
                cam_roll_list.append(0.0)
                fg_energy.append(0.0)
                fg_area_pct.append(0.0)
                fg_centroid_speed.append(0.0)
                prev_centroid = None
            else:
                # 1. Sparse LK + RANSAC affine for TRUE camera motion (ignore caption band)
                feat_mask = np.zeros_like(prev_gray)
                feat_mask[: int(H * 0.62), :] = 255
                feat_mask[int(H * 0.80) :, :] = 255
                pts0 = cv2.goodFeaturesToTrack(prev_gray, maxCorners=220, qualityLevel=0.02, minDistance=8, mask=feat_mask)

                dx_pct, dy_pct, zoom_pct, roll_deg = 0.0, 0.0, 0.0, 0.0
                warped_prev = prev_gray
                if pts0 is not None and len(pts0) >= 12:
                    pts1, st, _ = cv2.calcOpticalFlowPyrLK(prev_gray, gray, pts0, None, **lk_params)
                    good0 = pts0[st.ravel() == 1]
                    good1 = pts1[st.ravel() == 1]
                    if len(good0) >= 10:
                        M, inliers = cv2.estimateAffinePartial2D(
                            good0, good1, method=cv2.RANSAC, ransacReprojThreshold=1.8, maxIters=400
                        )
                        if M is not None:
                            scale = math.hypot(float(M[0, 0]), float(M[1, 0]))
                            angle = math.degrees(math.atan2(float(M[1, 0]), float(M[0, 0])))
                            # Evaluate translation at frame center
                            cx, cy = W * 0.5, H * 0.5
                            tx = (M[0, 0] * cx + M[0, 1] * cy + M[0, 2]) - cx
                            ty = (M[1, 0] * cx + M[1, 1] * cy + M[1, 2]) - cy
                            # Clamp wild RANSAC fits
                            if abs(tx) < W * 0.18 and abs(ty) < H * 0.18 and 0.82 < scale < 1.18:
                                dx_pct = float(-tx / W * 100.0 * fps)
                                dy_pct = float(-ty / H * 100.0 * fps)
                                zoom_pct = float((scale - 1.0) * 100.0 * fps)
                                roll_deg = float(angle * fps)
                                warped_prev = cv2.warpAffine(prev_gray, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

                speed_pct = math.hypot(dx_pct, dy_pct) + abs(zoom_pct) * 0.65
                cam_speeds.append(speed_pct)
                cam_dx_list.append(dx_pct)
                cam_dy_list.append(dy_pct)
                cam_zoom_list.append(zoom_pct)
                cam_roll_list.append(roll_deg)

                # 2. TRUE camera-compensated foreground residual (subject/prop/character motion!)
                top_mask_h = int(H * 0.62)
                resid = np.abs(gray[:top_mask_h, :].astype(np.float32) - warped_prev[:top_mask_h, :].astype(np.float32))
                # Exclude border pixels warped in by camera motion
                resid = resid[4:-4, 4:-4]
                fg_e = float(np.mean(resid))
                fg_mask = (resid > 14.0).astype(np.uint8)
                fg_mask = cv2.morphologyEx(fg_mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
                area_p = float(fg_mask.mean() * 100.0)
                fg_energy.append(fg_e)
                fg_area_pct.append(area_p)

                if area_p > 0.45:
                    ys, xs = np.where(fg_mask > 0)
                    cent = (float(np.mean(xs)), float(np.mean(ys)))
                    if prev_centroid is not None:
                        cspd = math.hypot(cent[0] - prev_centroid[0], cent[1] - prev_centroid[1]) / W * 100.0 * fps
                        fg_centroid_speed.append(min(cspd, 250.0))
                    else:
                        fg_centroid_speed.append(0.0)
                    prev_centroid = cent
                else:
                    fg_centroid_speed.append(0.0)
                    prev_centroid = None

        prev_gray = gray
        prev_cap_roi = cap_white

    cam_spd = np.array(cam_speeds, dtype=np.float32)
    fg_e_arr = np.array(fg_energy, dtype=np.float32)
    cuts_arr = np.array(cam_is_cut, dtype=bool)
    cap_d_arr = np.array(cap_diffs, dtype=np.float32)
    y_area_arr = np.array(yellow_area, dtype=np.float32)
    y_w_arr = np.array(yellow_bbox_w, dtype=np.float32)

    # Smooth camera speed slightly (~50ms box) for move segmentation
    win_k = max(3, int(round(fps * 0.05)))
    cam_smooth = np.convolve(cam_spd, np.ones(win_k) / win_k, mode="same") if cam_spd.size >= win_k else cam_spd
    cam_active = (cam_smooth >= 1.8) & (~cuts_arr)
    move_runs = segment_runs(cam_active, fps, min_frames=max(6, int(round(fps * 0.14))), max_gap=max(2, int(round(fps * 0.05))))

    move_durs_s = []
    move_curves = []
    for s, e in move_runs:
        move_durs_s.append((e - s) / fps)
        seg = cam_smooth[s:e]
        if seg.size >= 8:
            move_curves.append(resample_curve(seg, 10))

    # High-freq camera shake / micro-drift (> ~3 Hz residual)
    low_k = max(5, int(round(fps * 0.25)) | 1)
    cam_low = np.convolve(cam_spd, np.ones(low_k) / low_k, mode="same") if cam_spd.size >= low_k else cam_spd
    shake_rms = float(np.sqrt(np.mean((cam_spd - cam_low) ** 2))) if cam_spd.size > 0 else 0.0

    # Foreground action bursts
    fg_med = float(np.median(fg_e_arr)) if fg_e_arr.size > 0 else 0.0
    fg_thr = max(1.15, fg_med * 1.45)
    fg_active = (fg_e_arr >= fg_thr) & (~cuts_arr)
    burst_runs = segment_runs(fg_active, fps, min_frames=max(3, int(round(fps * 0.08))), max_gap=max(2, int(round(fps * 0.04))))
    burst_durs_s = []
    burst_curves = []
    overshoot_hits = 0
    overshoot_trials = 0
    pause_durs_s = []
    prev_end = None
    for s, e in burst_runs:
        burst_durs_s.append((e - s) / fps)
        if prev_end is not None and s > prev_end:
            pause_durs_s.append((s - prev_end) / fps)
        prev_end = e
        seg = fg_e_arr[s:e]
        if seg.size >= 6:
            burst_curves.append(resample_curve(seg, 10))
            # Check rebound/overshoot: secondary local peak >= 25% of main peak after dropping below 60%
            pk = int(np.argmax(seg))
            if pk < seg.size - 3:
                overshoot_trials += 1
                tail = seg[pk + 1 :]
                dip = int(np.argmin(tail))
                if dip < tail.size - 1 and tail[dip] < seg[pk] * 0.62 and float(np.max(tail[dip + 1 :])) > tail[dip] + seg[pk] * 0.16:
                    overshoot_hits += 1

    # Caption transitions
    cap_change_mask = cap_d_arr > 0.75
    cap_runs = segment_runs(cap_change_mask, fps, min_frames=1, max_gap=1)
    cap_trans_frames = [e - s for s, e in cap_runs if (e - s) <= int(fps * 0.6)]
    cap_holds_s = []
    for i in range(1, len(cap_runs)):
        gap = (cap_runs[i][0] - cap_runs[i - 1][1]) / fps
        if 0.08 <= gap <= 4.0:
            cap_holds_s.append(gap)

    # Yellow comic callout pop-in & overshoot measurement
    y_present = y_area_arr > 0.45
    y_runs = segment_runs(y_present, fps, min_frames=max(8, int(round(fps * 0.25))), max_gap=2)
    callout_holds_s = []
    callout_pop_frames = []
    callout_overshoots = []
    for s, e in y_runs:
        dur_s = (e - s) / fps
        if 0.35 <= dur_s <= 6.5:
            callout_holds_s.append(dur_s)
            widths = y_w_arr[s:e]
            if widths.size >= 14:
                settled = float(np.median(widths[widths.size // 3 : int(widths.size * 0.8)]))
                if settled > 5.0:
                    peak = float(np.max(widths[: max(6, int(fps * 0.45))]))
                    ratio = peak / settled
                    if 0.9 <= ratio <= 2.2:
                        callout_overshoots.append(ratio)
                    # frames to reach 90% of settled width
                    reach = np.where(widths >= settled * 0.9)[0]
                    if reach.size > 0 and reach[0] <= int(fps * 0.45):
                        callout_pop_frames.append(int(reach[0] + 1))

    # Audio-to-motion sync lag (use voice onset = positive derivative of RMS envelope)
    cam_sync = {"lag_ms": None, "corr": None}
    fg_sync = {"lag_ms": None, "corr": None}
    if rms_slice is not None and rms_slice.size >= cam_spd.size + 1:
        rms_a = rms_slice[: cam_spd.size + 1]
        onset = np.maximum(0.0, np.diff(rms_a))
        cam_sync = xcorr_best_lag_ms(onset, cam_smooth, fps, max_lag_s=0.45)
        fg_sync = xcorr_best_lag_ms(onset, fg_e_arr, fps, max_lag_s=0.45)

    return {
        "frames": int(cam_spd.size),
        "cam_speeds": cam_spd.tolist(),
        "cam_hold_pct": round(float(np.mean(cam_smooth < 1.8) * 100.0), 1) if cam_smooth.size else 0.0,
        "cam_dx_abs": [abs(v) for v in cam_dx_list],
        "cam_dy_abs": [abs(v) for v in cam_dy_list],
        "cam_zoom_abs": [abs(v) for v in cam_zoom_list],
        "cam_roll_abs": [abs(v) for v in cam_roll_list],
        "shake_rms_pct_w_s": round(shake_rms, 2),
        "move_durs_s": move_durs_s,
        "move_curves": move_curves,
        "fg_energy": fg_e_arr.tolist(),
        "fg_area_pct": fg_area_pct,
        "fg_centroid_speed": fg_centroid_speed,
        "burst_durs_s": burst_durs_s,
        "pause_durs_s": pause_durs_s,
        "burst_curves": burst_curves,
        "overshoot_hits": overshoot_hits,
        "overshoot_trials": overshoot_trials,
        "cap_trans_frames": cap_trans_frames,
        "cap_holds_s": cap_holds_s,
        "cap_events": len(cap_runs),
        "callout_holds_s": callout_holds_s,
        "callout_pop_frames": callout_pop_frames,
        "callout_overshoots": callout_overshoots,
        "cam_sync": cam_sync,
        "fg_sync": fg_sync,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Deep native-FPS motion style analyzer")
    parser.add_argument("video", help="Path to reference video file")
    parser.add_argument("--id", required=True, help="Short video identifier")
    parser.add_argument("--out", required=True, help="Output JSON path")
    parser.add_argument("--windows", type=int, default=6, help="Number of native-FPS windows across video")
    parser.add_argument("--window-s", type=float, default=8.0, help="Duration of each native-FPS window in seconds")
    args = parser.parse_args()

    vp = Path(args.video)
    probe = probe_video(vp)
    vs = next(s for s in probe["streams"] if s.get("codec_type") == "video")
    width, height = int(vs["width"]), int(vs["height"])
    num, den = vs.get("r_frame_rate", "60/1").split("/")
    fps = float(num) / max(1.0, float(den))
    duration = float(vs.get("duration") or probe.get("format", {}).get("duration") or 0.0)

    rms = extract_audio_rms(vp, fps, duration)
    win_frames = max(60, int(round(fps * args.window_s)))
    total_frames = max(win_frames, int(round(duration * fps)))

    # Spread windows evenly avoiding very first/last 0.5s
    max_start = max(0, total_frames - win_frames - int(fps * 0.5))
    min_start = min(int(fps * 0.5), max_start)
    if args.windows <= 1 or max_start <= min_start:
        starts = [min_start]
    else:
        starts = [int(round(v)) for v in np.linspace(min_start, max_start, args.windows)]

    cap = cv2.VideoCapture(str(vp))
    win_results = []
    for sf in starts:
        rms_slice = rms[sf : sf + win_frames] if rms is not None and sf + win_frames <= rms.size else None
        win_results.append(analyze_window(cap, sf, win_frames, fps, rms_slice))
    cap.release()

    # Merge window results cleanly
    all_cam_spd = np.array([v for w in win_results for v in w["cam_speeds"]], dtype=np.float32)
    all_dx = np.array([v for w in win_results for v in w["cam_dx_abs"]], dtype=np.float32)
    all_dy = np.array([v for w in win_results for v in w["cam_dy_abs"]], dtype=np.float32)
    all_zoom = np.array([v for w in win_results for v in w["cam_zoom_abs"]], dtype=np.float32)
    all_roll = np.array([v for w in win_results for v in w["cam_roll_abs"]], dtype=np.float32)
    all_move_durs = [v for w in win_results for v in w["move_durs_s"]]
    all_move_curves = [c for w in win_results for c in w["move_curves"]]

    all_fg_e = np.array([v for w in win_results for v in w["fg_energy"]], dtype=np.float32)
    all_fg_area = np.array([v for w in win_results for v in w["fg_area_pct"]], dtype=np.float32)
    all_fg_cspd = np.array([v for w in win_results for v in w["fg_centroid_speed"] if v > 0.1], dtype=np.float32)
    all_burst_durs = [v for w in win_results for v in w["burst_durs_s"]]
    all_pause_durs = [v for w in win_results for v in w["pause_durs_s"]]
    all_burst_curves = [c for w in win_results for c in w["burst_curves"]]
    ov_hits = sum(w["overshoot_hits"] for w in win_results)
    ov_trials = sum(w["overshoot_trials"] for w in win_results)

    analyzed_frames = sum(w["frames"] for w in win_results)
    analyzed_s = analyzed_frames / max(1.0, fps)

    avg_move_curve = np.mean(np.array(all_move_curves), axis=0).round(3).tolist() if all_move_curves else [0.0] * 10
    avg_burst_curve = np.mean(np.array(all_burst_curves), axis=0).round(3).tolist() if all_burst_curves else [0.0] * 10
    cam_ease_lbl, cam_peak_pos, cam_mid_edge = classify_easing_curve(avg_move_curve)
    fg_ease_lbl, fg_peak_pos, fg_mid_edge = classify_easing_curve(avg_burst_curve)

    # Pure camera component share
    dx_m, dy_m, zm_m = float(np.mean(all_dx)), float(np.mean(all_dy)), float(np.mean(all_zoom))
    tot_c = dx_m + dy_m + zm_m + 1e-6

    cadence = detect_step_cadence(all_fg_e)

    # UI timing
    cap_trans = [v for w in win_results for v in w["cap_trans_frames"]]
    cap_holds = [v for w in win_results for v in w["cap_holds_s"]]
    cap_events = sum(w["cap_events"] for w in win_results)
    c_holds = [v for w in win_results for v in w["callout_holds_s"]]
    c_pops = [v for w in win_results for v in w["callout_pop_frames"]]
    c_ovs = [v for w in win_results for v in w["callout_overshoots"]]

    # Audio-to-motion lag (median across windows with positive onset-to-motion correlation)
    cam_lags = [w["cam_sync"]["lag_ms"] for w in win_results if w["cam_sync"]["lag_ms"] is not None and (w["cam_sync"]["corr"] or 0) >= 0.04]
    fg_lags = [w["fg_sync"]["lag_ms"] for w in win_results if w["fg_sync"]["lag_ms"] is not None and (w["fg_sync"]["corr"] or 0) >= 0.04]

    out = {
        "id": args.id,
        "width": width,
        "height": height,
        "fps": round(fps, 3),
        "duration_s": round(duration, 2),
        "analyzed_s": round(analyzed_s, 2),
        "analyzed_frames": int(analyzed_frames),
        "camera_pure": {
            "speed_median_pct_w_s": round(float(np.median(all_cam_spd)), 2) if all_cam_spd.size else 0.0,
            "speed_p90_pct_w_s": round(float(np.percentile(all_cam_spd, 90)), 2) if all_cam_spd.size else 0.0,
            "hold_static_pct": round(float(np.mean([w["cam_hold_pct"] for w in win_results])), 1),
            "pan_x_share_pct": round(dx_m / tot_c * 100.0, 1),
            "tilt_y_share_pct": round(dy_m / tot_c * 100.0, 1),
            "zoom_z_share_pct": round(zm_m / tot_c * 100.0, 1),
            "roll_median_deg_s": round(float(np.median(all_roll)), 2) if all_roll.size else 0.0,
            "shake_rms_pct_w_s": round(float(np.median([w["shake_rms_pct_w_s"] for w in win_results])), 2),
            "move_count": len(all_move_durs),
            "one_move_median_s": round(float(np.median(all_move_durs)), 3) if all_move_durs else 0.0,
            "one_move_p25_s": round(float(np.percentile(all_move_durs, 25)), 3) if all_move_durs else 0.0,
            "one_move_p75_s": round(float(np.percentile(all_move_durs, 75)), 3) if all_move_durs else 0.0,
            "one_move_max_s": round(float(np.max(all_move_durs)), 3) if all_move_durs else 0.0,
            "easing_label": cam_ease_lbl,
            "easing_peak_pos": cam_peak_pos,
            "easing_mid_to_edge": cam_mid_edge,
            "velocity_curve_10": avg_move_curve,
        },
        "subject_motion": {
            "cadence": cadence,
            "residual_energy_median": round(float(np.median(all_fg_e)), 2) if all_fg_e.size else 0.0,
            "residual_energy_p90": round(float(np.percentile(all_fg_e, 90)), 2) if all_fg_e.size else 0.0,
            "moving_area_median_pct": round(float(np.median(all_fg_area)), 2) if all_fg_area.size else 0.0,
            "moving_area_p90_pct": round(float(np.percentile(all_fg_area, 90)), 2) if all_fg_area.size else 0.0,
            "centroid_speed_median_pct_w_s": round(float(np.median(all_fg_cspd)), 1) if all_fg_cspd.size else 0.0,
            "burst_count": len(all_burst_durs),
            "bursts_per_min": round(len(all_burst_durs) / max(0.05, analyzed_s / 60.0), 1),
            "burst_duration_median_s": round(float(np.median(all_burst_durs)), 3) if all_burst_durs else 0.0,
            "pause_between_bursts_s": round(float(np.median(all_pause_durs)), 3) if all_pause_durs else 0.0,
            "overshoot_rebound_pct": round(ov_hits / max(1, ov_trials) * 100.0, 1),
            "action_curve_label": fg_ease_lbl,
            "action_peak_pos": fg_peak_pos,
            "action_velocity_curve_10": avg_burst_curve,
        },
        "ui_motion": {
            "caption_changes_per_s": round(cap_events / max(0.1, analyzed_s), 2),
            "caption_hold_median_s": round(float(np.median(cap_holds)), 3) if cap_holds else None,
            "caption_transition_median_frames": round(float(np.median(cap_trans)), 1) if cap_trans else None,
            "caption_transition_median_ms": round(float(np.median(cap_trans)) / fps * 1000.0, 1) if cap_trans else None,
            "callout_events": len(c_holds),
            "callout_hold_median_s": round(float(np.median(c_holds)), 2) if c_holds else None,
            "callout_pop_median_frames": round(float(np.median(c_pops)), 1) if c_pops else None,
            "callout_pop_median_ms": round(float(np.median(c_pops)) / fps * 1000.0, 1) if c_pops else None,
            "callout_overshoot_ratio": round(float(np.median(c_ovs)), 2) if c_ovs else None,
        },
        "audio_sync": {
            "camera_lag_median_ms": round(float(np.median(cam_lags)), 1) if cam_lags else None,
            "subject_lag_median_ms": round(float(np.median(fg_lags)), 1) if fg_lags else None,
        },
    }

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"[OK] {args.id}: analyzed {analyzed_frames} frames @ {fps:.1f}fps -> {args.out}")


if __name__ == "__main__":
    main()
