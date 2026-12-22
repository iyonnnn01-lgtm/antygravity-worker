# antygravity-worker — Claude Video Kit & Skills Pack

Template **Public** lengkap berisi **Agent Skills, Three.js r188 kit, dan script/cloud worker paralel** untuk **Claude (Claude Code / AI coding agent)**.  
Tugas repo ini adalah menyediakan **peralatan & skill menyeluruh** — lalu **Claude** yang membaca audio/referensi, menyusun shot list, menulis scene 3D, dan menghasilkan video MP4 finalnya.

> Mulai di [CLAUDE.md](CLAUDE.md) untuk playbook lengkap bagi Claude.

## Quickstart (Untuk Pengguna & Claude)
1. Klik **"Use this template"** untuk membuat salinan repo pribadi (atau gunakan langsung sebagai repo referensi untuk Claude Code).
2. Kirim file **`.mp3`** buatan **ElevenLabs** (atau sumber audio lain) ke Claude — **tidak perlu TTS bawaan**.
3. Claude otomatis membaca **[skills/mp3-to-video/SKILL.md](skills/mp3-to-video/SKILL.md)**, **[shot-director](skills/cinematic-skills/skills/shot-director/SKILL.md)**, dan **[threejs-skills](skills/threejs-skills/README.md)**, lalu:
   - Mentranskrip MP3 dengan **`faster-whisper`** (`word_timestamps=True`) + mengekstrak **`audio_envelope.json`** (`scripts/transcribe_whisper.py`).
   - Menyusun `shots.json` & mengkustomisasi `threejs-kit/scene.js` agar visual nyambung dengan cerita.
   - Merender paralel (hingga **20 worker GitHub Actions**) melalui Playwright Chromium + SwiftShader (`scripts/render_kit.py`).
   - Menggabungkan **MP3 asli**, grading sinematik, SFX cut, dan `-14 LUFS` `loudnorm` (`scripts/finish_grade.py`).

## Skills Terpasang (`skills/`, 26 `SKILL.md`)
1. **`mp3-to-video`** — Skill utama: ElevenLabs MP3 → Whisper word timestamps + audio envelope → Three.js r188 video.
2. **`asset-restyle`** — Ambil `.glb` prop/hewan dari **Hugging Face Objaverse (`allenai/objaverse`)** & **Sketchfab**, lalu otomatis re-style ke tema visual video referensi (`style-adapter.js`).
3. **`video-qa-reviewer`** *(+ native subagent `.claude/agents/video-qa.md`)* — **Agent AI Kedua khusus QA**: cek bug teknis & bug gambar/3D (clipping, Z-fighting, teks bertumpuk, model hilang/terpotong, animasi macet, bloom blowout, safe-zone 9:16, Frame 0, loudness, & optional VLM `GEMINI_API_KEY`) lewat `scripts/qa_audit.py`.
4. **`rea-video`** — Reverse-engineering video referensi shot-by-shot (`VIDEO.md`).
5. **`claude-video`** — Pipeline `/watch` untuk membaca frame & transkrip video referensi.
6. **`cinematic-skills`** — `shot-director` (shot list & kamera) dan `still-to-film` (2.5D depth parallax & QA).
7. **`threejs-skills`** — 18 modul `SKILL.md` terverifikasi untuk **`three@0.188.0`**, WebGPU/TSL, lighting, shaders, loaders, & R3F.
8. **`webapp-testing`** — Verifikasi web & Playwright (`scripts/with_server.py`).

## Script Utama (`scripts/`)
- `transcribe_whisper.py` — `faster-whisper` (default lokal CPU, opsional `--engine groq`) + SRT/VTT + `audio_envelope.json`.
- `mp3_to_shots.py` — Ubah `transcript.json` → scaffold `spec.json` & `shots.json`.
- `probe_spec.py` — Baca resolusi & FPS rasional eksak dari video referensi (`ffprobe`).
- `build_shots.py` — Deteksi cut & warna aksen dominan dari video referensi.
- `render_kit.py` — Render frame deterministik Playwright (support `--shard-index`, `--shard-count`, `--format png|jpg`, Whisper word-level karaoke captions, dan `audio_envelope.json`).
- `finish_grade.py` — Encode H.264 `yuv420p`, vignette, grain, audio mixing, cut SFX, `-14 LUFS`.
- `compare_sheet.py` — Contact sheet perbandingan `REF | REMAKE`.
- `analyze_reference.py` & `aggregate_style_dna.py` — Analisis batch Style DNA lintas banyak video.

## GitHub Actions Cloud Workflows
- **`mp3-to-video.yml`** — Pipeline paralel MP3 (dari Release `refs-v1` atau folder repo) → Whisper → Three.js r188 → MP4 dengan MP3 asli.
- **`remake.yml`** — Pipeline paralel video referensi (`release_asset`, `reference_file`, atau `reference_url`) → `remake.mp4` + `compare_sheet.png`.
- **`analyze-batch.yml`** — Analisis paralel hingga 20 video dari Release `refs-v1` (upload hingga 2 GB/file), `references/videos/`, atau `urls-file`.
- **`skills.yml`** — Runner & verifikasi seluruh skill.
- **`worker.yml`** — Runner tools aman (Node.js terbaru, `pnpm`, Python 3.12, `ffmpeg`, `yt-dlp`, Chrome).
- **`edge-tts.yml`** — Opsional jika tidak membawa MP3 sendiri.

## Keamanan & Lisensi
- Jangan pernah menaruh token/API key di repo; gunakan GitHub Secrets (`GEMINI_API_KEY`, `GROQ_API_KEY`).
- Kode template ini berlisensi **MIT** (lihat `LICENSE`). Skill pihak ketiga di `skills/` tetap mengikuti lisensi aslinya.
