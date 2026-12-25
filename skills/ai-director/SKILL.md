---
name: ai-director
description: Universal, model-agnostic AI Film Director playbook for turning scripts + ElevenLabs audio into high-craft animated 3D explainer Shorts (works for Claude, Gemini, GPT, Qwen, or any coding/vision agent).
---

# Universal AI Director Skill (`ai-director`)

Use this skill whenever **any AI model** (Claude Code, Gemini Neon/Pro, GPT, Qwen, local coding agents) acts as the **Director, Cinematographer, and QA Lead** for `antygravity-worker`.

## 1. Mandatory Quantitative Design Contract (Read First!)
Before designing a single shot, load these repo-measured files — **never guess style or pacing**:
- **`STYLE.md`** & `references/style_numbers.json` — exact visual DNA from all 15 Shorts (`1080×1920 @ 60fps`, ink **`#191413`**, `2.0 px` / `0.84%` head width, `3`-band cel-shading, sat `0.406`, brightness `0.646`, key light **`98.3°`**, lit:shadow **`2.16×`**, shadow `#484d39`, highlight `#c9def1`).
- **`MOTION.md`** & `references/motion_numbers.json` — exact motion DNA across `43,110` native-60fps frames:
  - Camera static **`<= 1.3%`**, continuous move **`~5.27 s`** (`zoom-Z 53%`, `pan-X 35%`, `tilt-Y 13%`, `in-out-quint` bell curve).
  - Subject animation **`on 1s` (`99.6%` smooth native FPS)** with **`0.25 s` action bursts** + **`0.60 s` crisp holds**, `8.3%` subtle overshoot.
  - Captions **`3.22/s`** (`0.233 s` hold, hard **`1-frame` swap**).
  - Yellow comic callouts: **`2-frame` (`33–55 ms`) pop-in**, **`1.05×` overshoot**, **`1.52 s` hold**.
  - **Audio → Motion Sync**: **`-100 ms` visual lead** (start cuts, actions & captions `0.10 s` *before* voice onset).
- **`CRAFT.md`** & `references/craft_numbers.json` — exact pacing, audio, typography & framing DNA across all 15 Shorts (excluding #2 script/storytelling):
  - **Pattern interrupts**: **`19.3/min`** (fresh visual reset every **`2.38 s`**, IQR `1.5–4.0 s`).
  - **Audio & SFX**: `100%` steady music bed (`floor -42.3 dB` under `speech -18.3 dB`, `DR 25.1 dB`), **`77.1` SFX transients/min**, **`14.6` pauses/min** (`0.25 s`), **`178.6 WPM`** cadence.
  - **Typography**: white caption **`Y = 68.7%`** (`H = 4.46%`), yellow callout **`Y = 42.9%`** (`W = 33.9%`), accent share yellow `1.47%` / red `0.92%` / cyan `1.8%` / green `1.26%`.
  - **Composition**: open top sky only **`1.2%`** (high-3/4 angle pushes horizon above frame!).
  - **Facial micro-acting**: blink **`6.0 f`** (`100 ms`), head-turn **`8.0 f`** (`133.3 ms`) @ `60 fps`.
- **`threejs-kit/director/shot-library.json`** — 12 ready-to-use camera & blocking presets (`establishing_kneel_rear`, `mechanical_rear_3_4`, `worms_eye_under_prop`, `xray_cutaway_side`, `macro_45_topdown`, `side_crouch_action`, `tight_recoil_closeup`, `side_tracking_locomotion`, `front_shelf_reveal`, `reverse_climax_over_prop`, `warning_wide_pullback`, `vertical_gauge_insert`).

## 2. Five Mandatory Working Rules (Never Skip!)

### Rule 1 — Build & Verify 1 Beat at a Time (5–8 s), Never 100 s Blindly
- Never write an entire 100 s multi-beat scene and jump straight to a 20-worker 1080p render.
- After running `scripts/transcribe_whisper.py` (which outputs `transcript.json`, `audio_envelope.json`, and **`emphasis.json`**), write `shot_sheet.json` first, then build & visually verify **each beat (5–8 s)** one by one until its framing, prop motion, and trigger match the reference style.

### Rule 2 — Mandatory 3-Gate Verification Pipeline
1. **Gate 1 — `preview-stills.yml` (~1 min)**: Render 16 key beat frames (`preview_sheet.jpg`) + `selfcheck.txt` (`problems: [], still: [], cueMisses: []`). Fix any clipping, detached caps, or label edge issues first.
2. **Gate 2 — Fast Moving Draft (`render-bundle.yml` with `width=360`)**: Render a lightweight `360×640` moving draft + **`qa_audit.py` `motion_strip.png` (`0.25 s`)**. Inspect **motion, hooks, impact triggers, easing, and pacing** (stills alone hide dead timing!).
3. **Gate 3 — Final Master (`render-bundle.yml` with `width=1080`, 20 workers)**: Allowed ONLY after Gates 1 and 2 pass cleanly.

### Rule 3 — Frame-to-Frame `REF | REMAKE` Vision Critique
- Never judge 3D coordinates from code alone. Pull 1–2 reference frames matching the current beat (`refs-v1` / `compare_sheet.py`) and compare side-by-side (**`REF | REMAKE`**) using vision: check camera distance (close-up vs wide), horizon height, stroke weight, and hero blocking, then revise coordinates from what the image actually shows.

### Rule 4 — `.glb` CC0 + Code Mechanism Split
- **Use `.glb` CC0 assets** (`scripts/fetch_assets.py` or `why-it-works/shorts/<slug>/assets/*.glb` + `GLTFLoader`) for complex animals, vehicles, and organic props, then restyle them to cel-shaded ink.
- **Use procedural Three.js code** for moving mechanical joints (hinges, wheels, coils, X-ray cutaways, arrows, and `ExtrudeGeometry` half-shells).

### Rule 5 — Trigger & Timing Law (`MOTION.md` + `CRAFT.md`)
- **`0.0–1.5 s` Immediate Hook**: Something must drop, strike, or snap immediately in the first second — never a static idle opener.
- **Close-Up Priority**: ~`88%` of shots should frame the active mechanism/face tightly (avoid endless distant wide shots).
- **Burst + Hold Rhythm**: `0.25 s` snappy spring action burst → `0.60 s` readable pose hold, paired with `impactShake()`, `impactBurst` rays, `look: 'wide'` shock expressions, and **`-100 ms` visual lead** ahead of `emphasis.json` voice peaks.
- **Earshot SFX (`why-it-works/scripts/sound_earshot.py`)**: `render-bundle.yml` defaults to `sfx_engine=earshot` (`Leonxlnx/earshot`). You can pass either classic types (`'thud'`, `'buzz'`, `'whoosh'`) OR descriptive prompts directly in `sounds[]` (e.g. `[tBounce, "heavy hollow steel barrel clang", 0.32]`), with automatic fallback to `sound.mjs`. For OpenCode/Claude local audio authoring, `earshot` can also be added as an MCP server (`pip install "earshot[mcp] @ git+https://github.com/Leonxlnx/earshot"`).

### Rule 6 — Visible Cause & Action Trigger Law ("Every Change MUST Have a Physical Trigger!")
- **Never snap or teleport a transformation** (color change, split object, attached legs/hinges/grate, drilled hole) out of nowhere!
- Every change **MUST** be driven visibly on screen by an animated tool + physical action **before/during** the result:
  - **Painting**: show spray can / brush sweeping across the surface + paint mist droplets while color smoothly transitions (`lerp`).
  - **Cutting / Splitting**: keep the object closed while a saw/grinder + glowing cut line + flying spark shower (`createSparkShower`) travel along the seam, and open/split ONLY after the cut finishes.
  - **Welding / Drilling**: show torch/drill + multi-particle flying sparks radiating from the exact joint being attached (`createSparkShower`) as parts spring into place.

```json
{
  "title": "Example Explainer",
  "audio_lead_s": -0.1,
  "beats": [
    {
      "id": "beat_01",
      "t0": 0.0,
      "t1": 6.4,
      "goal": "Establish problem immediately with 0.0s kinetic hook + impact bounce",
      "preset": "establishing_kneel_rear",
      "human_visible": true,
      "action_burst": "0.0s drop -> windup -> throw -> impactShake + starburst",
      "callout": "THE LID",
      "sub": "CUT LENGTHWISE",
      "label_at": 2.4,
      "label_dur": 1.52,
      "emphasis_trigger_s": 2.3
    }
  ]
}
```

## 3. Strict 5-Aspect Critique Rubric (Use for ANY Vision AI)
When critiquing `storyboard_sheet.png`, `qa_grid.png`, or `motion_strip.png`, score each aspect **1–10** and give **AT MOST 3 concrete, actionable code fixes**:
1. **Framing & Occlusion** (subject faces clear? walls/ground clean? 9:16 safe-zone respected?)
2. **Acting & Choreography** (`0.25 s` bursts + `0.6 s` holds? character exits frame for pure mechanical beats? tools attached cleanly to hands?)
3. **Camera Flow & Variety** (`<= 1.3%` static? axis/elevation shifts every beat? smooth `in-out-quint` drift?)
4. **Look-Dev & Lighting** (ink `#191413`? `3`-band cel-shading? `~98.3°` key light & `2.16×` contrast? textured surfaces?)
5. **Typography & Timing** (hard 1f caption swaps? snappy `1.52 s / 1.05×` yellow callouts? `-100 ms` visual anticipation aligned to `emphasis.json`?)

## 4. Universal Directing Prompt (Copy-Paste to ANY AI)
> "You are the Film Director for this vertical explainer Short. Read `STYLE.md`, `MOTION.md`, `threejs-kit/director/shot-library.json`, `transcript.json`, and `emphasis.json`. First output ONLY a `shot_sheet.json` varying camera axis/elevation every beat (use `exit frame` on pure mechanical/X-ray beats, sync cuts/callouts to `emphasis_peaks` with `-100 ms` visual lead, hold yellow callouts `1.52 s` with `1.05×` pop-in). After I approve the shot sheet, implement using `threejs-kit/` modules, run `scripts/check_framing_occlusion.py`, and critique `storyboard_sheet.png` using the 5-aspect rubric in `skills/ai-director/SKILL.md`."

## 5. Anti-Regression Rules (Lessons Learned — Never Repeat!)
1. **Clamp `findIndex` at end-of-video**: When applying `tCue = t + 0.1` (`-100 ms` lead), `BEATS.findIndex(b => tCue >= b.t0 && tCue < b.t1)` returns `-1` at the final frame! **Never do `Math.max(0, idx)`** (it flashes Beat 0 at the end!). Always clamp to `BEATS.length - 1` when `tCue >= BEATS[BEATS.length - 1].t0`.
2. **Never park a mascot behind a lid/smoke/box**: Always offset the hero laterally at a clean 3/4 angle so face & hands stay unobstructed next to active props and rising smoke plumes.
3. **Never park the hero on one side across beats**: Vary camera axis & elevation every beat, and **exit frame (`0% human`)** on pure mechanical, under-prop, and X-ray cutaway beats.
4. **Reset ALL transient states at top of `window.__renderAt(t)`**: Explicitly reset `.visible`, `.scale`, `.rotation`, `.transparent`, `.opacity`, and `.depthWrite` every frame so 20-shard parallel rendering never leaks state between shards.
5. **World-space `handAnchor` for props/tools**: Sync held tools via `rightHand.getWorldPosition()`; keep carried trays/plates level (`rotation.set(0, 0, 0)`).
6. **Keep camera strictly inside stage bounds**: Verify rear-angle `z` stays inside fences/walls (e.g. fence at `z = -4.8` → camera `z >= -3.8`) and worm's-eye shots stay above `groundY + 0.40`.
7. **Always inspect `motion_strip.png` (`0.25 s`)**, not just `qa_grid.png` (8 static frames miss callout `scale=0` flicker, stuck poses, and teleport pops).
8. **Start callout pop-in scale above `0` (`>= 0.85`)** with `1.05×` overshoot and `1.52 s` median hold (`MOTION.md`) so transitions never blink invisible.
9. **MANDATORY Cloud Preview Gate (`preview-stills.yml`) before 1080p render**: On Termux/headless machines without local GPU, **never** dispatch a 20-worker 1080p render blindly. Run `.github/workflows/preview-stills.yml` first (~7s render, ~1 min total) to inspect `preview_sheet.jpg` + `selfcheck.txt` (`problems: [], still: [], cueMisses: []`).
10. **Exact `ExtrudeGeometry` half-shells & `measureText` label clamps**: Build split cylindrical barrels/lids from a single 2D arc (`createHalfBarrelMesh()` in `parts.js`) so end-caps/handles never detach or flip into V-fins; mount cylindrical warning signs as curved front plaques (never 360° wraps); clamp EVERY comic label using `c.measureText()` (`drawClampedLabel()`) so text never clips off the 1080px edges.

## 6. Optional Tool Exposure for Exact 3D Head-Occlusion Checking
To enable automatic `HEAD_OCCLUDED` / `SUBJECT_CLIPPED` detection inside `check_framing_occlusion.py`, expose a tiny helper in your scene JS:
```js
window.__getSubjectBounds = () => ({
  headOccluded: false, // true if prop screen rect overlaps head rect & prop closer to camera
  clippedEdge: false,  // true if hero NDC x/y leaves [-0.96, 0.96]
});
```
