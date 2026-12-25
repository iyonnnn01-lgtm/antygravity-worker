# `why-it-works` 60fps Reference Example (`drumgrill` Pattern)

This directory documents the **canonical 60fps reference implementation** derived from `STYLE.md`, `MOTION.md`, `CRAFT.md`, and `skills/ai-director/SKILL.md` (authored & audited with `gemini-neon` high).

## Reference Files
- **Reusable 3D Props & 60fps Motion Helpers**: [`../drumgrill/parts.js`](../drumgrill/parts.js)
  - `burstOvershoot(localT, burstDur = 0.25, overshoot = 0.083)` — `0.25s` action burst + `8.3%` spring overshoot + smooth settle.
  - `createSardinesSign`, `createPicnicSet`, `createImpactStarBurst`, `createChunkySmokeEmitter`, `createXrayThermometerDial` — iconic cel-shaded ink props.
  - `createSparkShower`, `createPaintSprayMist` — visible physical trigger VFX.
  - `createHalfBarrelMesh`, `createHazardDrum`, `drawClampedLabel` — leak-proof geometry & `measureText`-clamped labels.
- **Full 11-Beat 60fps Scene**: [`../drumgrill/scene.js`](../drumgrill/scene.js)
  - High-3/4 camera pitch (`open top sky <= 1.2%`) + continuous handheld drift (`static <= 1.3%`).
  - Deterministic state reset at top of `pose(t, camera)` for 20-worker parallel rendering.
  - Word-synced `cue()` with `-100 ms` visual anticipation & `earshot` SFX.
