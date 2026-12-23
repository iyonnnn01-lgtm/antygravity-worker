#!/usr/bin/env python3
"""Fetch MIT-licensed official Three.js rigged humanoid mocap GLB characters into threejs-kit/assets/characters/.

Downloads are gitignored (zero repository bloat) and cached in GitHub Actions.
Users can also drop custom Mixamo .glb characters/clips directly into:
  threejs-kit/assets/characters/
  threejs-kit/assets/animations/
"""

from __future__ import annotations

import argparse
import urllib.request
from pathlib import Path

BASE_URL = "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf"
MODELS = {
    "Xbot.glb": f"{BASE_URL}/Xbot.glb",
    "Soldier.glb": f"{BASE_URL}/Soldier.glb",
    "Michelle.glb": f"{BASE_URL}/Michelle.glb",
}


def download_if_missing(name: str, url: str, dest_dir: Path, force: bool = False) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    out = dest_dir / name
    if out.exists() and out.stat().st_size > 10_000 and not force:
        print(f"[cached] {out} ({out.stat().st_size:,} bytes)")
        return out
    print(f"[fetch]  {name} <- {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "antygravity-worker/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    out.write_bytes(data)
    print(f"[saved]  {out} ({len(data):,} bytes)")
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch MIT-licensed rigged mocap GLB characters for Three.js.")
    parser.add_argument("--out-dir", default="threejs-kit/assets/characters", help="Target directory for .glb characters")
    parser.add_argument("--models", default="Soldier.glb,Xbot.glb", help="Comma-separated model names (Soldier.glb,Xbot.glb,Michelle.glb)")
    parser.add_argument("--force", action="store_true", help="Re-download even if cached")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    selected = [m.strip() for m in args.models.split(",") if m.strip()]
    for name in selected:
        if name not in MODELS:
            print(f"[skip] unknown model: {name}")
            continue
        try:
            download_if_missing(name, MODELS[name], out_dir, force=args.force)
        except Exception as exc:
            print(f"[warn] failed to fetch {name}: {exc}")


if __name__ == "__main__":
    main()
