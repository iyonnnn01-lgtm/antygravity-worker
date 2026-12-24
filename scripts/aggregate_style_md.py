#!/usr/bin/env python3
"""Aggregate per-video style measurements across all Shorts into STYLE.md + references/style_numbers.json."""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np


def med(vals: list[float], digits: int = 2) -> float:
    clean = [float(v) for v in vals if v is not None]
    return round(float(np.median(clean)), digits) if clean else 0.0


def iqr(vals: list[float], digits: int = 2) -> tuple[float, float]:
    clean = [float(v) for v in vals if v is not None]
    if not clean:
        return (0.0, 0.0)
    p25, p75 = np.percentile(clean, [25, 75])
    return (round(float(p25), digits), round(float(p75), digits))


def main() -> None:
    parser = argparse.ArgumentParser(description="Aggregate measured style JSONs into STYLE.md")
    parser.add_argument("--in-dir", required=True, help="Directory containing per-video *.json files")
    parser.add_argument("--out-md", default="STYLE.md", help="Output Markdown path")
    parser.add_argument("--out-json", default="references/style_numbers.json", help="Output JSON path")
    args = parser.parse_args()

    files = sorted(Path(args.in_dir).rglob("*.json"))
    videos = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    if not videos:
        raise SystemExit(f"No measurement JSON files found in {args.in_dir}")

    n = len(videos)
    res_top = Counter(f"{v['width']}x{v['height']}" for v in videos).most_common(1)[0][0]
    fps_top = Counter(round(float(v["fps"])) for v in videos).most_common(1)[0][0]
    total_dur = sum(float(v["duration_s"]) for v in videos)

    # Outlines
    o_list = [v["outlines"] for v in videos if v.get("outlines")]
    ink_hexes = Counter(o["ink_hex"] for o in o_list)
    ink_top = ink_hexes.most_common(1)[0][0] if ink_hexes else "#1a1918"
    thin_head_pct = med([o["thin_pct_head_w"] for o in o_list], 2)
    shade_head_pct = med([o["shade_pct_head_w"] for o in o_list], 2)
    outline_px = med([o["median_px"] for o in o_list], 2)
    outline_frame_pct = med([o["median_pct_frame_w"] for o in o_list], 3)
    shade_thin_ratio = med([o["shade_to_thin_ratio"] for o in o_list], 2)
    outline_cov = med([o["coverage_pct"] for o in o_list], 2)

    # Colour
    c_list = [v["colour"] for v in videos]
    sat_med = med([c["sat_median"] for c in c_list], 3)
    sat_p90 = med([c["sat_p90"] for c in c_list], 3)
    bri_med = med([c["brightness_median"] for c in c_list], 3)
    warmth = med([c["warmth_r_minus_b"] for c in c_list], 2)
    cel_bands = int(round(med([c["cel_bands_median"] for c in c_list], 1)))

    # Cluster dominant palette hexes across all videos by rounding RGB to steps of 16
    bucket_scores: dict[tuple[int, int, int], float] = {}
    for c in c_list:
        for p in c.get("palette", []):
            hx = p["hex"].lstrip("#")
            r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
            key = (round(r / 16) * 16, round(g / 16) * 16, round(b / 16) * 16)
            bucket_scores[key] = bucket_scores.get(key, 0.0) + float(p["share_pct"])
    top_palette = [
        {
            "hex": f"#{min(255, k[0]):02x}{min(255, k[1]):02x}{min(255, k[2]):02x}",
            "weight_pct": round(v / n, 1),
        }
        for k, v in sorted(bucket_scores.items(), key=lambda x: -x[1])[:12]
    ]

    # Lighting
    l_list = [v["lighting"] for v in videos]
    ang_rad = np.deg2rad([l["key_light_angle_deg"] for l in l_list])
    key_ang = round(math.degrees(math.atan2(float(np.mean(np.sin(ang_rad))), float(np.mean(np.cos(ang_rad))))), 1)
    lit_shadow_ratio = med([l["lit_to_shadow_ratio_median"] for l in l_list], 2)
    contrast = med([l["contrast_p90_minus_p10"] for l in l_list], 3)
    sh_pct = med([l["shadow_share_pct"] for l in l_list], 1)
    md_pct = med([l["midtone_share_pct"] for l in l_list], 1)
    hi_pct = med([l["highlight_share_pct"] for l in l_list], 1)
    sky_luma = med([l["sky_top_luma"] for l in l_list], 3)
    gnd_luma = med([l["ground_bottom_luma"] for l in l_list], 3)
    sh_tint = Counter(l["shadow_tint_hex"] for l in l_list).most_common(1)[0][0]
    hi_tint = Counter(l["highlight_tint_hex"] for l in l_list).most_common(1)[0][0]

    # Camera motion
    m_list = [v["camera_motion"] for v in videos]
    static_pct = med([m["static_pct"] for m in m_list], 1)
    one_move_s = med([m["one_move_median_s"] for m in m_list], 2)
    one_move_iqr = iqr([m["one_move_median_s"] for m in m_list], 2)
    move_speed = med([m["median_speed_pct_w_per_s"] for m in m_list], 2)
    move_speed_p90 = med([m["p90_speed_pct_w_per_s"] for m in m_list], 2)
    ease_ratio = med([m["ease_mid_to_edge_ratio"] for m in m_list], 2)

    all_moves = ["push-in", "pull-out", "pan-right", "pan-left", "tilt-up", "tilt-down", "diagonal/orbit", "static"]
    move_dist = {k: round(float(np.mean([m["distribution_pct"].get(k, 0.0) for m in m_list])), 1) for k in all_moves}

    # Shots
    s_list = [v["shots"] for v in videos]
    one_shot_med = med([s["one_shot_median_s"] for s in s_list], 2)
    one_shot_mean = med([s["one_shot_mean_s"] for s in s_list], 2)
    one_shot_iqr = iqr([s["one_shot_median_s"] for s in s_list], 2)
    cuts_per_min = med([s["cuts_per_min"] for s in s_list], 2)
    cuts_total_med = med([s["cut_count"] for s in s_list], 1)

    # Blink / micro-motion
    b_frames = [v["micro_motion_blink"]["median_frames"] for v in videos if v.get("micro_motion_blink", {}).get("median_frames") is not None]
    b_ms = [v["micro_motion_blink"]["median_ms"] for v in videos if v.get("micro_motion_blink", {}).get("median_ms") is not None]
    blink_f = round(float(np.median(b_frames)), 1) if b_frames else 4.0
    blink_ms = round(float(np.median(b_ms)), 1) if b_ms else round(blink_f / max(1, fps_top) * 1000.0, 1)
    blink_30fps = round(blink_ms / 1000.0 * 30.0, 1)

    # Audio
    a_mean = med([v["audio"]["mean_db"] for v in videos if v.get("audio", {}).get("mean_db") is not None], 1)
    a_max = med([v["audio"]["max_db"] for v in videos if v.get("audio", {}).get("max_db") is not None], 1)

    agg = {
        "shorts_count": n,
        "resolution": res_top,
        "fps": fps_top,
        "total_duration_s": round(total_dur, 1),
        "duration_median_s": med([v["duration_s"] for v in videos], 2),
        "outlines": {
            "ink_hex": ink_top,
            "median_px_at_1080w": outline_px,
            "median_pct_frame_w": outline_frame_pct,
            "thin_lit_side_pct_head_w": thin_head_pct,
            "shade_side_pct_head_w": shade_head_pct,
            "shade_to_thin_ratio": shade_thin_ratio,
            "coverage_pct": outline_cov,
        },
        "colour": {
            "saturation_median": sat_med,
            "saturation_p90": sat_p90,
            "brightness_median": bri_med,
            "warmth_r_minus_b": warmth,
            "cel_bands": cel_bands,
            "palette": top_palette,
        },
        "lighting": {
            "key_light_angle_deg": key_ang,
            "lit_to_shadow_ratio": lit_shadow_ratio,
            "contrast_p90_minus_p10": contrast,
            "shadow_share_pct": sh_pct,
            "midtone_share_pct": md_pct,
            "highlight_share_pct": hi_pct,
            "sky_top_luma": sky_luma,
            "ground_bottom_luma": gnd_luma,
            "shadow_tint_hex": sh_tint,
            "highlight_tint_hex": hi_tint,
        },
        "camera_motion": {
            "static_pct": static_pct,
            "one_move_median_s": one_move_s,
            "one_move_iqr_s": list(one_move_iqr),
            "median_speed_pct_w_per_s": move_speed,
            "p90_speed_pct_w_per_s": move_speed_p90,
            "ease_mid_to_edge_ratio": ease_ratio,
            "distribution_pct": move_dist,
        },
        "shots": {
            "one_shot_median_s": one_shot_med,
            "one_shot_mean_s": one_shot_mean,
            "one_shot_iqr_s": list(one_shot_iqr),
            "cuts_per_min_median": cuts_per_min,
            "cuts_per_video_median": cuts_total_med,
        },
        "micro_motion_blink": {
            "median_frames_native_fps": blink_f,
            "median_ms": blink_ms,
            "equivalent_frames_at_30fps": blink_30fps,
        },
        "audio": {"mean_db": a_mean, "max_db": a_max},
        "videos": videos,
    }

    Path(args.out_json).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out_json).write_text(json.dumps(agg, indent=2), encoding="utf-8")

    # Write clean STYLE.md ("The style in numbers")
    ease_desc = "ease-in-out / smooth bell curve" if ease_ratio > 1.15 else ("linear / constant drift" if ease_ratio >= 0.88 else "ease-out / punchy")
    md = [
        "# STYLE.md — The Style in Numbers",
        "",
        f"> **Measured automatically from all {n} reference Shorts** (`{res_top}` · `{fps_top} fps` · `{round(total_dur / 60, 1)} min` total analyzed footage).",
        "",
        "## At a Glance (Core Target Numbers)",
        "",
        "| Metric | Measured Value | Notes |",
        "| :--- | ---: | :--- |",
        f"| **Resolution / FPS** | `{res_top}` @ `{fps_top} fps` | Portrait 9:16 |",
        f"| **Head outline, thin (lit) side** | **`{thin_head_pct}%`** | Approx. `%` of head width (22% frame-width ref) |",
        f"| **Head outline, shade side** | **`{shade_head_pct}%`** | Ratio shade:thin = `{shade_thin_ratio}×` |",
        f"| **Median stroke width** | **`{outline_px} px`** (`{outline_frame_pct}%` of width) | Ink color `{ink_top}`, coverage `{outline_cov}%` |",
        f"| **Micro-motion / blink pulse** | **`{blink_f} frames`** (`{blink_ms} ms`) | `{blink_30fps} frames` eq. @ 30 fps |",
        f"| **One camera move** | **`{one_move_s} s`** | IQR `{one_move_iqr[0]}–{one_move_iqr[1]} s` · `{ease_desc}` (`{ease_ratio}×`) |",
        f"| **One shot** | **`{one_shot_med} s`** | Mean `{one_shot_mean} s` · IQR `{one_shot_iqr[0]}–{one_shot_iqr[1]} s` · `{cuts_per_min}` cuts/min |",
        f"| **Static frames** | **`{static_pct}%`** | Camera is moving `{round(100 - static_pct, 1)}%` of the time |",
        "",
        "---",
        "",
        "## 1. Outlines",
        "",
        "| Metric | Value |",
        "| :--- | ---: |",
        f"| Dominant ink color | `{ink_top}` |",
        f"| Median stroke width (1080w) | `{outline_px} px` (`{outline_frame_pct}%` frame width) |",
        f"| Lit (thin) side | `{thin_head_pct}%` head width |",
        f"| Shade (thick) side | `{shade_head_pct}%` head width |",
        f"| Shade / lit thickness ratio | `{shade_thin_ratio}×` |",
        f"| Ink pixel coverage | `{outline_cov}%` of frame |",
        "",
        "## 2. Colour",
        "",
        "| Metric | Value |",
        "| :--- | ---: |",
        f"| HSV Saturation (median / p90) | `{sat_med}` / `{sat_p90}` |",
        f"| Brightness / Value (median) | `{bri_med}` |",
        f"| Warmth (`R - B`) | `{warmth:+.2f}` |",
        f"| Cel-shading tone bands | **`{cel_bands}` bands** |",
        "",
        "**Top Measured Palette (Across All Shorts):**",
        "",
        "| Hex | Avg Share |",
        "| :--- | ---: |",
    ]
    for p in top_palette:
        md.append(f"| `{p['hex']}` | `{p['weight_pct']}%` |")

    md += [
        "",
        "## 3. Lighting",
        "",
        "| Metric | Value |",
        "| :--- | ---: |",
        f"| Estimated key-light angle | **`{key_ang}°`** (`90°` = top sun, `+x` = right) |",
        f"| Lit-to-shadow ratio (`p90 / p10`) | **`{lit_shadow_ratio}×`** |",
        f"| Contrast (`p90 - p10` luma) | `{contrast}` |",
        f"| Shadow / Midtone / Highlight split | `{sh_pct}%` / `{md_pct}%` / `{hi_pct}%` |",
        f"| Upper-fifth (sky/back) vs Lower-quarter (ground) luma | `{sky_luma}` vs `{gnd_luma}` |",
        f"| Dominant shadow tint / highlight tint | `{sh_tint}` / `{hi_tint}` |",
        "",
        "## 4. Camera Motion",
        "",
        "| Move Type | Avg Share |",
        "| :--- | ---: |",
    ]
    for k, v in sorted(move_dist.items(), key=lambda x: -x[1]):
        md.append(f"| `{k}` | `{v}%` |")
    md += [
        "",
        f"- **One camera move duration**: **`{one_move_s} s`** (IQR `{one_move_iqr[0]}–{one_move_iqr[1]} s`)",
        f"- **Optical-flow speed**: median **`{move_speed}%` width/s** · p90 **`{move_speed_p90}%` width/s**",
        f"- **Speed profile (mid/edge ratio)**: **`{ease_ratio}×`** → *{ease_desc}*",
        "",
        "## 5. Shot Duration & Pacing",
        "",
        "| Metric | Value |",
        "| :--- | ---: |",
        f"| Median shot duration | **`{one_shot_med} s`** (IQR `{one_shot_iqr[0]}–{one_shot_iqr[1]} s`) |",
        f"| Mean shot duration | `{one_shot_mean} s` |",
        f"| Cuts per minute | `{cuts_per_min}` |",
        f"| Cuts per video (median) | `{cuts_total_med}` |",
        f"| Audio loudness (mean / max) | `{a_mean} dB` / `{a_max} dB` |",
        "",
        "## 6. Per-Video Measurements",
        "",
        "| Video | Dur | Cuts | 1 Shot | 1 Move | Static | Ink | Thin/Shade | Sat | Bri | Ratio |",
        "| :--- | ---: | ---: | ---: | ---: | ---: | :---: | :---: | ---: | ---: | ---: |",
    ]
    for v in videos:
        o = v.get("outlines") or {}
        md.append(
            f"| `{v['id']}` | {v['duration_s']}s | {v['shots']['cut_count']} | {v['shots']['one_shot_median_s']}s "
            f"| {v['camera_motion']['one_move_median_s']}s | {v['camera_motion']['static_pct']}% "
            f"| `{o.get('ink_hex', '-')}` | {o.get('thin_pct_head_w', '-')}% / {o.get('shade_pct_head_w', '-')}% "
            f"| {v['colour']['sat_median']} | {v['colour']['brightness_median']} | {v['lighting']['lit_to_shadow_ratio_median']}× |"
        )

    md += [
        "",
        "## 7. Direct Translation to Three.js Kit Settings",
        "",
        f"- **Ink outline**: color `{ink_top}`, base hull thickness proportional to **`{thin_head_pct}%` (lit)** up to **`{shade_head_pct}%` (shade)** side.",
        f"- **Toon shader**: `{cel_bands}` luminance bands (`getToonGradient({cel_bands})`), `toneMappingExposure` calibrated to median brightness **`{bri_med}`** & saturation **`{sat_med}`**.",
        f"- **Lighting rig**: warm sun directional key at angle **`{key_ang}°`**, lit/shadow ratio **`{lit_shadow_ratio}×`** (`shadow` tint `{sh_tint}`, `highlight` tint `{hi_tint}`).",
        f"- **Camera rig**: keep **<`{max(1.0, static_pct)}%` static**, average move duration **`{one_move_s} s`**, average shot duration **`{one_shot_med} s`**, easing **`{ease_desc}`**.",
        f"- **Blink / eye-shut duration**: **`{blink_f} frames`** @ `{fps_top} fps` (`{blink_ms} ms`).",
        "",
    ]

    Path(args.out_md).write_text("\n".join(md), encoding="utf-8")
    print(f"Wrote {args.out_md} and {args.out_json} across {n} Shorts.")


if __name__ == "__main__":
    main()
