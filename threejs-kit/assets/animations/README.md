# Mocap Characters & Mixamo Drop-In Animations

This repo separates the **AI Director** (`director.json` — story beats, blocking, camera splines, clip triggers) from the **Deterministic Animator** (`threejs-kit/director/director-player.js` — real skeletal mocap, smooth crossfades, bone-attached props, Bezier cameras).

## Built-In Auto-Fetched Characters (MIT, `mrdoob/three.js`)
Run:
```bash
python scripts/fetch_mocap.py --out-dir threejs-kit/assets/characters
```
Automatically downloads (gitignored, cached in GitHub Actions):
- **`Soldier.glb`** — Rigged humanoid with **`Idle`**, **`Walk`**, **`Run`**, **`TPose`** mocap clips (stride-matched!).
- **`Xbot.glb`** — Clean stylized humanoid mannequin with **`idle`**, **`walk`**, **`run`**, **`agree`**, **`headShake`**, **`sad_pose`**, **`sneak_pose`**.
- **`Michelle.glb`** *(optional)* — Stylized animated character (`SambaDance`).

## Adding Custom Mixamo Clips (Optional, Huge Quality Upgrade!)
1. Sign in to [Mixamo](https://www.mixamo.com) (free Adobe account) and download any character/clips as **`.glb`** (or convert `.fbx → .glb` via Blender) — check **"Without Skin"** for extra clips if sharing a Mixamo skeleton, and **"In Place"** for locomotion clips (`Walk`, `Run`, `Push`).
2. Recommended clip library (upload to GitHub Release `refs-v1` or drop locally in `threejs-kit/assets/animations/`):
   - `Idle.glb` (Breathing Idle)
   - `Walk.glb` (Walking — In Place)
   - `Pointing.glb`
   - `Throw.glb`
   - `Recoil.glb` (Standing React / Burn Pullback)
   - `Carrying.glb` (Carrying — In Place)
   - `Welding.glb` (Kneeling / Hammering / Working)
   - `Panic.glb` (Waving / Terrified)
   - `Pushing.glb` (Pushing Heavy Object — In Place)
3. `mocap-character.js` automatically restyles every `SkinnedMesh` into **`codebruh` 2-band cel-shading + animated skeletal ink outlines** and auto-detects Mixamo hand bones (`mixamorigRightHand`, `mixamorigLeftHand`) for attaching tools (`sprayCan`, `torch`, `drill`, `plate`).
