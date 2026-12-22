# references/videos

Untuk file video besar (hingga **2 GB per file**), disarankan upload langsung ke **GitHub Release `refs-v1`**:
1. Buka tab **Releases** → edit Release **`refs-v1`** → drag & drop / pilih file `.mp4`, `.mov`, `.mkv`, atau `.webm`.
2. Jalankan **Actions → Batch Reference DNA Analyzer** (`source: release-tag`, `release_tag: refs-v1`).
3. Untuk render ulang satu video dari Release, jalankan **Actions → Remake Video Pipeline** dengan mengisi `release_asset` (nama file video, mis. `video1.mp4`).

Untuk file kecil (≤25 MB via browser HP), bisa juga langsung upload ke folder `references/videos/` dan pilih `source: local-folder`.
