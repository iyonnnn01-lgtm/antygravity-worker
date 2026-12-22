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

## 5. Measured Camera Grammar (Optical-Flow Analysis of 5 Reference Videos)
Real dense optical-flow measurements across *Platypus, Drone, ATM PIN, Tiger,* and *Alien Cat*:
- **9:16 Portrait Framing Rule (Diorama High-3/4, Gemini-Neon Reviewed)**:
  - Use vertical **FOV `38°–42°`** (NEVER wide `60°` which creates funnel distortion!).
  - Use a **diagonal high-3/4 angle** (pitch down **`25°–38°`**, yaw **`25°–45°`** against the fence/wall) so the **horizon stays near/above the top edge** and the ground/props fill **90–100%** of the frame (sky ≤ 15%!).
  - Never freeze at the end of a shot — keep continuous subtle push/pull/pan glide!
- **Almost ZERO static frames (`0.0%` – `1.0%`)** — the camera **always breathes/glides** (`livingDrift: true` by default in `threejs-kit/camera-rig.js`).
- **Move distribution**:
  - **`push-in` / `pull-out` depth breathing: ~48%–62%** (4 of 5 videos open right at `t=0.25s` with a `push-in`!)
  - **`pan` / `truck` lateral tracking: ~20%–35%**
  - **`tilt` / `pedestal` / vertical swoops: ~11%–21%**
  - **Orbit / roll: only ~1%–3.6%** (avoid dizzy 360° orbits or random barrel rolls!)
- **Signature one-shot pose-to-pose transitions**: Hold/drift ~1.5s, then swoop smoothly in **`0.4s–0.75s` (`ease: "in-out-quint"`)** between camera angles (e.g., high top-down → low eye-level on *Drone* `40.37s→41.07s`) instead of hard cutting!
- **Built-in presets in `threejs-kit/camera-rig.js`**:
  - `codebruh-opener-push` — brisk opening push-in
  - `codebruh-reveal-pull` — `ease-out-quart` pull-out revealing callouts/props
  - `codebruh-high-to-low` — top-down → table/ground eye-level crane swoop
  - `codebruh-track-follow` — living gentle side-track
  - `codebruh-macro-inspect` — tight cutaway push into a mechanism
  - `keyframes: [{t, pos, lookAt, fov, ease}, ...]` — continuous multi-beat one-shot camera flight!

## 6. Storyboarding & Assets (with `shot-director` + `asset-restyle`)
- Show **cutaways / cross-sections**, **arrows**, and **inset details** whenever explaining *how* something works.
- Always follow the **4-Tier Asset Fallback** in `skills/asset-restyle/SKILL.md` (Objaverse → Poly Haven CC0 → Sketchfab → recognizable procedural models in `procedural-models.js` / 2D cutout), then restyle with `applyReferenceStyle(..., { styleMode: "codebruh-toon" })`.
