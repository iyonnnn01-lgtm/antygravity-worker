# Examples

## `threejs-kit/examples/showcase.html` + `showcase.js`
**3-beat end-to-end showcase (`6.0s`, `1080×1920` previewed at `540×960 @ 60fps`)** demonstrating all modular `codebruh-toon` kit pieces working together:
1. **Beat 1 (`0.0–2.0s`)**: `backyard` stage + `human-rig` (`flannel`, `point`) + `animal-rig` (`tiger`) + `question` badge.
2. **Beat 2 (`2.0–4.0s`)**: `workbench_pegboard` stage + articulated Quadcopter Drone + dual 3D curved torque arrows (`CCW`/`CW`) + `counter` (`×4`) badge + `in-out-quint` high-to-low swoop.
3. **Beat 3 (`4.0–6.0s`)**: `urban_street` stage + `mechanical-cutaway` **X-Ray ATM** (revealing green cash stacks) + `alien-rig` + `createBeamCone()` + `createParticleEmitter('weld_sparks')` + `alert` (`!`) badge.

### Run via `render_kit.py`
```bash
python scripts/render_kit.py \
  --spec output/spec.json \
  --kit-dir threejs-kit \
  --entry examples/showcase.html \
  --frames-dir output/frames \
  --format jpg
```

Claude should copy `showcase.js` as the blueprint whenever turning a real **ElevenLabs MP3** into a custom multi-beat video.
