# Notices

Everything in this package is original work made for it, except the parts below, which keep their own licences.

## Software and fonts installed from npm

- **three.js** (MIT licence) draws the 3D world.
- **playwright-core** (Apache License 2.0) drives the browser that draws the frames.
- **Poppins** (captions) and **Montserrat** (labels) come from the Fontsource packages `@fontsource/poppins` and
  `@fontsource/montserrat`, licensed under the SIL Open Font License, Version 1.1. The licence text is in each
  package's folder after `node run.mjs setup`.

## Voice and speech tools

- The stand-in voice is **Kokoro-82M v1.0** (Apache License 2.0), downloaded once on first use and run on this
  computer with onnxruntime. The way the model is called follows the kokoro-onnx project (MIT licence).
- Recordings are timed with **faster-whisper** (MIT licence) and the Whisper small.en model (English) or the multilingual Whisper small model (other languages, such as Indonesian), both MIT licence.
- FFmpeg comes with the Python package imageio-ffmpeg (FFmpeg is LGPL/GPL; see https://ffmpeg.org/legal.html).

## Sound

Every sound effect and the music bed are made by `scripts/sound.mjs` when a short is made: they are part of this
package's own code.
