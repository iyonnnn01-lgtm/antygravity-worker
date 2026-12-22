#!/usr/bin/env python3
"""Aggregate parallel reference analyses into style_dna.json and STYLE_REPORT.md."""

from __future__ import annotations

import argparse
import json
import statistics
from collections import Counter
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Aggregate reference video analyses.")
    parser.add_argument("--input-dir", default="analysis")
    parser.add_argument("--out-dir", default="output")
    args = parser.parse_args()

    in_dir = Path(args.input_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    sheets_out = out_dir / "sheets"
    sheets_out.mkdir(parents=True, exist_ok=True)

    results: list[dict] = []
    for rfile in sorted(in_dir.rglob("result.json")):
        data = json.loads(rfile.read_text(encoding="utf-8"))
        results.append(data)
        sheet = rfile.parent / "sheet.png"
        if sheet.exists():
            target = sheets_out / f"{data.get('index', 0):02d}_{data.get('id', 'vid')}.png"
            target.write_bytes(sheet.read_bytes())

    results.sort(key=lambda x: int(x.get("index", 0)))
    ok = [r for r in results if r.get("status") == "ok" and r.get("spec")]
    failed = [r for r in results if r not in ok]

    res_counts = Counter(f"{r['spec']['width']}x{r['spec']['height']}" for r in ok)
    fps_counts = Counter(r["spec"]["fps_str"] for r in ok)
    orient_counts = Counter(r["spec"]["orientation"] for r in ok)

    durations = [float(r["spec"]["duration"]) for r in ok]
    avg_shots = [float(r["shots"]["avg_shot_duration"]) for r in ok if r.get("shots")]
    cuts_pm = [float(r["shots"]["cuts_per_min"]) for r in ok if r.get("shots")]
    brights = [float(r["visual_stats"]["avg_brightness"]) for r in ok if r.get("visual_stats")]
    sats = [float(r["visual_stats"]["avg_saturation"]) for r in ok if r.get("visual_stats")]

    all_colors: list[str] = []
    for r in ok:
        all_colors.extend(r.get("shots", {}).get("accent_colors", []))
        all_colors.extend(r.get("visual_stats", {}).get("sample_accents", []))
    top_colors = [c for c, _ in Counter(all_colors).most_common(12)]

    dna = {
        "total_videos": len(results),
        "analyzed_ok": len(ok),
        "failed_count": len(failed),
        "consensus": {
            "top_resolutions": res_counts.most_common(5),
            "top_fps": fps_counts.most_common(5),
            "orientation": orient_counts.most_common(3),
            "duration_median_s": round(statistics.median(durations), 2) if durations else None,
            "duration_min_s": round(min(durations), 2) if durations else None,
            "duration_max_s": round(max(durations), 2) if durations else None,
            "avg_shot_duration_median_s": round(statistics.median(avg_shots), 2) if avg_shots else None,
            "cuts_per_min_median": round(statistics.median(cuts_pm), 2) if cuts_pm else None,
            "avg_brightness": round(statistics.mean(brights), 3) if brights else None,
            "avg_saturation": round(statistics.mean(sats), 3) if sats else None,
            "top_accent_colors": top_colors,
        },
        "videos": [
            {
                "index": r.get("index"),
                "id": r.get("id"),
                "url": r.get("url"),
                "status": r.get("status"),
                "title": r.get("meta", {}).get("title", ""),
                "uploader": r.get("meta", {}).get("uploader", ""),
                "width": r.get("spec", {}).get("width"),
                "height": r.get("spec", {}).get("height"),
                "fps_str": r.get("spec", {}).get("fps_str"),
                "duration": r.get("spec", {}).get("duration"),
                "shot_count": r.get("shots", {}).get("shot_count"),
                "avg_shot_duration": r.get("shots", {}).get("avg_shot_duration"),
                "cuts_per_min": r.get("shots", {}).get("cuts_per_min"),
                "avg_brightness": r.get("visual_stats", {}).get("avg_brightness"),
                "avg_saturation": r.get("visual_stats", {}).get("avg_saturation"),
                "accents": r.get("shots", {}).get("accent_colors", [])[:4],
                "error": r.get("meta", {}).get("error") or r.get("error"),
            }
            for r in results
        ],
    }

    (out_dir / "style_dna.json").write_text(json.dumps(dna, indent=2), encoding="utf-8")

    # Markdown summary report
    lines = [
        "# Reference Style DNA Report",
        "",
        f"- **Total videos**: {dna['total_videos']}",
        f"- **Analyzed OK**: {dna['analyzed_ok']}",
        f"- **Failed / blocked**: {dna['failed_count']}",
        "",
        "## Consensus Technical Profile",
        f"- **Top resolutions**: {dna['consensus']['top_resolutions']}",
        f"- **Top FPS**: {dna['consensus']['top_fps']}",
        f"- **Orientation**: {dna['consensus']['orientation']}",
        f"- **Duration (median / min–max)**: {dna['consensus']['duration_median_s']}s ({dna['consensus']['duration_min_s']}–{dna['consensus']['duration_max_s']}s)",
        f"- **Avg shot duration (median)**: {dna['consensus']['avg_shot_duration_median_s']}s",
        f"- **Cuts per minute (median)**: {dna['consensus']['cuts_per_min_median']}",
        f"- **Brightness / Saturation**: {dna['consensus']['avg_brightness']} / {dna['consensus']['avg_saturation']}",
        f"- **Top accent colors**: {', '.join(top_colors[:8])}",
        "",
        "## Per-Video Breakdown",
        "| # | ID | Status | Res | FPS | Dur | Shots | Cuts/m | Title |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for v in dna["videos"]:
        res_s = f"{v['width']}x{v['height']}" if v["width"] else "-"
        fps_s = str(v["fps_str"] or "-")
        dur_s = f"{v['duration']}s" if v["duration"] is not None else "-"
        sc = str(v["shot_count"] if v["shot_count"] is not None else "-")
        cpm = str(v["cuts_per_min"] if v["cuts_per_min"] is not None else "-")
        title = (v["title"] or v["error"] or "-").replace("|", "/")[:60]
        lines.append(f"| {v['index']} | `{v['id']}` | {v['status']} | {res_s} | {fps_s} | {dur_s} | {sc} | {cpm} | {title} |")

    (out_dir / "STYLE_REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
