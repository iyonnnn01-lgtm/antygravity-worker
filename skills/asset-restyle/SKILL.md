---
name: asset-restyle
description: 4-tier asset sourcing & restyling skill. Searches Hugging Face Objaverse (allenai/objaverse), Poly Haven CC0, and downloadable Sketchfab models for real 3D .glb/.gltf objects, props, or animals — with strict fallback to building recognizable stylized procedural Three.js models (never abstract torus-knot placeholders!) or searching external CC0 libraries / 2D cutouts — and restyles every asset to match the reference video theme via style-adapter.js.
license: MIT
---

# asset-restyle (4-Tier Sourcing & Restyling)

**Hard Rule:** **NEVER** render an abstract primitive (`TorusKnotGeometry`, `IcosahedronGeometry`, cubes) as a stand-in when the script/narration mentions a concrete **animal, person, vehicle, or everyday prop** (e.g., platypus, tiger, drone, ATM, grill).

## 4-Tier Asset Fallback Hierarchy

### Tier 1 — Auto-Fetch Real `.glb` / `.gltf` From Multiple Sources
Run `--source all` to cascade automatically across **Objaverse (HF) → Poly Haven (CC0, no key) → Sketchfab**:
```bash
python scripts/fetch_assets.py --source all --query "duck" --limit 1
# Or search specific sources:
python scripts/fetch_assets.py --source objaverse --list-categories --query "duck"
python scripts/fetch_assets.py --source polyhaven --query "barrel" --limit 1
python scripts/fetch_assets.py --source sketchfab --query "platypus" --limit 2
python scripts/fetch_assets.py --source url --url "https://example.com/model.glb" --name prop_name
```
Check other free CC0 sources if needed (verify license & credit authors in `manifest.json`):
- **Poly Pizza** (`https://poly.pizza`) — low-poly stylized animals/props (great fit for `codebruh-toon`!)
- **Quaternius / Kenney** — CC0 low-poly animal, character, & town packs
- **Smithsonian 3D** — real scientific/museum objects

### Tier 2 — Build a Recognizable Stylized Procedural Three.js Model (Fallback When No GLB Exists)
If Tier 1 returns `FALLBACK_REQUIRED`, **build the actual silhouette and anatomical parts yourself** in `threejs-kit/procedural-models.js` (just like `codebruh` uses rounded, charming, articulated low-poly characters!):
- Combine clear recognizable parts: **torso, belly, head, snout/beak/ears, eyes + blinking eyelids, limbs/feet, tail** (see `buildProceduralPlatypus()` in `threejs-kit/procedural-models.js`).
- Apply `codebruh-toon` cel-shading + crisp black ink hulls so it blends seamlessly with the stage.
- **Auto-grounding**: compute `new THREE.Box3().setFromObject(model)` and lift `model.position.y` so `min.y` sits flush on `groundY + 0.08` (never floating or sinking!).

### Tier 3 — 2D Transparent Cutout / SVG Sprite Inside the 3D Stage
When a subject is too intricate to model procedurally quickly, use a clean transparent PNG/SVG cutout placed on an upright billboard plane inside the 3D cel-shaded stage with a soft flat contact shadow and subtle bobbing.

### Tier 4 — Ask the User
If the subject is a specific branded product, person, or unique character, ask the user for a reference image or `.glb` file to place in `threejs-kit/assets/` or GitHub Release `refs-v1`.

## Restyling Rules (`threejs-kit/style-adapter.js`)
Always run `applyReferenceStyle()` on every external `.glb`/`.gltf` so mixed-source assets share ONE cohesive visual identity matching the reference video:
- **`codebruh-toon`** *(default)* — bright 3-band cel-shading + dual black ink outlines (no bloom, no dark fog).
- **`toon-outline`** — cel-shaded + dark edge outlines.
- **`clay-matte`** — soft matte diorama/pastel clay.
- **`pbr-studio`** — glossy studio PBR + `RoomEnvironment` / HDR.
- **`neon-cyber`** — dark metallic hull + glowing emissive rim & edges + Bloom.
- **`silhouette-glow`** — backlit silhouette with luminous contour.
