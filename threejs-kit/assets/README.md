# threejs-kit/assets

Taruh aset kustom di folder ini agar dipakai oleh `threejs-kit/scene.js`:
- **Model 3D (`.glb` / `.gltf`)**: mis. `assets/model.glb`, lalu isi `"modelPath": "./assets/model.glb"` di `kit.config.json`.
- **HDRI Environment (`.hdr`)**: mis. `assets/studio.hdr`, lalu isi `"hdrPath": "./assets/studio.hdr"` di `kit.config.json` (dimuat lewat `HDRLoader`).
- Jika kosong, `scene.js` otomatis memakai `RoomEnvironment` prosedural dan 5 subjek 3D bawaan (`knot`, `icosahedron`, `rings`, `pillars`, `sphere-grid`).
