// Every sound except the voice, made in code: the effects the scene lists and a quiet music bed.
//   node scripts/sound.mjs <name>      reads out/<name>/info.json, writes out/<name>/fx.wav (48 kHz, mono)
// Effect types (scene.js: sounds: [[seconds, 'type', gain], ...], gain 0..1, default 0.2):
//   tick click pop thud whoosh sweep ding chime zip splash crack rumble boing buzz rise
// Music (scene.js: music: 'pad' | 'pulse' | 'none'): a soft synthesised bed far under the voice.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2]
const info = JSON.parse(fs.readFileSync(path.join(root, 'out', slug, 'info.json'), 'utf8'))
export const TYPES = ['tick', 'click', 'pop', 'thud', 'whoosh', 'sweep', 'ding', 'chime', 'zip', 'splash', 'crack', 'rumble', 'boing', 'buzz', 'rise']
const HZ = 48000
const n = Math.round((info.frames / 60) * HZ)
const out = new Float32Array(n)
let seed = 903
const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1
const sin = (f, t) => Math.sin(2 * Math.PI * f * t)
const LEN = {tick: 0.13, click: 0.06, pop: 0.16, thud: 0.4, whoosh: 0.5, sweep: 0.38, ding: 0.7, chime: 1.1, zip: 0.38, splash: 0.6, crack: 0.25, rumble: 1.2, boing: 0.5, buzz: 0.32, rise: 0.55}
const unknown = new Set()
for (const [sec, type, gain = 0.2] of info.sounds) {
  if (!LEN[type]) {
    unknown.add(type)
    continue
  }
  const dur = LEN[type], at = Math.round(sec * HZ)
  let low = 0, band = 0, hp = 0, last = 0, phase = 0
  for (let i = 0; i < dur * HZ && at + i < n; i++) {
    if (at + i < 0) continue
    const t = i / HZ, x = t / dur, r = noise()
    low = 0.92 * low + 0.08 * r
    band = 0.7 * band + 0.3 * (r - last)
    hp = r - last
    last = r
    let y = 0
    switch (type) {
      case 'tick': y = (sin(1610, t) + 0.7 * sin(2520, t) + r * Math.exp(-300 * t)) * Math.exp(-55 * t); break
      case 'click': y = (sin(3200, t) * 0.6 + hp) * Math.exp(-120 * t); break
      case 'pop': y = sin(650 - 1300 * t, t) * Math.sin(Math.PI * x) * Math.exp(-10 * t); break
      case 'thud': phase += (2 * Math.PI * (95 - 45 * x)) / HZ; y = (Math.sin(phase) * 1.4 + low * 3 * Math.exp(-40 * t)) * Math.exp(-9 * t); break
      case 'whoosh': y = band * 2.2 * Math.sin(Math.PI * x) ** 2; break
      case 'sweep': y = 3 * low * Math.sin(Math.PI * x) ** 2; break
      case 'ding': y = (sin(990, t) + 0.45 * sin(1981, t)) * Math.exp(-7 * t) * Math.min(1, t * 200); break
      case 'chime': y = (sin(1318.5, t) + 0.6 * sin(1975.5, t) + 0.3 * sin(2637, t)) * Math.exp(-4 * t) * Math.min(1, t * 300) * 0.7; break
      case 'zip': { const k = (t * 52) % 1; y = (sin(2300, t) * 0.5 + hp) * Math.exp(-k * 18) * Math.sin(Math.PI * x) * 0.8; break }
      case 'splash': y = hp * 1.3 * Math.exp(-6 * t) * Math.min(1, t * 80) + low * Math.exp(-4 * t); break
      case 'crack': y = (hp * 2 * Math.exp(-60 * t) + sin(140, t) * Math.exp(-14 * t)); break
      case 'rumble': y = low * 4 * Math.sin(Math.PI * x) * (1 + 0.3 * sin(7, t)); break
      case 'boing': phase += (2 * Math.PI * (330 * (1 - 0.45 * x) * (1 + 0.06 * sin(14, t)))) / HZ; y = Math.sin(phase) * Math.exp(-5 * t); break
      case 'buzz': { phase += (2 * Math.PI * 110) / HZ; y = (((phase / (2 * Math.PI)) % 1) * 2 - 1) * 0.5 * Math.min(1, t * 100) * Math.min(1, (dur - t) * 30); break }
      case 'rise': phase += (2 * Math.PI * (300 + 700 * x * x)) / HZ; y = Math.sin(phase) * 0.6 * Math.sin(Math.PI * x); break
    }
    out[at + i] += gain * y
  }
}
// the music bed: slow chords (pad) or the same with a soft pulse, about 26 dB under a normal voice
const music = info.music ?? 'pad'
if (music !== 'none') {
  const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]]
  const fadeOut = Math.max(0.5, Math.min(1.5, n / HZ / 10))
  for (let i = 0; i < n; i++) {
    const t = i / HZ
    const ci = Math.floor(t / 4) % chords.length, ct = t % 4
    const env = Math.min(1, ct / 0.6) * Math.min(1, (4 - ct) / 0.6) * 0.75 + 0.25
    let y = 0
    for (const f of chords[ci]) y += sin(f, t) + 0.25 * sin(f * 2.003, t)
    y *= env / 4
    if (music === 'pulse') y *= 0.65 + 0.35 * Math.max(0, Math.cos(2 * Math.PI * 2 * t))
    const fade = Math.min(1, t / 0.8) * Math.min(1, (n / HZ - t) / fadeOut)
    out[i] += 0.022 * y * fade
  }
}
const bytes = Buffer.alloc(44 + n * 2)
bytes.write('RIFF', 0)
bytes.writeUInt32LE(36 + n * 2, 4)
bytes.write('WAVEfmt ', 8)
bytes.writeUInt32LE(16, 16)
bytes.writeUInt16LE(1, 20)
bytes.writeUInt16LE(1, 22)
bytes.writeUInt32LE(HZ, 24)
bytes.writeUInt32LE(HZ * 2, 28)
bytes.writeUInt16LE(2, 32)
bytes.writeUInt16LE(16, 34)
bytes.write('data', 36)
bytes.writeUInt32LE(n * 2, 40)
for (let i = 0; i < n; i++) bytes.writeInt16LE(Math.round(32767 * Math.tanh(out[i])), 44 + 2 * i)
fs.writeFileSync(path.join(root, 'out', slug, 'fx.wav'), bytes)
console.log(`SOUND: ${info.sounds.length} effects, music ${music}, ${(n / HZ).toFixed(2)} s -> out/${slug}/fx.wav${unknown.size ? `. UNKNOWN TYPES (silent): ${[...unknown].join(', ')}. Use: ${TYPES.join(' ')}` : ''}`)
