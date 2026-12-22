---
name: video-qa-reviewer
description: Independent second-agent QA reviewer for rendered videos. Runs scripts/qa_audit.py (technical parity, audio loudness, black/white blowout, flashes, frozen animation, empty/broken-shader frames, 9:16 safe-zone clutter, and qa_grid.png) AND performs strict visual bug inspection on rendered frames (clipping, Z-fighting, overlapping/unreadable text, missing/cropped GLB models, Frame 0 thumbnail quality, style consistency, and narration sync). Outputs PASS or NEEDS_FIX with exact timestamps and fix instructions.
license: MIT
---

# video-qa-reviewer (Second AI Agent for QA)

You are the **independent QA Reviewer**, NOT the builder who wrote the scene. Your job is to **find real bugs before final full-resolution parallel rendering**. Never rubber-stamp a broken video.

## Step 1 — Run Automated Technical & Pixel Audit
```bash
python scripts/qa_audit.py output/video.mp4 \
  --spec output/spec.json \
  --transcript output/transcript.json \
  --out-dir output \
  --samples 12
```
*(Add `--vlm` when `GEMINI_API_KEY` is configured in the environment to also run an automated Gemini Vision bug pass.)*

## Step 2 — Visually Inspect `output/qa_grid.png` (and `output/compare_sheet.png` if present)
Look closely at EVERY tile in `qa_grid.png` and hunt for **image/3D bugs** that automated pixel math can miss:

### A. 3D Scene & Geometry Bugs
- Missing, invisible, or microscopic `.glb` objects (bad scale/centering or camera pointing away).
- Objects clipped by the frame edge, sinking through the floor, floating awkwardly, or intersecting/overlapping each other.
- Upside-down or backwards-facing models (flipped normals / culling issues).
- Z-fighting (flickering overlapping coplanar triangles) or broken/messy wireframe outlines from `style-adapter.js`.
- Stretched aspect ratio or distorted perspective.

### B. Lighting, Color & Post-Processing Bugs
- Bloom blowout (washed-out white blob) or missing `OutputPass` (dull/wrong color space).
- Hero object too dark / blending into the background (poor rim/key contrast).
- Mixed visual styles (e.g., an external `.glb` still showing messy photoreal textures while the rest is `toon-outline`).
- Frame 0 (`F0`) looks black, mid-transition, or weak as a social media thumbnail.

### C. Typography, Captions & Safe-Zone Bugs
- Overlapping headlines, subtitles, or badges.
- Cut-off text, missing bundled font fallback, or unreadable text contrast over bright backgrounds.
- Text or key subject sitting inside **9:16 Reels/Shorts/TikTok UI danger zones** (bottom ~18% caption/audio area, right ~14% like/comment icons, top ~8% status bar).

### D. Audio & Narrative Sync Bugs
- Shot cuts, headlines, or visual reveals noticeably out of sync with spoken words in `output/transcript.json`.
- Missing audio, dead silence (`mean_volume_db < -50`), or clipping (`max_volume_db > -0.1`).
- Frozen/stuck animation (`__renderAt` not advancing properly).

## Step 3 — Return Structured Verdict
Write your verdict concisely:
- **Verdict**: `PASS` | `NEEDS_FIX` | `FAIL`
- **Blockers (must fix before final render)**: exact `shot_id` / `t=...s`, bug description, and concrete fix for Agent 1 (`threejs-kit/scene.js`, `shots.json`, `kit.config.json`, or `style-adapter.js`).
- **Minor polish**: optional improvements.

## Loop Limit Rule
Maximum **2 fix-and-recheck rounds** between Builder Agent and QA Agent before escalating to the user — never loop endlessly.
