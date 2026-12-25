# CLAUDE.md — antygravity-worker Playbook

This repository is a **complete video-production kit and Agent Skills pack** built for **Claude (Claude Code / compatible AI coding agents)**. You (Claude) are the director, 3D developer, and editor: use these skills, scripts, and cloud workflows to turn user inputs (especially **ElevenLabs `.mp3` audio** or **reference videos**) into finished MP4 videos.

## Core Principles
1. **No built-in TTS needed by default**: Users typically provide pre-generated audio (e.g., **ElevenLabs `.mp3`**). Always preserve the original audio track when assembling the final video.
2. **Default reference style (`codebruh-toon`)**: Read **`STYLE.md`**, **`MOTION.md`**, **`CRAFT.md`**, **`references/style_numbers.json`**, **`references/motion_numbers.json`** & **`references/craft_numbers.json`** (exact quantitative measurements across all 15 reference Shorts: `1080×1920 @ 60fps`, ink `#191413` / `2.0 px`, `3`-band cel-shading, sat `0.406` / bri `0.646`, key `98.3°` / lit:shadow `2.16×`, static `1.1–1.3%`, smooth `on 1s` 60fps, burst `0.25 s` / hold `0.6 s`, pattern interrupt every **`2.38 s`**, captions **`Y=68.7%`** hard 1f swap, callouts **`Y=42.9%`** `2f` pop / `1.05×` / `1.52 s` hold, **`-100 ms`** visual lead, audio bed `DR 25.1 dB` / `77.1` SFX/min / `178.6 WPM`), plus `references/CODEBRUH_STYLE_GUIDE.md` & `references/codebruh_style_dna.json`.
3. **Match target resolution & FPS exactly**: When a reference video is given, run `scripts/probe_spec.py` and keep the final render 100% locked to its resolution (rounded to even integers for H.264 `yuv420p`) and rational FPS (`r_frame_rate` / `avg_frame_rate`).
3. **Deterministic frame rendering only**: Every Three.js animation must be driven purely by `window.__renderAt(timeSec)` — never `requestAnimationFrame`, `Date.now()`, `THREE.Clock`, or unseeded `Math.random()`.
4. **No abstract placeholders for real objects**: Never ship a `TorusKnotGeometry` or cube when the script names a concrete animal, person, or prop. Follow the **4-Tier Asset Fallback** in `skills/asset-restyle/SKILL.md`: (1) `fetch_assets.py --source all` (Objaverse → Poly Haven CC0 → Sketchfab / Poly Pizza / Quaternius), (2) build a recognizable stylized procedural model in `threejs-kit/procedural-models.js` with `alignToFloor()` (`Box3.min.y` flush on ground), (3) 2D cutout sprite in 3D stage, or (4) ask the user for a `.glb`/reference image.
5. **Enforce the 6 Working Rules (`skills/ai-director/SKILL.md`)**: (1) Build & verify **1 beat (5–8 s)** at a time; (2) Follow the **3-Gate Pipeline** (**Gate 1** `preview-stills.yml` → **Gate 2** `render-bundle.yml` `width=360` moving draft + `motion_strip.png` → **Gate 3** `width=1080` final); (3) Compare **`REF | REMAKE`** frames side-by-side; (4) Use **`.glb` CC0** for complex props/animals and Three.js code for moving mechanisms; (5) Apply **`0.0–1.5 s` kinetic hooks**, close-up priority, `0.25 s` bursts + `0.60 s` holds, and `-100 ms` visual lead; (6) **Every change MUST have a visible physical trigger** (spray can sweep for painting, grinder + cut-glow + sparks before splitting, welding torch + flying sparks on joints — never 1-frame magic snaps).
6. **Use modern Three.js r188 APIs**: Always check `skills/threejs-skills/skills/` before writing Three.js code. Use `HDRLoader` (not `RGBELoader`), `RoomEnvironment`, `GLTFLoader`, `EffectComposer` + `OutputPass`, and `preserveDrawingBuffer: true`.
7. **Security**: Never commit API keys, cookies, or GitHub tokens. Optional keys (`GEMINI_API_KEY`, `GROQ_API_KEY`) must come from environment variables / GitHub Secrets.

## Installed Skills (`skills/`)
Read the relevant `SKILL.md` before executing each phase:

| Skill | Path | When to Use |
| :--- | :--- | :--- |
| **`ai-director`** | `skills/ai-director/SKILL.md` | **Universal AI Director** (works for Claude, Gemini, GPT, Qwen, local agents): binds `STYLE.md` + `MOTION.md` + `shot-library.json` + 2-stage storyboard gate + 5-aspect QA rubric |
| **`mp3-to-video`** | `skills/mp3-to-video/SKILL.md` | **Primary workflow**: turn an ElevenLabs `.mp3` into a synced multi-shot Three.js video using Whisper word timestamps + audio envelope |
| **`rea-video`** | `skills/rea-video/skills/rea-video/SKILL.md` | Reverse-engineer a reference video shot-by-shot (`VIDEO.md`) |
| **`claude-video`** | `skills/claude-video/skills/watch/SKILL.md` | Extract frames + transcript from a reference video to understand pacing & visuals |
| **`shot-director`** | `skills/cinematic-skills/skills/shot-director/SKILL.md` | Design sealed 6-layer shot lists, camera moves, framing (9:16 vs 16:9), and rhythm |
| **`still-to-film`** | `skills/cinematic-skills/skills/still-to-film/SKILL.md` | 2.5D depth-parallax shots, film finishing, flash/loudness QA |
| **`threejs-skills`** | `skills/threejs-skills/skills/threejs-*/SKILL.md` | 18 verified modules for `three@0.188.0`, WebGPU/TSL, shaders, lighting, loaders, R3F |
| **`webapp-testing`** | `skills/webapp-testing/SKILL.md` | Playwright headless verification (`with_server.py`, screenshots, console error checks) |
| **`asset-restyle`** | `skills/asset-restyle/SKILL.md` | Fetch `.glb` props/animals from **Hugging Face Objaverse (`allenai/objaverse`)** or **Sketchfab**, then restyle them to match the reference video via `threejs-kit/style-adapter.js` |
| **`video-qa-reviewer`** | `skills/video-qa-reviewer/SKILL.md` (subagent: `.claude/agents/video-qa.md`) | **Independent 2nd AI Agent for QA**: audits technical parity + pixel/image/3D bugs (clipping, Z-fighting, empty frames, frozen animation, bloom blowout, text overlap, 9:16 safe-zone, Frame 0, audio sync) via `scripts/qa_audit.py` |

## Primary Pipeline Scripts (`scripts/`)
- `scripts/transcribe_whisper.py` — Runs `faster-whisper` (CPU-fast, `word_timestamps=True`, optional `--engine groq`) on an `.mp3`/audio file → outputs `transcript.json`, `subtitles.srt`, `subtitles.vtt`, `audio_envelope.json`, and **`emphasis.json`** (dramatic pauses + RMS emphasis peaks pre-shifted **`-100 ms`** per `MOTION.md`).
- `scripts/check_framing_occlusion.py` — Fast pre-render Playwright storyboard & auto-framing gate (`storyboard_sheet.png` + `framing_report.json`: console errors, dark/blown-out/empty frames, callout/caption overlap, 9:16 safe-zones, optional `window.__getSubjectBounds()` head-occlusion check).
- `threejs-kit/director/shot-library.json` — 12 curated camera & blocking presets calibrated to `STYLE.md` + `MOTION.md`.
- `scripts/mp3_to_shots.py` — Converts `transcript.json` + target `width`/`height`/`fps` into an editable `shots.json` scaffold and `spec.json`. **Claude should enrich `shots.json` and customize `threejs-kit/scene.js` to tell the actual story.**
- `scripts/probe_spec.py` — Reads exact resolution, rational FPS, duration, and audio info from a reference video via `ffprobe` → `spec.json`.
- `scripts/build_shots.py` — Extracts scene cuts & dominant accent colors from a reference video or `rea-video/breakdown.json` → `shots.json`.
- `scripts/render_kit.py` — Serves `threejs-kit/`, injects `spec.json`, `shots.json`, captions (`.vtt` or `transcript.json`), and `audio_envelope.json`, launches Playwright Chromium (SwiftShader WebGL), and captures frames (`--shard-index` / `--shard-count` supported, `--format png|jpg`).
- `scripts/finish_grade.py` — Encodes frame sequence + original MP3 (or mixed audio) with `ffmpeg` H.264 `yuv420p`, vignette, subtle grain, color eq, optional cut SFX, and `-14 LUFS` `loudnorm`.
- `scripts/compare_sheet.py` — Builds side-by-side `REF | REMAKE` QA contact sheet PNG.
- `threejs-kit/camera-rig.js` — Complete **22-move `shot-director` cinematic camera rig** + measured `codebruh` presets + continuous `keyframes[]` pose-to-pose engine + `livingDrift`. Default 9:16 framing: **`FOV 38°–42°`**, diagonal high-3/4 angle pushing horizon above frame edge!
- `threejs-kit/shaders/toon-outline.js` — Shared 2/3-band cel shading, `addInkOutline()`, `applyCodebruhStyle()`, and `xray: true` ghost shells.
- `threejs-kit/stages/stage-factory.js` & `palettes.json` — **8 stage archetypes** covering all 15 reference Shorts (`backyard`, `dollhouse`, `underground_cutaway`, `workbench_pegboard`, `interior_room`, `urban_street`, `rural_storm`, `park_yard`).
- `threejs-kit/rigs/` — `human-rig.js` (adult/baby + 7 outfits + poses), `alien-rig.js` (alien + disembodied giant hand), `animal-rig.js` (`platypus`, `tiger`, `cat`, `kitten`, `dog`), `mechanical-cutaway.js` (X-ray + exploded view).
- `threejs-kit/vfx/` — `arrows-and-cones.js` (curved/force 3D arrows + tractor/sensor beam cones) & `toon-particles.js` (9 deterministic particle presets: smoke, foam, bubbles, sparks, fire, rain, snow, pressure dots).
- `threejs-kit/overlays/explainer-hud.js` — Badges (`red_x`, `question`, `alert`, `ffwd`, `rewind_vhs`, `counter`, `pin_boxes`) & `drawAnalogGauge()`.
- `threejs-kit/director/scene-blueprint.schema.json` — Declarative blueprint schema; read `references/CODEBRUH_FULL_CATALOG.md` for all 15-video palettes & rules.
- `scripts/analyze_reference.py` & `scripts/aggregate_style_dna.py` — Batch Style DNA extraction across multiple reference videos.
- `scripts/fetch_assets.py` — Search/download `.glb` 3D assets from Hugging Face `allenai/objaverse`, Sketchfab API (`SKETCHFAB_TOKEN` optional), or direct URL into `threejs-kit/assets/` + license manifest.

## Standard `mp3-to-video` Workflow for Claude
1. Read `skills/mp3-to-video/SKILL.md` and `skills/cinematic-skills/skills/shot-director/SKILL.md`.
2. Transcribe & analyze the user's MP3:
   ```bash
   python scripts/transcribe_whisper.py input.mp3 --out-dir output --model small --fps 30
   ```
3. Generate the initial `spec.json` and `shots.json` draft:
   ```bash
   python scripts/mp3_to_shots.py output/transcript.json --width 1080 --height 1920 --fps 30 --out-dir output
   ```
4. **Direct the film**: edit `output/shots.json` (headlines, highlight keywords, camera moves, subjects, transitions, mood colors) and customize `threejs-kit/scene.js` (guided by `skills/threejs-skills/skills/`).
5. **Quick QA first**: render a small preview/keyframe check via `render_kit.py` or Playwright screenshots and verify zero console/WebGL errors.
6. **Render full video** (locally or via `.github/workflows/mp3-to-video.yml` with up to 20 parallel GitHub Actions shards).
7. **Encode & finish** with the user's original MP3 intact:
   ```bash
   python scripts/finish_grade.py --spec output/spec.json --shots output/shots.json --frames-dir output/frames --ref-video input.mp3 --audio-mode ref-audio --grade --enable-sfx -o output/final.mp4
   ```

## Reusable Kit Modules (`threejs-kit/`)
- `director/director-schema.json` & `director/director-player.js` — **OFFICIAL Director + Mocap Pipeline** (`skills/director-mocap/SKILL.md`): write clean declarative **`director.json`** (NEVER raw `Math.sin()` character loops!) driving real skeletal `.glb` mocap clips, smooth `crossfadeSec` blends, stride-matched walking, and `in-out-quint` camera splines.
- `rigs/mocap-character.js` & `scripts/fetch_mocap.py` — Loads MIT `Soldier.glb`/`Xbot.glb` or custom Mixamo `.glb` clips (`threejs-kit/assets/animations/README.md`), restyles `SkinnedMesh` to `codebruh` 2-band cel-shading **with animated skeletal ink outlines**, and discovers hand bones for attaching tool props.
- `examples/director-demo.html` & `director-demo.json` — Verified skeletal mocap director demo (`Idle → Walk → Run → Agree → HeadShake`).
- `examples/showcase.html` & `examples/showcase.js` — **3-beat reference blueprint** (`backyard` + human + tiger → `workbench_pegboard` + drone + torque arrows → `urban_street` + X-Ray ATM + alien + Fresnel beam). Pass `--entry examples/showcase.html` to `scripts/render_kit.py` or `kit_entry` in `remake.yml`.
- `shaders/procedural-textures.js` — Deterministic `CanvasTexture` generators (wood planks, stone pavers, dappled grass, pegboard, cutting-mat grid, brick, concrete slabs, plaid flannel, seamless tiger coat & ringed tail, prop blur disc, soft contact shadow decals).
- `shaders/toon-outline.js` — Warm umber ink outline & 2/3-band cel-shading (`createToonMaterial`, `addInkOutline`, `applyCodebruhStyle`).
- `rigs/human-rig.js` — Canon `5'9"` (`1:6.9`) stylized human (egg head, wedge nose, dot eyes without sclera/brows, side-part hair or cap, plaid flannel collar/cuffs, 5-finger hands, slim denim legs & sneakers).
- `rigs/alien-rig.js` — Inverted-pear lime-green Grey alien (glossy black almond eyes with specular catchlight, wasp waist, 4-digit spindly hands with olive fingernails, paddle feet).
- `rigs/animal-rig.js` — `tiger` (athletic lofted torso, texture-driven stripes & 8-ring curved tail, cream cheek ruffs, digitigrade hind legs), `cat`, `kitten`, `dog`, `platypus`.
- `rigs/mechanical-cutaway.js` — Cached X-Ray ghost shell & exploded-view controller.
- `stages/stage-factory.js` & `stages/palettes.json` — 8 textured sunlit `codebruh` stage archetypes.
- `vfx/arrows-and-cones.js` — Curved torque arrows, force arrows, and soft Fresnel scan beam cone (`createBeamCone`).
- `vfx/toon-particles.js` & `overlays/explainer-hud.js` — Deterministic particles, badges & analog gauges.

## GitHub Actions Cloud Workflows (`.github/workflows/`)
- **`preview-stills.yml`** — **Mandatory fast pre-render visual gate (~1 min)**: runs `selfcheck` + renders 16 key beat frames into labeled `preview_sheet.jpg` **before** any 20-worker 1080p render.
- **`render-bundle.yml`** — **Hybrid `render-release`-style 20-worker Render Server** (`plan → render (20) → stitch` with `node_modules` cache, lean `render-bundle` + `stitch-bundle`, **`qa_audit.py` + `motion_strip.png`**, supports **`mode=release-zip`** OR **`mode=repo-why`**).
- `render-why.yml` — Renders any `why-it-works/shorts/<slug>` short directly with `drum_pemanggang.wav` / Release audio.
- `mp3-to-video.yml` — End-to-end parallel MP3 → Whisper → Three.js render → MP4 using user's original MP3.
- `remake.yml` — Reference video → `probe_spec.py` → parallel Three.js render → `compare_sheet.png`.
- `measure-style.yml` / `measure-motion.yml` / `measure-craft.yml` — 15-worker parallel extractors generating `STYLE.md`, `MOTION.md`, and `CRAFT.md`.
- `analyze-batch.yml`, `skills.yml`, `worker.yml`, `edge-tts.yml` (optional).

## Combo Release Packaging (`scripts/`)
- `scripts/pack_project.py <slug> --out dist/<slug>.zip` — Packages a single `why-it-works` short into a clean `.zip` for GitHub Release rendering (`render-bundle.yml` with `mode=release-zip`).
- `scripts/build_skill_bundle.py --version v1.0.0` — Builds an installable `.skill` bundle in `skill-releases/`.
