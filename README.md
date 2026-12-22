# antygravity-worker

Template **cloud worker berbasis GitHub Actions** untuk menganalisis video referensi, membangun **kit Three.js r188 multi-shot**, dan merender video MP4 dengan **resolusi & FPS yang otomatis mengikuti video referensi** — tanpa membebani HP.

## Quickstart (Untuk Banyak Pengguna)
1. Jadikan repo ini **Public** dan aktifkan **Template repository** di *Settings* GitHub.
2. Pengguna lain klik **"Use this template"** → punya salinan cloud worker sendiri (kuota, secrets, dan artifact terpisah & aman).
3. *(Opsional)* Tambahkan **`GEMINI_API_KEY`** di **Settings → Secrets and variables → Actions** agar `rea-video` / `claude-video` dapat memakai mode VLM (melihat isi video referensi).
4. Buka tab **Actions** → pilih **Remake Video Pipeline** (`remake.yml`) → klik **Run workflow**.
5. Unduh hasil di **Artifacts → `remake-output`**: `remake.mp4`, `compare_sheet.png` (side-by-side `REF | REMAKE`), `spec.json`, `shots.json`, `output_spec.json`, serta optional `vo.mp3` / `vo.vtt` / `rea-video/`.

## Pipeline `remake.yml` (6 Upgrade Lengkap)
1. **Dynamic Spec (`scripts/probe_spec.py`)** — `ffprobe` membaca resolusi & FPS rasional asli referensi (mode `final` = `100%` persis; mode `preview` = `0.5×`).
2. **Multi-Shot Engine (`scripts/build_shots.py` → `output/shots.json`)** — Otomatis mengambil cut point dari `rea-video` (atau deteksi scene cut `ffmpeg`), mengekstrak warna aksen dominan tiap shot, lalu memasangkannya ke 5 subjek 3D + 6 gerakan kamera `shot-director` + transisi (`cut`, `flash-soft`, `zoom-punch`, `fade`). Mendukung `shots_override` manual!
3. **Aset Nyata & Font Offline (`threejs-kit/`)** — Three.js **`0.188.0`**, font **`@fontsource/inter`** lokal (tanpa CDN), `RoomEnvironment` prosedural, plus dukungan drop-in `.glb` (`GLTFLoader`) dan `.hdr` (`HDRLoader`) di `threejs-kit/assets/`.
4. **Post-Processing & Film Finishing** — `EffectComposer` + `UnrealBloomPass` + `OutputPass` di WebGL, dilanjutkan `scripts/finish_grade.py` di `ffmpeg` (color eq, vignette, film grain, fade in/out, dan `-14 LUFS` `loudnorm`).
5. **Audio Layer & Subtitle Animasi** — Opsi mixing (`vo-only`, `ref-audio`, `vo-plus-ref-ducked`, `none`), SFX sub-impact halus pada tiap cut (`enable_sfx`), serta parsing `.vtt` menjadi **animated karaoke captions** safe-zone 9:16 & 16:9.
6. **VLM & Side-by-Side QA (`scripts/compare_sheet.py`)** — Dukungan otomatis `GEMINI_API_KEY` secret untuk `rea-video --vlm`, plus gambar **`output/compare_sheet.png`** yang membandingkan frame referensi vs frame hasil render di setiap titik tengah shot.

## Catatan Paralelisme, GPU & Performa
- **`remake.yml` berjalan paralel (matrix strategy)**: job `prepare` + `voiceover` jalan bersamaan → lalu frame dibagi rata ke **`shards` worker paralel (`1`–`20`)** dengan cache `pnpm` & Playwright Chromium → lalu `assemble` menggabungkan semua shard menjadi `remake.mp4` + `compare_sheet.png`.
- Untuk video pendek (≤5 detik), gunakan `shards: 2`–`4`; untuk video 1080p/4K panjang, gunakan `shards: 8`–`20` dan `frame_format: jpg`.
- Runner gratis `ubuntu-latest` bekerja di CPU (Chromium SwiftShader). Untuk uji cepat gunakan `mode: preview` (atau matikan `enable_postprocessing`).
- Jika memiliki self-hosted GPU runner, cukup ganti `runs-on: ubuntu-latest` di workflow ke label runner GPU Anda.

## Workflow & Struktur Repo
- **`remake.yml`** — Pipeline utama referensi → `shots.json` → `threejs-kit` → `finish_grade.py` → `remake.mp4` + `compare_sheet.png`.
- **`worker.yml`** — Runner aman (`all`, `node`, `python`, `edge-tts`, `ffmpeg`, `yt-dlp`, `chrome`).
- **`skills.yml`** — Runner & verifikasi 5 paket skill di `skills/` (`rea-video`, `claude-video`, `threejs-skills`, `cinematic-skills`, `webapp-testing`).
- **`edge-tts.yml`** — Generator TTS khusus.

## Keamanan & Lisensi
- Jangan pernah menaruh token/API key langsung di dalam repo; gunakan **GitHub Secrets**.
- Kode template berlisensi **MIT** (lihat `LICENSE`); skill pihak ketiga di `skills/` tetap mengikuti lisensi aslinya.
