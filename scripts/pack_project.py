#!/usr/bin/env python3
"""Bundle a why-it-works short project into a single clean .zip for GitHub Release rendering.

Mirrors the render-release workflow:
  python3 scripts/pack_project.py drumgrill --out dist/drumgrill.zip
Then upload dist/drumgrill.zip to a GitHub Release and dispatch `.github/workflows/render-bundle.yml`
with `mode=release-zip`.
"""

from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

EXCLUDE_DIRS = {"node_modules", ".git", "out", "__pycache__", ".venv", "dist"}
EXCLUDE_EXTS = {".pyc", ".tmp", ".log"}


def main() -> None:
    parser = argparse.ArgumentParser(description="Package a why-it-works short project into a Release-ready ZIP.")
    parser.add_argument("slug", help="Short folder name inside why-it-works/shorts/")
    parser.add_argument("--root", default="why-it-works", help="Engine root directory")
    parser.add_argument("--out", default="", help="Output zip path (default: dist/<slug>.zip)")
    args = parser.parse_args()

    eng_root = Path(args.root).resolve()
    short_dir = eng_root / "shorts" / args.slug
    if not short_dir.is_dir():
        raise SystemExit(f"Short directory not found: {short_dir}")

    out_path = Path(args.out) if args.out else Path("dist") / f"{args.slug}.zip"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    include_tops = ["engine", "scripts", "aiquest", "package.json", "package-lock.json", "requirements.txt", "NOTICES.md"]
    added = 0
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for name in include_tops:
            p = eng_root / name
            if p.is_file():
                zf.write(p, arcname=name)
                added += 1
            elif p.is_dir():
                for fp in sorted(p.rglob("*")):
                    if not fp.is_file():
                        continue
                    rel = fp.relative_to(eng_root)
                    if any(part in EXCLUDE_DIRS for part in rel.parts) or fp.suffix.lower() in EXCLUDE_EXTS:
                        continue
                    zf.write(fp, arcname=str(rel))
                    added += 1

        # Add ONLY the requested short folder (keeps zip tiny!)
        for fp in sorted(short_dir.rglob("*")):
            if not fp.is_file():
                continue
            rel = fp.relative_to(eng_root)
            if any(part in EXCLUDE_DIRS for part in rel.parts) or fp.suffix.lower() in EXCLUDE_EXTS:
                continue
            zf.write(fp, arcname=str(rel))
            added += 1

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Packed {added} files -> {out_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
