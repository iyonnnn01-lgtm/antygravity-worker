#!/usr/bin/env python3
"""Aggregate per-video craft JSONs into CRAFT.md + references/craft_numbers.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np


def med(vals: list[float | None], digits: int = 2) -> float | None:
    clean = [float(v) for v in vals if v is not None]
    return round(float(np.median(clean)), digits) if clean else None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--in-dir", required=True)
    parser.add_argument("--out-md", default="CRAFT.md")
    parser.add_argument("--out-json", default="references/craft_numbers.json")
    args = parser.parse_args()

    files = sorted(Path(args.in_dir).rglob("*.json"))
    videos = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    if not videos:
        raise SystemExit(f"No JSON files found in {args.in_dir}")

    n = len(videos)
    aud = [v["audio_design"] for v in videos if v.get("audio_design")]
    pin = [v["pattern_interrupts"] for v in videos]
    act = [v["facial_acting"] for v in videos]
    typ = [v["typography"] for v in videos]
    cmp = [v["composition"] for v in videos]
    vfx = [v["vfx"] for v in videos]

    music_pct = round(sum(1 for a in aud if a.get("music_bed_likely")) / max(1, len(aud)) * 100.0, 1)

    agg = {
        "shorts_count": n,
        "audio_design": {
            "floor_p10_db": med([a.get("floor_p10_db") for a in aud], 1),
            "median_db": med([a.get("median_db") for a in aud], 1),
            "speech_p90_db": med([a.get("speech_p90_db") for a in aud], 1),
            "peak_p99_db": med([a.get("peak_p99_db") for a in aud], 1),
            "dynamic_range_db": med([a.get("dynamic_range_db") for a in aud], 1),
            "music_bed_likely_pct_videos": music_pct,
            "spectral_centroid_hz": med([a.get("spectral_centroid_hz") for a in aud], 0),
            "band_share_low_pct": med([a.get("band_share_low_pct") for a in aud], 1),
            "band_share_mid_pct": med([a.get("band_share_mid_pct") for a in aud], 1),
            "band_share_high_pct": med([a.get("band_share_high_pct") for a in aud], 1),
            "sfx_transients_per_min": med([a.get("sfx_transients_per_min") for a in aud], 1),
            "pause_median_s": med([a.get("pause_median_s") for a in aud], 3),
            "pauses_per_min": med([a.get("pauses_per_min") for a in aud], 1),
            "est_speech_rate_wpm": med([a.get("est_speech_rate_wpm") for a in aud], 1),
        },
        "pattern_interrupts": {
            "events_per_min": med([p["events_per_min"] for p in pin], 1),
            "gap_median_s": med([p["gap_median_s"] for p in pin], 2),
            "gap_p25_s": med([p["gap_p25_s"] for p in pin], 2),
            "gap_p75_s": med([p["gap_p75_s"] for p in pin], 2),
        },
        "facial_acting": {
            "blink_median_frames": med([a["blink_median_frames"] for a in act], 1),
            "blink_median_ms": med([a["blink_median_ms"] for a in act], 1),
            "head_turn_median_frames": med([a["head_turn_median_frames"] for a in act], 1),
            "head_turn_median_ms": med([a["head_turn_median_ms"] for a in act], 1),
        },
        "typography": {
            "caption_y_center_pct": med([t["caption_y_center_pct"] for t in typ], 1),
            "caption_height_pct": med([t["caption_height_pct"] for t in typ], 2),
            "caption_stroke_px_1080w": med([t["caption_stroke_px_1080w"] for t in typ], 1),
            "callout_y_center_pct": med([t["callout_y_center_pct"] for t in typ], 1),
            "callout_height_pct": med([t["callout_height_pct"] for t in typ], 2),
            "callout_width_pct": med([t["callout_width_pct"] for t in typ], 1),
            "accent_yellow_pct": med([t["accent_yellow_pct"] for t in typ], 2),
            "accent_red_pct": med([t["accent_red_pct"] for t in typ], 2),
            "accent_cyan_pct": med([t["accent_cyan_pct"] for t in typ], 2),
            "accent_green_pct": med([t["accent_green_pct"] for t in typ], 2),
        },
        "composition": {
            "sky_top_pct": med([c["sky_top_pct"] for c in cmp], 1),
            "hero_height_pct": med([c["hero_height_pct"] for c in cmp], 1),
            "hero_area_pct": med([c["hero_area_pct"] for c in cmp], 1),
            "hero_center_y_pct": med([c["hero_center_y_pct"] for c in cmp], 1),
            "shot_scale_pct": {
                "close-up": med([c["shot_scale_pct"]["close-up"] for c in cmp], 1),
                "medium": med([c["shot_scale_pct"]["medium"] for c in cmp], 1),
                "wide": med([c["shot_scale_pct"]["wide"] for c in cmp], 1),
            },
        },
        "vfx": {
            "fire_frame_presence_pct": med([x["fire_frame_presence_pct"] for x in vfx], 1),
            "fire_area_p90_pct": med([x["fire_area_p90_pct"] for x in vfx], 2),
            "smoke_area_median_pct": med([x["smoke_area_median_pct"] for x in vfx], 1),
            "xray_cyan_presence_pct": med([x["xray_cyan_presence_pct"] for x in vfx], 1),
            "spark_flash_per_min": med([x["spark_flash_per_min"] for x in vfx], 1),
        },
        "videos": videos,
    }

    Path(args.out_json).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out_json).write_text(json.dumps(agg, indent=2), encoding="utf-8")

    a, p, ac, ty, cm, vx = (
        agg["audio_design"],
        agg["pattern_interrupts"],
        agg["facial_acting"],
        agg["typography"],
        agg["composition"],
        agg["vfx"],
    )
    md = [
        "# CRAFT.md — Audio, Pacing, Acting, Typography, Composition & VFX in Numbers",
        "",
        f"> **Measured across all {n} reference Shorts** (intentionally excludes #2 script/storytelling).",
        "",
        "## At a Glance",
        "",
        "| Layer | Key Metric | Measured Value |",
        "| :--- | :--- | ---: |",
        f"| **#1 Audio / SFX** | Speech / Floor / Peak | **`{a['speech_p90_db']}` / `{a['floor_p10_db']}` / `{a['peak_p99_db']} dB`** (`DR {a['dynamic_range_db']} dB`) |",
        f"| **#1 Audio / SFX** | SFX spikes / Pauses / Est. WPM | **`{a['sfx_transients_per_min']}/min`** · **`{a['pauses_per_min']}/min`** (`{a['pause_median_s']} s`) · **`{a['est_speech_rate_wpm']} WPM`** |",
        f"| **#3 Pattern Interrupts** | Visual reset cadence | **`{p['events_per_min']}/min`** · gap **`{p['gap_median_s']} s`** (IQR `{p['gap_p25_s']}–{p['gap_p75_s']} s`) |",
        f"| **#4 Facial Acting** | Blink vs Head-turn duration | Blink **`{ac['blink_median_frames']} f`** (`{ac['blink_median_ms']} ms`) · Turn **`{ac['head_turn_median_frames']} f`** (`{ac['head_turn_median_ms']} ms`) |",
        f"| **#5 Typography** | White caption Y / H / Stroke | **`Y={ty['caption_y_center_pct']}%`** · **`H={ty['caption_height_pct']}%`** · **`{ty['caption_stroke_px_1080w']} px`** @ 1080w |",
        f"| **#5 Typography** | Yellow callout Y / H / W | **`Y={ty['callout_y_center_pct']}%`** · **`H={ty['callout_height_pct']}%`** · **`W={ty['callout_width_pct']}%`** |",
        f"| **#6 Composition** | Hero height / area / Y-center | **`H={cm['hero_height_pct']}%`** · **`A={cm['hero_area_pct']}%`** · **`Y={cm['hero_center_y_pct']}%`** |",
        f"| **#6 Composition** | Shot scale split | Close-up **`{cm['shot_scale_pct']['close-up']}%`** · Med **`{cm['shot_scale_pct']['medium']}%`** · Wide **`{cm['shot_scale_pct']['wide']}%`** |",
        f"| **#7 VFX / Particles** | Fire / Smoke / X-Ray / Sparks | Fire `{vx['fire_frame_presence_pct']}%` · Smoke `{vx['smoke_area_median_pct']}%` · X-Ray `{vx['xray_cyan_presence_pct']}%` · Sparks `{vx['spark_flash_per_min']}/min` |",
        "",
        "---",
        "",
        "## #1 Audio & Sound Design",
        f"- **Music bed detected (`floor > -48 dB`)**: **`{a['music_bed_likely_pct_videos']}%`** of Shorts",
        f"- **Spectral centroid**: **`{a['spectral_centroid_hz']} Hz`**",
        f"- **Frequency balance (Low / Mid / High)**: **`{a['band_share_low_pct']}%`** / **`{a['band_share_mid_pct']}%`** / **`{a['band_share_high_pct']}%`**",
        f"- **SFX transient density**: **`{a['sfx_transients_per_min']} events/min`**",
        f"- **Voice pause rhythm**: **`{a['pauses_per_min']} pauses/min`** (median `{a['pause_median_s']} s`)",
        f"- **Estimated speech tempo**: **`{a['est_speech_rate_wpm']} WPM`** (RMS syllable-peak proxy)",
        "",
        "## #3 Pattern Interrupts (Retention Pacing)",
        f"- **Total interrupt cadence** (cuts + zoom-punches + yellow callout entries): **`{p['events_per_min']}/min`**",
        f"- **Inter-interrupt gap**: median **`{p['gap_median_s']} s`** (IQR `{p['gap_p25_s']}–{p['gap_p75_s']} s`)",
        "",
        "## #4 Facial Micro-Acting (Native 60fps)",
        f"- **Localized blink pulse (`<4.5%` ROI)**: **`{ac['blink_median_frames']} frames`** (`{ac['blink_median_ms']} ms`)",
        f"- **Head-turn / expression shift (`4.5–22%` ROI)**: **`{ac['head_turn_median_frames']} frames`** (`{ac['head_turn_median_ms']} ms`)",
        "",
        "## #5 Typography & Accent Color Shares",
        f"- **White caption**: center `Y={ty['caption_y_center_pct']}%`, height `{ty['caption_height_pct']}%`, ink stroke **`{ty['caption_stroke_px_1080w']} px`** (1080w)",
        f"- **Yellow callout**: center `Y={ty['callout_y_center_pct']}%`, height `{ty['callout_height_pct']}%`, width `{ty['callout_width_pct']}%`",
        f"- **Accent pixel share (avg)**: yellow `{ty['accent_yellow_pct']}%` · red `{ty['accent_red_pct']}%` · cyan `{ty['accent_cyan_pct']}%` · green `{ty['accent_green_pct']}%`",
        "",
        "## #6 Composition & 9:16 Subject Scale",
        f"- **Top sky/open background**: median **`{cm['sky_top_pct']}%`** of frame height",
        f"- **Hero subject bounding height**: median **`{cm['hero_height_pct']}%`** (area `{cm['hero_area_pct']}%`, vertical center `Y={cm['hero_center_y_pct']}%`)",
        f"- **Shot scale mix**: close-up **`{cm['shot_scale_pct']['close-up']}%`** · medium **`{cm['shot_scale_pct']['medium']}%`** · wide **`{cm['shot_scale_pct']['wide']}%`**",
        "",
        "## #7 VFX & Particle Signature",
        f"- **Fire/ember frames**: present in **`{vx['fire_frame_presence_pct']}%`** of footage (p90 area `{vx['fire_area_p90_pct']}%`)",
        f"- **Soft smoke / mist puffs**: median area **`{vx['smoke_area_median_pct']}%`** of upper frame",
        f"- **X-Ray / cyan cutaway overlays**: present in **`{vx['xray_cyan_presence_pct']}%`** of footage",
        f"- **Bright spark flashes**: **`{vx['spark_flash_per_min']}/min`**",
        "",
        "## Per-Video Breakdown",
        "",
        "| Video | WPM | SFX/m | Int Gap | Blink | Cap Y | Hero H% | Scale (C/M/W) |",
        "| :--- | ---: | ---: | ---: | :---: | ---: | ---: | :---: |",
    ]
    for v in videos:
        va, vp, vac, vt, vc = v["audio_design"], v["pattern_interrupts"], v["facial_acting"], v["typography"], v["composition"]
        sc = vc["shot_scale_pct"]
        bl = f"{vac['blink_median_frames']}f" if vac["blink_median_frames"] else "-"
        cy = f"{vt['caption_y_center_pct']}%" if vt["caption_y_center_pct"] else "-"
        md.append(
            f"| `{v['id']}` | {va.get('est_speech_rate_wpm','-')} | {va.get('sfx_transients_per_min','-')} "
            f"| {vp['gap_median_s']}s | {bl} | {cy} | {vc['hero_height_pct']}% "
            f"| {sc['close-up']}/{sc['medium']}/{sc['wide']}% |"
        )

    md.append("")
    Path(args.out_md).write_text("\n".join(md), encoding="utf-8")
    print(f"Wrote {args.out_md} and {args.out_json} across {n} Shorts.")


if __name__ == "__main__":
    main()
