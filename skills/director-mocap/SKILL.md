---
name: director-mocap
description: Direct smooth 3D videos using declarative director.json + rigged Mixamo/GLTF skeletal mocap clips instead of hand-coded Math.sin() arm loops, plus dense motion_strip.png QA.
---

# Director + Mocap Pipeline (`director-mocap`)

Use this skill whenever animating **human or character performances**. NEVER hand-code robotic `Math.sin()` arm/leg rotations across 800 lines of JS!

## Core Rule: Separate *Director* from *Animator*
1. **AI acts as Film Director** — writes a clean declarative **`director.json`** (schema: `threejs-kit/director/director-schema.json`) containing:
   - `actors[]`: rigged `.glb` model (`Soldier.glb`, `Xbot.glb`, or custom Mixamo `.glb` dropped in `threejs-kit/assets/characters/`).
   - `tracks[]`: `[t0, t1, clip, speed, from: [x, z], to: [x, z], yaw, ease]`. Match `speed` and travel distance so feet don't ice-skate!
   - `cameraKeyframes[]`: continuous **`in-out-quint`** pose-to-pose spline across beats (NO teleporting hard jumps unless `cut: true`!).
   - `callouts[]`: timed ALL-CAPS 2-line titles + optional HUD badges.
2. **Deterministic Animator (`director-player.js` + `mocap-character.js`)**:
   - Restyles every `SkinnedMesh` to crisp **2-band `codebruh` cel-shading** with **animated skeletal `SkinnedMesh` ink outlines** that bend smoothly with elbows/knees/fingers.
   - Runs **deterministic `THREE.AnimationMixer` scrubbing + smooth `crossfadeSec` blends** (`Idle → Walk → Run → Agree → HeadShake` or custom Mixamo clips: `Throw`, `Recoil`, `Carrying`, `Welding`, `Panic`, `Pushing`).
   - Safe for **20-worker parallel GitHub Actions rendering** (zero stale state across shard jumps!).

## Assets (Zero Git Bloat)
- Auto-fetched in CI by:
  ```bash
  python scripts/fetch_mocap.py --out-dir threejs-kit/assets/characters
  ```
- Optional custom Mixamo `.glb` clips: see `threejs-kit/assets/animations/README.md`.

## Mandatory Motion QA Check
Never approve a video using only 8 isolated static frames (`qa_grid.png`). Always inspect **`output/motion_strip.png`** (consecutive `0.25s`-interval frames) and **`motion_stats`** inside `qa_report.json` (`static_stretches`, `unexpected_teleports`, `avg_motion_energy`).

## Reference Blueprint
- `threejs-kit/examples/director-demo.html`
- `threejs-kit/examples/director-demo.json`
