# Complete 15-Video `codebruh` Reference Catalog (Gemini-Neon High Analysis)

Distilled from inspecting all 15 contact sheets (90 frames total, all `1080×1920 @ 60fps`) in Release `refs-v1`.

## 8 Stage Archetypes (`threejs-kit/stages/stage-factory.js` + `palettes.json`)
1. **`backyard`** — Grass `#5E9E3C`, wooden fence `#B58454`, day sky `#7EC4F2` / night `#1F2D4A`, house roof `#9A5A46`, patio stones, cattails, water bowl.
2. **`dollhouse`** — Multi-floor open-front cutaway, bokeh backdrop `#9C8CB9`, teal base `#267B7E`, orange `#EB9C67` / blue `#6AA8D8` walls.
3. **`underground_cutaway`** — Sliced topsoil `#7A5332` / subsoil `#593A21`, translucent water `#4C8EB5`, green pond filter `#4F8A5B`.
4. **`workbench_pegboard`** — Pegboard `#CBBBA0`, plank desk `#B68B60`, green PCB `#2F7D4E`, copper `#E0A643`.
5. **`interior_room`** — Blue wall `#5CA0D3`, teal cabinet `#2E6A6E`, pink sofa `#D95F76`, wood floor `#9B6B43`.
6. **`urban_street`** — Teal storefront `#2D8582`, brick `#B96B4B`, sidewalk `#C2B9A8`, asphalt `#5A6068`, ATM blue `#246BCE` / yellow `#F2C94C`.
7. **`rural_storm`** — Storm sky `#8D9996`, field `#869E4E`, asphalt `#4E5258`, red barn `#9E443B`.
8. **`park_yard`** — Bushes (`#5E9E3C`, `#D97834`, `#E2B33C`), iron `#52647A`, concrete `#D6C9A8`, sky `#91C9ED`.

## Explainer Overlay & VFX Modules
- **`shaders/toon-outline.js`** — `createToonMaterial({ color, bands, opacity, xray })`, `addInkOutline()`, `applyCodebruhStyle()`.
- **`overlays/explainer-hud.js`** — `red_x`, `question`, `alert`, `ffwd`, `rewind_vhs`, `counter` (`×1`), `pin_boxes`, and `drawAnalogGauge()`.
- **`vfx/arrows-and-cones.js`** — `createCurvedArrow3D()`, `createForceArrow3D()`, `createBeamCone()` (UFO tractor beam / optical sensor cone).
- **`vfx/toon-particles.js`** — Deterministic emitters: `smoke_puff`, `dark_smoke`, `spray_foam`, `water_bubbles`, `weld_sparks`, `fire_coals`, `rain_streaks`, `snowflakes`, `pressure_dots`.

## Modular Rigs (`threejs-kit/rigs/`)
- **`human-rig.js`** — `createHumanRig({ variant: 'adult'|'baby', outfit: 'tee'|'flannel'|'hoodie'|'prisoner'|'vet'|'guard'|'robber' })` + `setHumanPose()`.
- **`alien-rig.js`** — `createAlienRig()` + `createGiantHandRig()`.
- **`animal-rig.js`** — `createAnimalRig('platypus'|'tiger'|'cat'|'kitten'|'dog')`.
- **`mechanical-cutaway.js`** — `createCutawayController(root, { xrayParts, explodedOffsets })`.

## Director Blueprint Schema
- **`director/scene-blueprint.schema.json`** — Declarative schema mapping ElevenLabs MP3 word timestamps → `stage` + `actors` + `camera` (`FOV 38°–42°` high-3/4 diagonal!) + `overlays` + `vfx`.
