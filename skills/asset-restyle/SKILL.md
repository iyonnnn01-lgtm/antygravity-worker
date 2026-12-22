---
name: asset-restyle
description: Fetch real 3D .glb object, prop, or animal shapes from Hugging Face Objaverse (allenai/objaverse) or downloadable Sketchfab models and automatically restyle them into the visual theme of a reference video inside threejs-kit using style-adapter.js (toon-outline, clay-matte, pbr-studio, neon-cyber, silhouette-glow). Use whenever a video needs realistic silhouettes or recognizable props/animals instead of generic primitive geometry.
license: MIT
---

# asset-restyle

Pure Three.js primitives are great for abstract motion graphics, UI, and rings — but weak for recognizable **animals, characters, vehicles, and everyday props**. Use this skill to pull real **base geometry (`.glb`)** from **Objaverse (Hugging Face)** or **Sketchfab (downloadable)**, then **override its shaders/materials** so every asset matches the exact visual style of the reference video.

## Supported Sources
1. **Hugging Face — Objaverse (`allenai/objaverse`)**: 800K+ 3D `.glb` objects indexed across 1,156 LVIS categories (requires `pip install objaverse`).
2. **Sketchfab (downloadable filter)**: `https://sketchfab.com/search?features=downloadable&type=models` (set `SKETCHFAB_TOKEN` in environment/Secrets for automated API download, or download manually into `threejs-kit/assets/`).
3. **Direct `.glb` URL**: any verified CC0/CC-BY/MIT `.glb` URL.

## Workflow

1. **Search for matching categories before downloading**:
   ```bash
   python scripts/fetch_assets.py --source objaverse --list-categories --query "duck"
   ```

2. **Download only the assets needed for the current story** (never commit huge unused batches into Git):
   ```bash
   # From Hugging Face Objaverse (saves to threejs-kit/assets/ + updates manifest.json)
   python scripts/fetch_assets.py --source objaverse --query "duck" --limit 1

   # From Sketchfab (requires SKETCHFAB_TOKEN for auto-download; without token prints links & licenses)
   python scripts/fetch_assets.py --source sketchfab --query "platypus" --limit 2

   # From direct .glb URL
   python scripts/fetch_assets.py --source url --url "https://example.com/model.glb" --name prop_name
   ```

3. **Always verify license & attribution** inside `threejs-kit/assets/manifest.json` (`CC0` / `CC-BY` / `MIT`). Credit authors where required.

4. **Restyle to match the reference video's visual theme**:
   In `output/kit.config.json` (or per-shot in `shots.json`), set:
   - `"modelPath": "./assets/<downloaded>.glb"`
   - `"styleMode"`:
     - **`toon-outline`** — Cel-shaded flat explainer style + dark crisp outlines (great for educational Shorts / animated stories)
     - **`clay-matte`** — Soft pastel diorama / clay look
     - **`pbr-studio`** — Sleek glossy studio PBR + `RoomEnvironment` / HDR reflections
     - **`neon-cyber`** — Dark metallic hull + glowing emissive rim & edge lines + Bloom
     - **`silhouette-glow`** — Dramatic mystery silhouette with glowing contour edges
   - `"preserveColorWeight"`: `0.0` (100% reference palette override) to `0.6` (keeps partial original color cues like fur/beak contrast while harmonizing with the reference palette).

5. **Inspect rendered keyframes via Playwright (`webapp-testing` / `render_kit.py`)** to confirm framing, silhouette clarity, outline weight, and lighting match the reference video before launching a full parallel render.

## Rules
- Never commit `SKETCHFAB_TOKEN` or `HF_TOKEN` into the repo — use GitHub Secrets or local env vars.
- Keep `threejs-kit/assets/` lean; put large reusable packs in GitHub Release `refs-v1` instead of Git history.
- Always run `applyReferenceStyle()` after loading any external `.glb` so mixed-source models share one cohesive visual identity.
