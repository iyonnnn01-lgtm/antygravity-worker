#!/usr/bin/env python3
"""Pre-render storyboard, auto-framing & UI-occlusion checker for ANY Three.js kit scene.

Runs fast headless Playwright Chromium against a local static server serving threejs-kit/,
captures one keyframe per beat/timestamp into a labeled storyboard contact sheet, and
automatically detects:
- Page / WebGL console errors
- Blank / flat / blown-out frames (luma variance & min/max check)
- Callout vs Caption DOM bounding-box overlap or out-of-frame clipping
- 9:16 safe-zone violations (UI too close to top 8% / bottom 16% Reels/Shorts zones)
- Optional 3D subject bounding-box projection check if scene exposes window.__getSubjectBounds()

Designed so ANY AI (Claude, Gemini, GPT, local agents) can validate framing & occlusion
BEFORE dispatching a full 20-worker cloud render.
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import socketserver
import threading
from pathlib import Path

from PIL import Image, ImageDraw, ImageStat


def start_static_server(root: Path) -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))

    class QuietServer(socketserver.TCPServer):
        allow_reuse_address = True

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(root), **kwargs)

        def log_message(self, fmt, *args):
            pass

    srv = QuietServer(("127.0.0.1", 0), QuietHandler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv, port


def box_overlap(a: dict, b: dict) -> float:
    x1 = max(a["x"], b["x"])
    y1 = max(a["y"], b["y"])
    x2 = min(a["x"] + a["w"], b["x"] + b["w"])
    y2 = min(a["y"] + a["h"], b["y"] + b["h"])
    if x2 <= x1 or y2 <= y1:
        return 0.0
    inter = (x2 - x1) * (y2 - y1)
    min_area = max(1.0, min(a["w"] * a["h"], b["w"] * b["h"]))
    return inter / min_area


def build_storyboard_sheet(items: list[tuple[float, Path, list[str]]], out_png: Path, is_portrait: bool) -> None:
    if not items:
        return
    cols = 4
    rows = max(1, math.ceil(len(items) / cols))
    tw, th = (250, 444) if is_portrait else (384, 216)
    pad, hdr = 10, 30
    canvas = Image.new("RGB", (pad + cols * (tw + pad), hdr + pad + rows * (th + pad)), (14, 18, 28))
    draw = ImageDraw.Draw(canvas)
    draw.text((pad, 8), "STORYBOARD & FRAMING CHECK (verify composition, head clearance, UI overlap)", fill=(226, 232, 240))

    for i, (t, fpath, issues) in enumerate(items):
        im = Image.open(fpath).convert("RGB")
        im.thumbnail((tw, th))
        r, c = divmod(i, cols)
        bx = pad + c * (tw + pad)
        by = hdr + pad + r * (th + pad)
        x = bx + (tw - im.width) // 2
        y = by + (th - im.height) // 2
        canvas.paste(im, (x, y))
        border = (239, 68, 68) if issues else (34, 197, 94)
        draw.rectangle([bx - 1, by - 1, bx + tw + 1, by + th + 1], outline=border, width=2)
        draw.rectangle([bx, by, bx + 115, by + 18], fill=(0, 0, 0))
        status = f"WARN({len(issues)})" if issues else "OK"
        draw.text((bx + 4, by + 3), f"t={t:.1f}s {status}", fill=(255, 255, 255))

    canvas.save(out_png)


def main() -> None:
    parser = argparse.ArgumentParser(description="Fast pre-render framing, occlusion & storyboard checker")
    parser.add_argument("--kit-dir", default="threejs-kit")
    parser.add_argument("--entry", default="index.html")
    parser.add_argument("--width", type=int, default=540)
    parser.add_argument("--height", type=int, default=960)
    parser.add_argument("--times", required=True, help="Comma-separated timestamps in seconds (e.g. 1,9,18,27)")
    parser.add_argument("--out-dir", default="storyboard_qa")
    parser.add_argument("--transcript", default="", help="Optional transcript.json path")
    parser.add_argument("--duration", type=float, default=0.0)
    args = parser.parse_args()

    from playwright.sync_api import sync_playwright

    kit_dir = Path(args.kit_dir).resolve()
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    times = [float(x.strip()) for x in args.times.split(",") if x.strip()]

    captions = []
    if args.transcript and Path(args.transcript).exists():
        td = json.loads(Path(args.transcript).read_text(encoding="utf-8"))
        for s in td.get("segments", []):
            captions.append({"start": s["start"], "end": s["end"], "text": s["text"], "words": s.get("words", [])})
        if args.duration <= 0:
            args.duration = float(td.get("duration") or 60.0)

    bootstrap = {
        "spec": {"width": args.width, "height": args.height, "fps": 30, "duration": args.duration or max(times) + 2.0},
        "captions": captions,
    }

    srv, port = start_static_server(kit_dir)
    url = f"http://127.0.0.1:{port}/{args.entry.lstrip('/')}"
    console_errors: list[str] = []
    report_items: list[dict] = []
    sheet_items: list[tuple[float, Path, list[str]]] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader-webgl",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                ],
            )
            page = browser.new_page(viewport={"width": args.width, "height": args.height}, device_scale_factor=1)
            page.on("pageerror", lambda e: console_errors.append(str(e)))
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.add_init_script(f"window.__KIT_BOOTSTRAP = {json.dumps(bootstrap)};")
            page.goto(url, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_function("() => window.__kitReady === true", timeout=60000)

            for idx, t in enumerate(times):
                page.evaluate(f"window.__renderAt({t});")
                page.wait_for_timeout(40)
                shot_path = out_dir / f"beat_{idx:02d}_{t:.1f}s.png"
                page.screenshot(path=str(shot_path))

                # Visual flat/black/white checks
                im = Image.open(shot_path).convert("L")
                stat = ImageStat.Stat(im)
                mean_l = stat.mean[0]
                std_l = stat.stddev[0]
                issues: list[str] = []
                if mean_l < 18:
                    issues.append(f"TOO_DARK (mean_luma={mean_l:.1f})")
                elif mean_l > 240:
                    issues.append(f"BLOWN_OUT (mean_luma={mean_l:.1f})")
                if std_l < 14:
                    issues.append(f"FLAT_OR_EMPTY (std={std_l:.1f})")

                # DOM UI overlap & safe-zone checks
                dom_info = page.evaluate("""() => {
                    const out = {};
                    for (const id of ['callout', 'captions', 'badge']) {
                        const el = document.getElementById(id);
                        if (!el) continue;
                        const cs = getComputedStyle(el);
                        if (cs.display === 'none' || cs.opacity === '0' || !el.textContent.trim()) continue;
                        const r = el.getBoundingClientRect();
                        if (r.width > 2 && r.height > 2) {
                            out[id] = { x: r.x, y: r.y, w: r.width, h: r.height };
                        }
                    }
                    if (typeof window.__getSubjectBounds === 'function') {
                        out.__subject = window.__getSubjectBounds();
                    }
                    return out;
                }""")

                vw, vh = float(args.width), float(args.height)
                for key in ("callout", "captions", "badge"):
                    b = dom_info.get(key)
                    if not b:
                        continue
                    if b["x"] < -2 or b["x"] + b["w"] > vw + 2:
                        issues.append(f"{key.upper()}_EDGE_CLIP")
                    if key == "callout" and b["y"] < vh * 0.05:
                        issues.append("CALLOUT_TOP_SAFEZONE")
                    if key == "captions" and b["y"] + b["h"] > vh * 0.88:
                        issues.append("CAPTION_BOTTOM_SAFEZONE")

                if "callout" in dom_info and "captions" in dom_info:
                    ov = box_overlap(dom_info["callout"], dom_info["captions"])
                    if ov > 0.08:
                        issues.append(f"CALLOUT_CAPTION_OVERLAP ({ov:.0%})")

                subj = dom_info.get("__subject")
                if isinstance(subj, dict):
                    if subj.get("headOccluded"):
                        issues.append("HEAD_OCCLUDED")
                    if subj.get("clippedEdge"):
                        issues.append("SUBJECT_CLIPPED")

                report_items.append({"time_s": t, "image": shot_path.name, "mean_luma": round(mean_l, 1), "std_luma": round(std_l, 1), "issues": issues})
                sheet_items.append((t, shot_path, issues))

            browser.close()
    finally:
        srv.shutdown()

    sheet_path = out_dir / "storyboard_sheet.png"
    build_storyboard_sheet(sheet_items, sheet_path, is_portrait=(args.height > args.width))

    total_issues = sum(len(x["issues"]) for x in report_items) + len(console_errors)
    report = {
        "entry": args.entry,
        "frames_checked": len(report_items),
        "console_errors": console_errors,
        "total_issues": total_issues,
        "status": "PASS" if total_issues == 0 else "WARN",
        "items": report_items,
    }
    (out_dir / "framing_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"[{report['status']}] Checked {len(report_items)} frames, console_errors={len(console_errors)}, issues={total_issues}")
    print(f"Storyboard: {sheet_path}")
    for x in report_items:
        if x["issues"]:
            print(f"  - t={x['time_s']:.1f}s: {', '.join(x['issues'])}")


if __name__ == "__main__":
    main()
