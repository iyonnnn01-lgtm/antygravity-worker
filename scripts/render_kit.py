#!/usr/bin/env python3
"""Render deterministic PNG frames from threejs-kit matching spec.json, shots.json, and captions (.vtt)."""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import re
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def start_static_server(directory: Path) -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(directory))
    server = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def parse_vtt_time(raw: str) -> float:
    raw = raw.strip().replace(",", ".")
    parts = raw.split(":")
    if len(parts) == 3:
        return int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])
    if len(parts) == 2:
        return int(parts[0]) * 60 + float(parts[1])
    return float(parts[0])


def parse_vtt(vtt_path: Path) -> list[dict]:
    if not vtt_path.exists():
        return []
    text = vtt_path.read_text(encoding="utf-8", errors="ignore")
    cues: list[dict] = []
    blocks = re.split(r"\r?\n\r?\n+", text.strip())
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        time_line = next((ln for ln in lines if "-->" in ln), None)
        if not time_line:
            continue
        start_raw, end_raw = time_line.split("-->", 1)
        start = parse_vtt_time(start_raw.split()[0])
        end = parse_vtt_time(end_raw.split()[0])
        idx = lines.index(time_line)
        body = " ".join(lines[idx + 1 :])
        body = re.sub(r"<[^>]+>", "", body).strip()
        if not body or end <= start:
            continue
        words = body.split()
        cues.append(
            {
                "start": round(start, 3),
                "end": round(end, 3),
                "text": body,
                "words": words,
            }
        )
    return cues


def main() -> None:
    parser = argparse.ArgumentParser(description="Render Three.js kit frames matching reference video spec.")
    parser.add_argument("--spec", default="output/spec.json", help="Path to spec.json from probe_spec.py")
    parser.add_argument("--shots", default="output/shots.json", help="Path to shots.json from build_shots.py")
    parser.add_argument("--vtt", default="output/vo.vtt", help="Optional VTT subtitles for animated captions")
    parser.add_argument("--kit-dir", default="threejs-kit", help="Path to threejs-kit directory")
    parser.add_argument("--config", default="output/kit.config.json", help="Optional override config JSON")
    parser.add_argument("--frames-dir", default="output/frames", help="Output PNG frames directory")
    args = parser.parse_args()

    spec_path = Path(args.spec)
    shots_path = Path(args.shots)
    kit_dir = Path(args.kit_dir).resolve()
    frames_dir = Path(args.frames_dir)
    frames_dir.mkdir(parents=True, exist_ok=True)

    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    width = int(spec["width"])
    height = int(spec["height"])
    fps = float(spec["fps"])
    total_frames = int(spec["total_frames"])

    config_path = Path(args.config)
    if config_path.exists():
        kit_config = json.loads(config_path.read_text(encoding="utf-8"))
    else:
        kit_config = json.loads((kit_dir / "kit.config.json").read_text(encoding="utf-8"))

    shots_data = json.loads(shots_path.read_text(encoding="utf-8")) if shots_path.exists() else {"shots": []}
    captions = parse_vtt(Path(args.vtt))

    bootstrap_payload = {
        "spec": spec,
        "config": kit_config,
        "shots": shots_data.get("shots", []),
        "captions": captions,
    }

    server, port = start_static_server(kit_dir)
    url = f"http://127.0.0.1:{port}/index.html"
    console_errors: list[str] = []
    page_errors: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=[
                    "--use-gl=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                ],
            )
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.add_init_script(f"window.__KIT_BOOTSTRAP = {json.dumps(bootstrap_payload)};")
            page.goto(url, wait_until="networkidle")
            page.wait_for_function("() => window.__kitReady === true", timeout=45000)

            print(
                f"Rendering {total_frames} frames at {width}x{height} @ {spec['fps_str']} fps "
                f"({len(bootstrap_payload['shots'])} shots, {len(captions)} caption cues)..."
            )
            for idx in range(total_frames):
                t = idx / fps
                page.evaluate("(timeSec) => window.__renderAt(timeSec)", t)
                frame_path = frames_dir / f"frame_{idx + 1:05d}.png"
                page.screenshot(path=str(frame_path), type="png")
                if (idx + 1) % max(1, total_frames // 5) == 0 or idx == total_frames - 1:
                    print(f"  frame {idx + 1}/{total_frames} (t={t:.3f}s)")

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    if page_errors or console_errors:
        print("ERRORS DETECTED:")
        for err in page_errors:
            print("  PAGEERROR:", err)
        for err in console_errors:
            print("  CONSOLE:", err)
        raise SystemExit(1)

    print(f"Done: {total_frames} PNG frames written to {frames_dir}")


if __name__ == "__main__":
    main()
