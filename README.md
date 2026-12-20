# antygravity-worker

Cloud worker berbasis **GitHub Actions** sebagai pengganti eksekusi berat di HP (Termux).

## Fitur
- **`worker.yml`** — Runner serbaguna (`all`, `node`, `python`, `edge-tts`, `ffmpeg`, `yt-dlp`, `chrome`, atau `shell`) via `workflow_dispatch`.
- **Tools terpasang di mode `all`**: Node.js terbaru, `pnpm`, Python 3.12, `edge-tts`, `ffmpeg`, `yt-dlp`, dan Google Chrome (+ ChromeDriver).
- **`edge-tts.yml`** — Generator audio Text-to-Speech (`edge-tts`) langsung di cloud (menghasilkan `.mp3` + `.vtt` subtitle sebagai artifact).
- Folder `scripts/` untuk menaruh script Node.js / Python yang ingin dijalankan di cloud.

## Cara Pakai
1. Buka tab **Actions** di repositori ini.
2. Pilih workflow **Antygravity Cloud Worker** atau **Edge TTS Worker**.
3. Klik **Run workflow**, isi parameter yang diinginkan.
4. Setelah selesai, unduh hasilnya di bagian **Artifacts** (`worker-output` atau `edge-tts-output`).

## Keamanan
- Jangan pernah menaruh token/API key langsung di dalam file repo.
- Simpan rahasia di **Settings → Secrets and variables → Actions**.
