# antygravity-worker

Cloud worker berbasis **GitHub Actions** sebagai pengganti eksekusi berat di HP (Termux).

## Fitur
- **`worker.yml`** — Runner serbaguna (`all`, `node`, `python`, `edge-tts`, `ffmpeg`, `yt-dlp`, `chrome`, atau `shell`) via `workflow_dispatch`.
- **`skills.yml`** — Verifikasi & runner untuk 5 paket AI Agent Skills di folder `skills/`.
- **`edge-tts.yml`** — Generator audio Text-to-Speech (`edge-tts`) langsung di cloud (menghasilkan `.mp3` + `.vtt` subtitle sebagai artifact).
- **Tools terpasang di mode `all`**: Node.js terbaru, `pnpm`, Python 3.12, `edge-tts`, `ffmpeg`, `yt-dlp`, dan Google Chrome (+ ChromeDriver).
- Folder `scripts/` untuk menaruh script Node.js / Python yang ingin dijalankan di cloud.

## Skills Terpasang (`skills/`)
1. **`rea-video`** — Reverse-engineering video shot-by-shot (dipasang sebagai paket Python editable di `skills.yml`; folder `docs/` demo 77 MB dikecualikan agar repo ringan).
2. **`claude-video`** — Pipeline `/watch` (`yt-dlp` + `ffmpeg` + transcript/Gemini opsional via GitHub Secret `GEMINI_API_KEY`).
3. **`threejs-skills`** — 18 modul `SKILL.md` untuk Three.js modern, WebGPU/TSL, dan React Three Fiber.
4. **`cinematic-skills`** — Skill `shot-director` dan `still-to-film` untuk perencanaan & pipeline sinematik.
5. **`webapp-testing`** — Skill + helper `scripts/with_server.py` untuk testing web menggunakan Python Playwright.

## Cara Pakai
1. Buka tab **Actions** di repositori ini.
2. Pilih workflow **Antygravity Cloud Worker** atau **Edge TTS Worker**.
3. Klik **Run workflow**, isi parameter yang diinginkan.
4. Setelah selesai, unduh hasilnya di bagian **Artifacts** (`worker-output` atau `edge-tts-output`).

## Keamanan
- Jangan pernah menaruh token/API key langsung di dalam file repo.
- Simpan rahasia di **Settings → Secrets and variables → Actions**.
