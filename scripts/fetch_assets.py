#!/usr/bin/env python3
"""Fetch 3D .glb/.gltf assets with multi-source fallback: Objaverse (HF), Poly Haven (CC0), Sketchfab, or URL."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

USER_AGENT = "antygravity-worker/1.0 (https://github.com/iyonnnn01-lgtm/antygravity-worker)"


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9_-]+", "_", text.lower()).strip("_") or "asset"


def update_manifest(manifest_path: Path, entry: dict) -> None:
    if manifest_path.exists():
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        data = {"assets": []}
    data["assets"] = [a for a in data.get("assets", []) if a.get("file") != entry.get("file")]
    data["assets"].append(entry)
    manifest_path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def list_objaverse_categories(query: str) -> None:
    import objaverse

    lvis = objaverse.load_lvis_annotations()
    q = query.lower().strip()
    matches = sorted(cat for cat in lvis.keys() if not q or q in cat.lower())
    for cat in matches[:50]:
        print(f"{cat} ({len(lvis[cat])} models)")
    print(f"Total matched categories: {len(matches)}")


def fetch_objaverse(query: str, out_dir: Path, limit: int, uids_arg: str) -> list[dict]:
    import objaverse

    selected_uids: list[str] = []
    matched_category = ""
    if uids_arg:
        selected_uids = [u.strip() for u in uids_arg.split(",") if u.strip()][:limit]
    else:
        lvis = objaverse.load_lvis_annotations()
        q = slugify(query)
        exact = next((k for k in lvis if slugify(k) == q), None)
        partial = exact or next((k for k in lvis if q in slugify(k)), None)
        if not partial:
            print(f"[objaverse] No LVIS category matched '{query}'.")
            return []
        matched_category = partial
        selected_uids = list(lvis[partial])[:limit]
        print(f"[objaverse] Matched LVIS '{partial}' -> downloading {len(selected_uids)} GLB(s)...")

    paths = objaverse.load_objects(uids=selected_uids)
    annotations = objaverse.load_annotations(uids=list(paths.keys()))

    entries: list[dict] = []
    for idx, (uid, src_path) in enumerate(paths.items(), start=1):
        src = Path(src_path)
        name_part = slugify(matched_category or query or uid)
        dest_name = f"{name_part}_{uid[:8]}.glb"
        dest = out_dir / dest_name
        shutil.copy2(src, dest)
        ann = annotations.get(uid, {}) if isinstance(annotations, dict) else {}
        entry = {
            "source": "allenai/objaverse",
            "uid": uid,
            "category": matched_category,
            "name": ann.get("name", dest_name),
            "license": ann.get("license", "check-objaverse-metadata"),
            "attribution": (ann.get("user", {}) or {}).get("username", ""),
            "url": "https://huggingface.co/datasets/allenai/objaverse",
            "file": f"./assets/{dest_name}",
            "size_kb": round(dest.stat().st_size / 1024, 1),
        }
        update_manifest(out_dir / "manifest.json", entry)
        entries.append(entry)
        print(f"  [{idx}] saved {dest} ({entry['size_kb']} KB, license={entry['license']})")
    return entries


def fetch_polyhaven(query: str, out_dir: Path, limit: int) -> list[dict]:
    """Search & download CC0 glTF models from Poly Haven (no API key required)."""
    req = urllib.request.Request(
        "https://api.polyhaven.com/assets?t=models",
        headers={"User-Agent": USER_AGENT},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        catalog = json.loads(resp.read().decode("utf-8"))

    q = query.lower().strip()
    matches: list[tuple[str, dict]] = []
    for asset_id, meta in catalog.items():
        haystack = " ".join([
            asset_id,
            meta.get("name", ""),
            " ".join(meta.get("tags", [])),
            " ".join(meta.get("categories", [])),
        ]).lower()
        if q in haystack:
            matches.append((asset_id, meta))

    if not matches:
        print(f"[polyhaven] No CC0 models matched '{query}'.")
        return []

    entries: list[dict] = []
    for asset_id, meta in matches[:limit]:
        files_req = urllib.request.Request(
            f"https://api.polyhaven.com/files/{asset_id}",
            headers={"User-Agent": USER_AGENT},
        )
        with urllib.request.urlopen(files_req, timeout=30) as fresp:
            files_data = json.loads(fresp.read().decode("utf-8"))
        gltf_tree = (files_data.get("gltf") or {})
        res_key = "1k" if "1k" in gltf_tree else (next(iter(gltf_tree.keys()), None))
        if not res_key:
            continue
        gltf_entry = gltf_tree[res_key].get("gltf") or {}
        gltf_url = gltf_entry.get("url")
        if not gltf_url:
            continue

        model_dir = out_dir / f"ph_{slugify(asset_id)}"
        model_dir.mkdir(parents=True, exist_ok=True)
        dest = model_dir / f"{slugify(asset_id)}.gltf"
        dl_req = urllib.request.Request(gltf_url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(dl_req, timeout=60) as dresp:
            dest.write_bytes(dresp.read())

        # Download included binary buffers & textures
        for rel_path, inc_meta in (gltf_tree[res_key].get("include") or {}).items():
            inc_url = inc_meta.get("url")
            if not inc_url or ".." in rel_path:
                continue
            inc_dest = model_dir / rel_path
            inc_dest.parent.mkdir(parents=True, exist_ok=True)
            ireq = urllib.request.Request(inc_url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(ireq, timeout=60) as iresp:
                inc_dest.write_bytes(iresp.read())

        entry = {
            "source": "polyhaven-cc0",
            "uid": asset_id,
            "name": meta.get("name", asset_id),
            "license": "CC0",
            "attribution": "Poly Haven",
            "url": f"https://polyhaven.com/a/{asset_id}",
            "file": f"./assets/ph_{slugify(asset_id)}/{dest.name}",
            "size_kb": round(dest.stat().st_size / 1024, 1),
        }
        update_manifest(out_dir / "manifest.json", entry)
        entries.append(entry)
        print(f"  [polyhaven] saved {dest} (CC0)")
    return entries


def fetch_sketchfab(query: str, out_dir: Path, limit: int) -> list[dict]:
    token = os.environ.get("SKETCHFAB_TOKEN", "").strip()
    search_url = (
        "https://api.sketchfab.com/v3/search?type=models&downloadable=true"
        f"&sort_by=-likeCount&count={min(24, max(limit, 5))}&q={urllib.parse.quote(query)}"
    )
    req = urllib.request.Request(search_url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    results = payload.get("results", [])
    if not results:
        print(f"[sketchfab] No downloadable models found for '{query}'.")
        return []

    entries: list[dict] = []
    for item in results[:limit]:
        uid = item.get("uid", "")
        name = item.get("name", uid)
        viewer_url = item.get("viewerUrl", f"https://sketchfab.com/3d-models/{uid}")
        lic = (item.get("license") or {}).get("slug", "check-sketchfab-license")
        author = (item.get("user") or {}).get("username", "")

        if not token:
            print(f"[sketchfab] FOUND (set SKETCHFAB_TOKEN to auto-download): {name} | {lic} | {viewer_url}")
            entries.append({"source": "sketchfab-link", "uid": uid, "name": name, "license": lic, "url": viewer_url})
            continue

        dl_req = urllib.request.Request(
            f"https://api.sketchfab.com/v3/models/{uid}/download",
            headers={"Authorization": f"Token {token}", "User-Agent": USER_AGENT},
        )
        with urllib.request.urlopen(dl_req, timeout=30) as dl_resp:
            dl_info = json.loads(dl_resp.read().decode("utf-8"))
        glb_url = (dl_info.get("glb") or {}).get("url")
        if not glb_url:
            continue
        dest_name = f"sf_{slugify(name)[:24]}_{uid[:8]}.glb"
        dest = out_dir / dest_name
        urllib.request.urlretrieve(glb_url, dest)
        entry = {
            "source": "sketchfab",
            "uid": uid,
            "name": name,
            "license": lic,
            "attribution": author,
            "url": viewer_url,
            "file": f"./assets/{dest_name}",
            "size_kb": round(dest.stat().st_size / 1024, 1),
        }
        update_manifest(out_dir / "manifest.json", entry)
        entries.append(entry)
        print(f"  [sketchfab] saved {dest} ({entry['size_kb']} KB, license={lic})")
    return entries


def fetch_direct_url(url: str, name: str, out_dir: Path) -> list[dict]:
    if not (url.startswith("http://") or url.startswith("https://")):
        raise SystemExit("URL must start with http:// or https://")
    dest_name = f"{slugify(name)}.glb"
    dest = out_dir / dest_name
    subprocess.run(["curl", "-fsSL", url, "-o", str(dest)], check=True)
    entry = {
        "source": "direct-url",
        "name": name,
        "license": "verify-source-license",
        "url": url,
        "file": f"./assets/{dest_name}",
        "size_kb": round(dest.stat().st_size / 1024, 1),
    }
    update_manifest(out_dir / "manifest.json", entry)
    print(f"Saved {dest} ({entry['size_kb']} KB)")
    return [entry]


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch 3D GLB/glTF assets with multi-source fallback.")
    parser.add_argument("--source", default="all", choices=["all", "objaverse", "polyhaven", "sketchfab", "url"])
    parser.add_argument("--query", default="", help="Object/animal/prop keyword or LVIS category")
    parser.add_argument("--uids", default="", help="Comma-separated Objaverse UIDs (optional)")
    parser.add_argument("--url", default="", help="Direct .glb URL when --source url")
    parser.add_argument("--name", default="model", help="Output filename stem when --source url")
    parser.add_argument("--limit", type=int, default=1)
    parser.add_argument("--out-dir", default="threejs-kit/assets")
    parser.add_argument("--list-categories", action="store_true", help="List matching Objaverse LVIS categories")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.list_categories:
        list_objaverse_categories(args.query)
        return

    entries: list[dict] = []
    if args.source == "all":
        if not args.query:
            raise SystemExit("--query is required for --source all")
        # Cascade: Objaverse (HF) -> Poly Haven (CC0) -> Sketchfab
        try:
            entries = fetch_objaverse(args.query, out_dir, max(1, args.limit), args.uids)
        except Exception as exc:
            print(f"[objaverse] skipped: {exc}")
        if not entries:
            try:
                entries = fetch_polyhaven(args.query, out_dir, max(1, args.limit))
            except Exception as exc:
                print(f"[polyhaven] skipped: {exc}")
        if not entries:
            try:
                entries = fetch_sketchfab(args.query, out_dir, max(1, args.limit))
            except Exception as exc:
                print(f"[sketchfab] skipped: {exc}")
        if not entries:
            print(
                f"FALLBACK_REQUIRED: No downloadable 3D asset found for '{args.query}'.\n"
                "  -> Tier 2: Build a recognizable stylized procedural model in threejs-kit/procedural-models.js\n"
                "     (NEVER use an abstract TorusKnotGeometry placeholder!).\n"
                "  -> Tier 3: Search external CC0 libraries (Poly Pizza, Quaternius, Kenney) or use a 2D cutout sprite."
            )
    elif args.source == "objaverse":
        entries = fetch_objaverse(args.query, out_dir, max(1, args.limit), args.uids)
    elif args.source == "polyhaven":
        if not args.query:
            raise SystemExit("--query is required for --source polyhaven")
        entries = fetch_polyhaven(args.query, out_dir, max(1, args.limit))
    elif args.source == "sketchfab":
        if not args.query:
            raise SystemExit("--query is required for --source sketchfab")
        entries = fetch_sketchfab(args.query, out_dir, max(1, args.limit))
    else:
        if not args.url:
            raise SystemExit("--url is required for --source url")
        entries = fetch_direct_url(args.url, args.name, out_dir)


if __name__ == "__main__":
    main()
