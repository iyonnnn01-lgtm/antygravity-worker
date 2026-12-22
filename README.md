# antygravity-worker

Template **cloud worker berbasis GitHub Actions** untuk menganalisis video referensi, membangun **kit Three.js r188**, dan merender video MP4 dengan **resolusi & FPS yang otomatis mengikuti video referensi** — tanpa membebani HP.

## Quickstart (Untuk Banyak Pengguna)
1. Jadikan repo ini **Public** dan aktifkan **Template repository** di *Settings* GitHub.
2. Pengguna lain cukup klik **"Use this template"** → salinan worker pribadi otomatis dibuat di akun masing-masing (kuota, secrets, dan artifact terpisah & aman).
3. Buka tab **Actions** → pilih **Remake Video Pipeline** (`remake.yml`) → klik **Run workflow**.
4. Unduh hasil render (`remake.mp4`, `spec.json`, `output_spec.json`, dan optional `vo.mp3` / `vo.vtt` / laporan `rea-video`) di bagian **Artifacts**.

## Alur Otomatis `remake.yml`
1. **Fetch referensi** (`yt-dlp` dari `reference_url`, atau video demo `1280×720 @ 30 fps` jika kosong).
2. **Baca spesifikasi asli** (`scripts/probe_spec.py` via `ffprobe`) → menulis `output/spec.json` berisi resolusi genap kompatibel H.264, FPS rasional eksak (mis. `30000/1001` = `29.97`), durasi, dan info audio.
   - Mode `preview`: `scale=0.5` untuk uji cepat.
   - Mode `final`: `scale=1.0` — **100% mengikuti resolusi & FPS asli video referensi**.
3. **Opsional**: jalankan analisis `rea-video` (`run_rea_video: true`) dan buat voiceover `edge-tts` (`voice_text`).
4. **Render Three.js r188** (`threejs-kit/` + `scripts/render_kit.py` via Playwright Chromium/SwiftShader) secara deterministik frame-by-frame (`window.__renderAt(t)`).
5. **Encode & verifikasi** (`ffmpeg` H.264 `yuv420p` pada FPS eksak referensi + cek ulang dengan `ffprobe` → `output/output_spec.json`).

## Workflow yang Tersedia
- **`remake.yml`** — Pipeline utama: video referensi → `spec.json` → `threejs-kit` → `remake.mp4`.
- **`worker.yml`** — Runner serbaguna aman (`all`, `node`, `python`, `edge-tts`, `ffmpeg`, `yt-dlp`, `chrome`). Input shell bebas telah dihapus agar aman untuk repo publik.
- **`skills.yml`** — Verifikasi & runner untuk 5 paket AI Agent Skills di folder `skills/`.
- **`edge-tts.yml`** — Generator audio Text-to-Speech (`edge-tts`) + subtitle `.vtt`.

## Struktur Repo
- `threejs-kit/` — Starter kit **Three.js `0.188.0`** (`index.html`, `scene.js`, `kit.config.json`, `package.json`). Edit `scene.js` atau `kit.config.json` untuk mengganti gaya visual, kamera, atau teks.
- `scripts/probe_spec.py` — Ekstraktor resolusi & FPS asli via `ffprobe`.
- `scripts/render_kit.py` — Renderer headless Playwright + WebGL SwiftShader.
- `scripts/hello.mjs` & `scripts/hello.py` — Contoh script dasar Node.js & Python.
- `skills/` — 5 paket AI Agent Skills:
  1. **`rea-video`** — Reverse-engineering video shot-by-shot (`VIDEO.md`).
  2. **`claude-video`** — Pipeline `/watch` (`yt-dlp` + `ffmpeg` + opsional `GEMINI_API_KEY` via Secrets).
  3. **`threejs-skills`** — 18 modul `SKILL.md` Three.js r188 / WebGPU / R3F.
  4. **`cinematic-skills`** — `shot-director` & `still-to-film`.
  5. **`webapp-testing`** — Skill + `scripts/with_server.py` (Playwright).

## Keamanan & Lisensi
- Jangan pernah menaruh token/API key langsung di dalam file repo; gunakan **Settings → Secrets and variables → Actions** (mis. `GEMINI_API_KEY`).
- Kode template ini berlisensi **MIT** (lihat `LICENSE`). Masing-masing skill di `skills/` tetap mengikuti lisensi aslinya.
