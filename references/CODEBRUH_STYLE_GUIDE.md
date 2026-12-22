# CODEBRUH Visual & Technical Style Guide (15-Video Consensus)

Derived directly from batch analysis + visual contact-sheet inspection of 15 reference Shorts in Release `refs-v1` (`references/codebruh_style_dna.json`).

## 1. Exact Technical Spec (15 / 15 Videos Identical)
- **Resolution**: **`1080 × 1920`** (portrait `9:16`)
- **FPS**: **`60 fps`**
- **Duration**: median **`96.4s`** (range `66.1s` – `118.9s`)
- **Brightness / Saturation**: bright & natural (`avg_brightness: 0.598`, `avg_saturation: 0.389`) — **never dark cyber neon**
- **Two Editing Rhythms**:
  - **Fast Explainer**: ~`26.5 cuts/min` (~`2.2s` per shot) for step-by-step mechanisms, animals, & DIY props.
  - **Continuous Diorama Story**: ~`1–4 cuts/min` with smooth camera pans/dollies around one rich stage.

## 2. Signature Visual Look (`codebruh-toon`)
- **Shading**: Bright flat **3-band Cel-Shading (`MeshToonMaterial`)** with **crisp black ink outlines** (inverted-hull + crease `EdgesGeometry` lines).
- **Lighting**: Bright daylight sky + warm sun key light + flat soft ground shadows. **Disable `UnrealBloomPass` and dark fog.**
- **Color Palette**:
  - Grass / outdoor lawn: `#68a33e`
  - Warm wood fence / desk: `#c48a4f` / `#b68456`
  - Sky blue: `#7fc4f5`
  - Earth / soil cutaway: `#8c6239`
  - Pool water: `#4da6d6`
  - Accent highlights: `#f38112`, `#bd3b22`, `#0f569a`, `#f3af48`, `#d19349`, `#facc15`

## 3. Typography & Caption Rules (`captionStyle: "codebruh"`)
- **Subtitles**: **1–2 bold white words** at a time (`font-weight: 800`), **NO dark pill background box**, **thick black ink outline** (`-webkit-text-stroke` + crisp shadow).
- **Position**: **`~69%` from top** (cleanly above Shorts/TikTok bottom UI safe zone).
- **Comic Callouts (`shot.callout`)**: Punchy yellow/orange label (`#facc15` text, thick black ink outline & subtle tilt, e.g., `"Burrow"`, `"Next day"`, `"Blind?"`) placed upper-middle or near the subject.

## 4. World Stages (`threejs-kit/stages.js`)
Never leave a `.glb` asset floating in an empty void. Always anchor it in a built-in stage:
- **`backyard-day`**: Blue sky, green lawn, wooden fence, distant house silhouette (animals, pets, DIY outdoor hooks).
- **`workshop-desk`**: Warm wooden plank table + clean daylight wall (gadgets, drones, circuits, tools).
- **`cutaway-pool`**: Cross-section soil/pool tank (underwater/burrow/hidden-mechanism explainers).
- **`street-evening`**: Storefront tiles, warm teal wall, asphalt & string lights (ATMs, urban objects, night twists).

## 5. Storyboarding & Camera Rules (with `shot-director`)
- Keep camera crisp and readable: `dolly-in`, `orbit-right`, `orbit-left`, `push-low`, `crane-up`, `pull-back`.
- Show **cutaways / cross-sections**, **arrows**, and **inset details** whenever explaining *how* something works.
- Always fetch recognizable animals/props via `scripts/fetch_assets.py` (**Objaverse / Sketchfab**), then run `applyReferenceStyle(..., { styleMode: "codebruh-toon" })` so every external `.glb` looks hand-inked in the same world.
