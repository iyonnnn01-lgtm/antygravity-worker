#!/usr/bin/env python3
"""Build an installable .skill zip release in skill-releases/ (modeled after render-release).

Bundles:
- Universal AI Director & QA skills (`skills/ai-director/`, `skills/video-qa-reviewer/`)
- Measured style/motion/craft contracts (`STYLE.md`, `MOTION.md`, `CRAFT.md`, `references/*_numbers.json`)
- Shot library (`threejs-kit/director/shot-library.json`)
- Lean `why-it-works` engine source (without node_modules/out/large audio)
"""

from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

EXCLUDE_DIRS = {"node_modules", ".git", "out", "__pycache__", ".venv", "dist", "videos"}


def main() -> None:
    parser = argparse.ArgumentParser(description="Build installable .skill zip release")
    parser.add_argument("--version", default="v1.0.0")
    parser.add_argument("--out-dir", default="skill-releases")
    args = parser.parse_args()

    repo = Path(__file__).resolve().parent.parent
    out_dir = repo / args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    out_zip = out_dir / f"antygravity-director-{args.version}.skill"

    include_files = [
        "CLAUDE.md",
        "AGENTS.md",
        "STYLE.md",
        "MOTION.md",
        "CRAFT.md",
        "references/style_numbers.json",
        "references/motion_numbers.json",
        "references/craft_numbers.json",
        "threejs-kit/director/shot-library.json",
        "scripts/pack_project.py",
        "scripts/check_framing_occlusion.py",
        "scripts/qa_audit.py",
        "scripts/transcribe_whisper.py",
        ".github/workflows/preview-stills.yml",
        ".github/workflows/render-bundle.yml",
    ]
    include_dirs = [
        "skills/ai-director",
        "skills/video-qa-reviewer",
        "why-it-works/engine",
        "why-it-works/scripts",
    ]

    added = 0
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        root_name = "antygravity-director"
        for rel in include_files:
            fp = repo / rel
            if fp.is_file():
                zf.write(fp, arcname=f"{root_name}/{rel}")
                added += 1
        for d in include_dirs:
            dp = repo / d
            if not dp.is_dir():
                continue
            for fp in sorted(dp.rglob("*")):
                if not fp.is_file():
                    continue
                rel = fp.relative_to(repo)
                if any(part in EXCLUDE_DIRS for part in rel.parts):
                    continue
                zf.write(fp, arcname=f"{root_name}/{rel}")
                added += 1

    size_kb = out_zip.stat().st_size / 1024
    print(f"Built {out_zip} ({added} files, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
