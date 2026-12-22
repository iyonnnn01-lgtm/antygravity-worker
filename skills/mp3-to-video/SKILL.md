---
name: mp3-to-video
description: Turn a user-supplied MP3 audio file (e.g., from ElevenLabs) into a synchronized, multi-shot cinematic Three.js MP4 video. Uses faster-whisper for word-level timestamps & SRT/VTT captions, extracts an RMS audio envelope for audio-reactive animation, guides the agent to direct a shot list (with shot-director) and build modern Three.js r188 scenes (with threejs-skills), renders deterministically via Playwright Chromium (supporting parallel sharding), and encodes the final MP4 with ffmpeg keeping the original MP3 intact.
license: MIT
---

# mp3-to-video

Use this skill whenever the user supplies an **`.mp3` (or `.wav`/`.m4a`) narration/audio file** — such as voiceover generated with **ElevenLabs** — and wants a complete, visually cohesive video built around it without replacing their voice.

## Pipeline Overview

1. **Transcribe & Extract Energy (`scripts/transcribe_whisper.py`)**
   - Uses `faster-whisper` (`word_timestamps=True`, CPU-friendly CTranslate2) by default — no API key required.
   - Optional cloud acceleration: `--engine groq` if `GROQ_API_KEY` is configured in the environment.
   - Outputs:
     - `output/transcript.json` (duration, language, segments, and exact per-word timestamps)
     - `output/subtitles.vtt` & `output/subtitles.srt`
     - `output/audio_envelope.json` (normalized 0.0–1.0 RMS energy per video frame for audio-reactive glow, scale, and camera breathing)

2. **Scaffold `spec.json` & `shots.json` (`scripts/mp3_to_shots.py`)**
   - Reads `output/transcript.json` and target dimensions/FPS (default **`1080×1920 @ 60fps`** matching `references/CODEBRUH_STYLE_GUIDE.md`, or copy a reference video's `spec.json`).
   - Splits the narration cleanly at sentence ends and breathing pauses into timed shots.
   - Writes `output/spec.json` and `output/shots.json`.

3. **Direct & Design (Claude's Creative Step)**
   - Read `references/CODEBRUH_STYLE_GUIDE.md` for the signature look (`styleMode: "codebruh-toon"`, grounded stages in `threejs-kit/stages.js`: `backyard-day` / `workshop-desk` / `cutaway-pool` / `street-evening`, 1–2 word outlined captions at ~69% height, no bloom/dark fog, yellow `shot.callout` labels, and `shot.showArrow: true` 3D curved arrows).
   - Read `skills/cinematic-skills/skills/shot-director/SKILL.md` for camera choreography rules:
     - One main sealed move per shot (`dolly-in`, `orbit-right`, `orbit-left`, `push-low`, `crane-up`, `pull-back`), with clear start → end and holds.
     - Frame for the delivery aspect ratio (vertical `9:16` favors depth, tilt, pedestal, and clear caption safe zones).
     - Frame 0 is the thumbnail: open on a strong composed frame, never black.
   - Enrich `output/shots.json` for every shot:
     - `headline`: concise 2–5 word hook matching what is being said
     - `subline`: supporting micro-label (optional)
     - `accentColor`: intentional mood color hex per narrative beat
     - `camera`: camera move matching the emotional beat
     - `subject`: built-in hero (`knot`, `icosahedron`, `rings`, `pillars`, `sphere-grid`) or custom scene/GLB model
     - `transition`: `cut`, `flash-soft`, `zoom-punch`, or `fade`
   - Read relevant modules in `skills/threejs-skills/skills/` (`threejs-fundamentals`, `threejs-lighting`, `threejs-materials`, `threejs-shaders`, `threejs-postprocessing`, `threejs-loaders`) when customizing `threejs-kit/scene.js` or adding `.glb` / `.hdr` assets in `threejs-kit/assets/`.

4. **Verify & Render Frames (`scripts/render_kit.py`)**
   - Always test keyframes or a short low-scale preview first (confirm zero console/WebGL errors, readable typography, clear caption safe zone).
   - Every visual update must be strictly a pure function of `window.__renderAt(timeSec)`.
   - For long or 2K/60fps videos, shard rendering across multiple parallel workers (`--shard-index`, `--shard-count`, `--format jpg`) or trigger `.github/workflows/mp3-to-video.yml` (up to 20 GitHub Actions workers).

5. **Finish & Mux Original Audio (`scripts/finish_grade.py`)**
   - Encodes frames at exact `spec.json` rational FPS and resolution (`libx264`, `yuv420p`, `+faststart`).
   - Preserves the user's **original MP3** (`--audio-mode ref-audio --ref-video input.mp3`), applies optional cinematic grade (`--grade`), subtle cut SFX (`--enable-sfx`), and normalizes loudness to `-14 LUFS`.

## Commands

```bash
# 1. Transcribe MP3 + compute word timestamps + audio energy envelope
python scripts/transcribe_whisper.py path/to/voice.mp3 \
  --out-dir output \
  --model small \
  --fps 30

# 2. Scaffold spec.json & shots.json (use reference spec dimensions/fps when matching a reference)
python scripts/mp3_to_shots.py output/transcript.json \
  --width 1080 --height 1920 --fps 30 \
  --out-dir output

# 3. Render frames (supports --shard-index / --shard-count for parallel GitHub Actions)
python scripts/render_kit.py \
  --spec output/spec.json \
  --shots output/shots.json \
  --vtt output/subtitles.vtt \
  --transcript output/transcript.json \
  --envelope output/audio_envelope.json \
  --kit-dir threejs-kit \
  --config output/kit.config.json \
  --frames-dir output/frames

# 4. Assemble final MP4 keeping original MP3 audio intact
python scripts/finish_grade.py \
  --spec output/spec.json \
  --shots output/shots.json \
  --frames-dir output/frames \
  --ref-video path/to/voice.mp3 \
  --audio-mode ref-audio \
  --grade --enable-sfx \
  -o output/video.mp4
```

## Rules
- Never overwrite or replace the user's provided ElevenLabs MP3 with synthetic TTS.
- Keep `width` and `height` even integers (H.264 `yuv420p` requirement).
- Prefer `word_timestamps` from `transcript.json` over naive VTT splitting for tight karaoke captions.
- Keep assets lightweight and never commit secrets (`GROQ_API_KEY`, `GEMINI_API_KEY`, PATs).
