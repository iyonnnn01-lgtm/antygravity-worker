#!/usr/bin/env python3
"""Aggregate per-video native-FPS motion measurements into MOTION.md + references/motion_numbers.json."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np


def med(vals: list[float | None], digits: int = 2) -> float | None:
    clean = [float(v) for v in vals if v is not None]
    return round(float(np.median(clean)), digits) if clean else None


def iqr(vals: list[float | None], digits: int = 2) -> list[float]:
    clean = [float(v) for v in vals if v is not None]
    if not clean:
        return [0.0, 0.0]
    p25, p75 = np.percentile(clean, [25, 75])
    return [round(float(p25), digits), round(float(p75), digits)]


def ascii_curve(curve: list[float], width: int = 10) -> str:
    blocks = "▁▂▃▄▅▆▇█"
    out = []
    for v in curve[:width]:
        idx = int(max(0, min(len(blocks) - 1, round(v * (len(blocks) - 1)))))
        out.append(blocks[idx])
    return "".join(out)


def main() -> None:
    parser = argparse.ArgumentParser(description="Aggregate deep motion JSONs into MOTION.md")
    parser.add_argument("--in-dir", required=True)
    parser.add_argument("--out-md", default="MOTION.md")
    parser.add_argument("--out-json", default="references/motion_numbers.json")
    args = parser.parse_args()

    files = sorted(Path(args.in_dir).rglob("*.json"))
    videos = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    if not videos:
        raise SystemExit(f"No JSON files found in {args.in_dir}")

    n = len(videos)
    fps_top = Counter(round(float(v["fps"])) for v in videos).most_common(1)[0][0]
    total_frames = sum(int(v["analyzed_frames"]) for v in videos)
    total_s = round(sum(float(v["analyzed_s"]) for v in videos), 1)

    cams = [v["camera_pure"] for v in videos]
    subs = [v["subject_motion"] for v in videos]
    uis = [v["ui_motion"] for v in videos]
    syns = [v["audio_sync"] for v in videos]

    cam_curve = np.mean(np.array([c["velocity_curve_10"] for c in cams]), axis=0).round(3).tolist()
    fg_curve = np.mean(np.array([s["action_velocity_curve_10"] for s in subs]), axis=0).round(3).tolist()
    cam_ease_top = Counter(c["easing_label"] for c in cams).most_common(1)[0][0]
    fg_ease_top = Counter(s["action_curve_label"] for s in subs).most_common(1)[0][0]
    cadence_top = Counter(s["cadence"]["cadence_label"] for s in subs).most_common(1)[0][0]

    agg = {
        "shorts_count": n,
        "native_fps": fps_top,
        "analyzed_frames": total_frames,
        "analyzed_seconds": total_s,
        "camera_pure": {
            "speed_median_pct_w_s": med([c["speed_median_pct_w_s"] for c in cams], 2),
            "speed_p90_pct_w_s": med([c["speed_p90_pct_w_s"] for c in cams], 2),
            "hold_static_pct": med([c["hold_static_pct"] for c in cams], 1),
            "pan_x_share_pct": med([c["pan_x_share_pct"] for c in cams], 1),
            "tilt_y_share_pct": med([c["tilt_y_share_pct"] for c in cams], 1),
            "zoom_z_share_pct": med([c["zoom_z_share_pct"] for c in cams], 1),
            "roll_median_deg_s": med([c["roll_median_deg_s"] for c in cams], 2),
            "shake_rms_pct_w_s": med([c["shake_rms_pct_w_s"] for c in cams], 2),
            "one_move_median_s": med([c["one_move_median_s"] for c in cams], 3),
            "one_move_iqr_s": iqr([c["one_move_median_s"] for c in cams], 3),
            "one_move_max_median_s": med([c["one_move_max_s"] for c in cams], 2),
            "easing_dominant": cam_ease_top,
            "easing_peak_pos": med([c["easing_peak_pos"] for c in cams], 2),
            "velocity_curve_10": cam_curve,
        },
        "subject_motion": {
            "cadence_dominant": cadence_top,
            "held_frame_pct": med([s["cadence"]["held_frame_pct"] for s in subs], 1),
            "on_1s_pct": med([s["cadence"]["on_1s_pct"] for s in subs], 1),
            "on_2s_pct": med([s["cadence"]["on_2s_pct"] for s in subs], 1),
            "on_3plus_pct": med([s["cadence"]["on_3plus_pct"] for s in subs], 1),
            "moving_area_median_pct": med([s["moving_area_median_pct"] for s in subs], 2),
            "moving_area_p90_pct": med([s["moving_area_p90_pct"] for s in subs], 2),
            "centroid_speed_median_pct_w_s": med([s["centroid_speed_median_pct_w_s"] for s in subs], 1),
            "bursts_per_min": med([s["bursts_per_min"] for s in subs], 1),
            "burst_duration_median_s": med([s["burst_duration_median_s"] for s in subs], 3),
            "pause_between_bursts_s": med([s["pause_between_bursts_s"] for s in subs], 3),
            "overshoot_rebound_pct": med([s["overshoot_rebound_pct"] for s in subs], 1),
            "action_curve_dominant": fg_ease_top,
            "action_peak_pos": med([s["action_peak_pos"] for s in subs], 2),
            "action_velocity_curve_10": fg_curve,
        },
        "ui_motion": {
            "caption_changes_per_s": med([u["caption_changes_per_s"] for u in uis], 2),
            "caption_hold_median_s": med([u["caption_hold_median_s"] for u in uis], 3),
            "caption_transition_median_frames": med([u["caption_transition_median_frames"] for u in uis], 1),
            "caption_transition_median_ms": med([u["caption_transition_median_ms"] for u in uis], 1),
            "callout_hold_median_s": med([u["callout_hold_median_s"] for u in uis], 2),
            "callout_pop_median_frames": med([u["callout_pop_median_frames"] for u in uis], 1),
            "callout_pop_median_ms": med([u["callout_pop_median_ms"] for u in uis], 1),
            "callout_overshoot_ratio": med([u["callout_overshoot_ratio"] for u in uis], 2),
        },
        "audio_sync": {
            "camera_lag_median_ms": med([s["camera_lag_median_ms"] for s in syns], 1),
            "subject_lag_median_ms": med([s["subject_lag_median_ms"] for s in syns], 1),
        },
        "videos": videos,
    }

    Path(args.out_json).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out_json).write_text(json.dumps(agg, indent=2), encoding="utf-8")

    cp, sm, ui, sy = agg["camera_pure"], agg["subject_motion"], agg["ui_motion"], agg["audio_sync"]
    md = [
        "# MOTION.md — Pure Camera, Character & UI Motion in Numbers",
        "",
        f"> **Measured at native `{fps_top} fps` (`16.7 ms` precision) across all {n} reference Shorts** (`{total_frames:,}` frames · `{total_s}` s analyzed) using RANSAC affine background tracking to **separate camera motion from character/prop motion**.",
        "",
        "## At a Glance",
        "",
        "| Layer | Metric | Measured Value |",
        "| :--- | :--- | ---: |",
        f"| **Camera (Pure BG)** | Hold / truly static | **`{cp['hold_static_pct']}%`** |",
        f"| **Camera (Pure BG)** | One move duration | **`{cp['one_move_median_s']} s`** (IQR `{cp['one_move_iqr_s'][0]}–{cp['one_move_iqr_s'][1]} s`) |",
        f"| **Camera (Pure BG)** | Dominant easing | **`{cp['easing_dominant']}`** (`{ascii_curve(cam_curve)}`, peak `{cp['easing_peak_pos']}`) |",
        f"| **Camera (Pure BG)** | Speed / Shake RMS | **`{cp['speed_median_pct_w_s']}%` w/s** (p90 `{cp['speed_p90_pct_w_s']}%`) · shake `{cp['shake_rms_pct_w_s']}%` |",
        f"| **Character / Subject** | Animation cadence | **`{sm['cadence_dominant']}`** (`{sm['held_frame_pct']}%` held frames) |",
        f"| **Character / Subject** | Action burst / pause | **`{sm['burst_duration_median_s']} s`** burst · **`{sm['pause_between_bursts_s']} s`** hold (`{sm['bursts_per_min']}/min`) |",
        f"| **Character / Subject** | Action curve & rebound | **`{sm['action_curve_dominant']}`** (`{ascii_curve(fg_curve)}`) · overshoot **`{sm['overshoot_rebound_pct']}%`** |",
        f"| **Captions** | Change rate / Hold | **`{ui['caption_changes_per_s']}/s`** · hold **`{ui['caption_hold_median_s']} s`** · transition **`{ui['caption_transition_median_frames']} f`** (`{ui['caption_transition_median_ms']} ms`) |",
        f"| **Yellow Callouts** | Pop-in / Overshoot / Hold | **`{ui['callout_pop_median_frames']} f`** (`{ui['callout_pop_median_ms']} ms`) · **`{ui['callout_overshoot_ratio']}×`** · hold **`{ui['callout_hold_median_s']} s`** |",
        f"| **Audio → Motion Sync** | Camera / Subject lag | **`{sy['camera_lag_median_ms']} ms`** / **`{sy['subject_lag_median_ms']} ms`** *(+ = after voice onset)* |",
        "",
        "---",
        "",
        "## 1. Pure Camera Motion (RANSAC Background Only)",
        "",
        f"- **Velocity curve (`t=0% → 100%`)**: `{ascii_curve(cam_curve)}` → `{cam_curve}`",
        f"- **Component mix**: pan-X `{cp['pan_x_share_pct']}%` · tilt-Y `{cp['tilt_y_share_pct']}%` · zoom-Z `{cp['zoom_z_share_pct']}%` · roll `{cp['roll_median_deg_s']}°/s`",
        f"- **Longest single move (median per video)**: `{cp['one_move_max_median_s']} s`",
        f"- **Handheld micro-drift / shake RMS**: `{cp['shake_rms_pct_w_s']}% width/s`",
        "",
        "## 2. Character & Prop Motion (Camera-Compensated Residual)",
        "",
        f"- **Cadence breakdown**: `on 1s` **`{sm['on_1s_pct']}%`** · `on 2s` **`{sm['on_2s_pct']}%`** · `on 3s+` **`{sm['on_3plus_pct']}%`**",
        f"- **Moving screen area**: median **`{sm['moving_area_median_pct']}%`** (p90 `{sm['moving_area_p90_pct']}%`)",
        f"- **Travel speed (centroid)**: **`{sm['centroid_speed_median_pct_w_s']}% width/s`**",
        f"- **Action velocity curve (`t=0% → 100%`)**: `{ascii_curve(fg_curve)}` → `{fg_curve}`",
        f"- **Overshoot / rebound frequency**: **`{sm['overshoot_rebound_pct']}%`** of bursts",
        "",
        "## 3. UI Typography & Callout Motion",
        "",
        f"- **Captions**: `{ui['caption_changes_per_s']}` updates/s · median hold `{ui['caption_hold_median_s']} s` · transition `{ui['caption_transition_median_frames']} frames` (`{ui['caption_transition_median_ms']} ms`)",
        f"- **Yellow comic callouts**: pop-in `{ui['callout_pop_median_frames']} frames` (`{ui['callout_pop_median_ms']} ms`) · peak/settled overshoot `{ui['callout_overshoot_ratio']}×` · median hold `{ui['callout_hold_median_s']} s`",
        "",
        "## 4. Per-Video Summary",
        "",
        "| Video | Cam Hold | 1 Move | Cam Easing | FG Held | Burst / Pause | Overshoot | Cap /s | Callout Pop | FG Sync |",
        "| :--- | ---: | ---: | :--- | ---: | :---: | ---: | ---: | :---: | ---: |",
    ]
    for v in videos:
        vc, vs, vu, vsy = v["camera_pure"], v["subject_motion"], v["ui_motion"], v["audio_sync"]
        pop = f"{vu['callout_pop_median_frames']}f/{vu['callout_overshoot_ratio']}×" if vu["callout_pop_median_frames"] else "-"
        lag = f"{vsy['subject_lag_median_ms']}ms" if vsy["subject_lag_median_ms"] is not None else "-"
        md.append(
            f"| `{v['id']}` | {vc['hold_static_pct']}% | {vc['one_move_median_s']}s | {vc['easing_label'].split('/')[0].strip()} "
            f"| {vs['cadence']['held_frame_pct']}% | {vs['burst_duration_median_s']}s/{vs['pause_between_bursts_s']}s "
            f"| {vs['overshoot_rebound_pct']}% | {vu['caption_changes_per_s']} | {pop} | {lag} |"
        )

    md += [
        "",
        "## 5. Direct Translation to Three.js Kit",
        "",
        f"- **`camera-rig.js`**: target hold **`<={cp['hold_static_pct']}%`**, move duration **`{cp['one_move_median_s']} s`**, easing **`{cp['easing_dominant']}`**, subtle livingDrift shake **`{cp['shake_rms_pct_w_s']}% w/s`**.",
        f"- **Character rigs (`human-rig.js` / `director-player.js`)**: cadence **`{sm['cadence_dominant']}`**, discrete gesture bursts **`{sm['burst_duration_median_s']} s`** followed by **`{sm['pause_between_bursts_s']} s`** crisp holds, **`{sm['overshoot_rebound_pct']}%`** subtle overshoot/settle.",
        f"- **Captions & Yellow Callouts**: update captions every **`{ui['caption_hold_median_s']} s`**, callout spring pop-in over **`{ui['callout_pop_median_ms']} ms`** peaking at **`{ui['callout_overshoot_ratio']}×`** settled width, hold **`{ui['callout_hold_median_s']} s`**.",
        f"- **Whisper trigger timing**: shift visual action cues by **`{sy['subject_lag_median_ms']} ms`** relative to Whisper word onset.",
        "",
    ]

    Path(args.out_md).write_text("\n".join(md), encoding="utf-8")
    print(f"Wrote {args.out_md} and {args.out_json} across {n} Shorts.")


if __name__ == "__main__":
    main()
