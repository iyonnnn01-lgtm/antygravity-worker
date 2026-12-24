// Word times -> out/<name>/story.json: the frame count, the words, the script lines and the captions.
//   node scripts/story.mjs <name>          (run.mjs does this before every picture command)
// Captions follow the format: one or two lowercase words at a time, each word appearing when it is spoken,
// the first word staying put when the second arrives, a gap when the voice pauses.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slug = process.argv[2]
const FPS = 60
const voiceDir = path.join(root, 'shorts', slug, 'voice')
const wordsFile = path.join(voiceDir, 'words.json')
if (!fs.existsSync(wordsFile)) {
  console.error(`There are no word times yet (shorts/${slug}/voice/words.json). Run node run.mjs standin ${slug} or node run.mjs voice ${slug}.`)
  process.exit(1)
}
const words = JSON.parse(fs.readFileSync(wordsFile, 'utf8'))
let settings = {}
const sf = path.join(root, 'shorts', slug, 'short.json')
if (fs.existsSync(sf)) settings = JSON.parse(fs.readFileSync(sf, 'utf8'))
const tail = Number(settings.tail ?? 1.2) // seconds of picture after the last word
const last = words[words.length - 1].e
const frames = Math.ceil((last + tail) * FPS)

// what the caption shows for a spoken word: lowercase, no punctuation except ? and !, numbers as written
const show = (w) => String(w).toLowerCase().replace(/[“”"()[\],.;:]/g, '').replace(/^[-–—']+|[-–—']+$/g, '').replace(/[–—]/g, '')
const SMALL_EN = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'it', 'is', 'and', 'but', 'so', 'or', 'if', 'you', 'your', 'its', "it's", 'as', 'by', 'for', 'up', 'no', 'not', 'too', 'one', 'two', 'that', 'this', 'than', 'then', 'now', 'just', 'all', 'with', 'from', 'are', 'was', 'be', 'get', 'got', 'can', 'will', 'into', 'out', 'off', 'they', 'them', 'we', 'he', 'she', 'his', 'her', 'their', 'my', 'me', 'do', 'does', "don't", "can't", 'what', 'how', 'why'])
// The small words of Indonesian: they join the word next to them on one caption.
const SMALL_ID = new Set(['yang', 'di', 'ke', 'dan', 'atau', 'itu', 'ini', 'kalau', 'jika', 'ya', 'tidak', 'tak', 'dari', 'pada', 'untuk', 'dengan', 'akan', 'bisa', 'juga', 'lagi', 'saja', 'sudah', 'kamu', 'anda', 'kita', 'mereka', 'dia', 'ia', 'aku', 'saya', 'lalu', 'maka', 'jadi', 'tapi', 'tetapi', 'karena', 'agar', 'biar', 'oleh', 'si', 'para', 'satu', 'dua', 'apa', 'siapa', 'kenapa', 'mana', 'kok', 'sih', 'pun', 'setiap', 'semua', 'ada', 'adalah', 'telah', 'masih', 'belum', 'pernah', 'mau', 'harus', 'cuma', 'hanya', 'sama', 'lebih', 'sangat', 'terus', 'nah', 'tuh', 'dong', 'deh', 'lho'])
const lang = String(settings.language ?? 'id').toLowerCase()
const SMALL = lang === 'id' ? SMALL_ID : SMALL_EN
const rows = []
const ws = words.map((w) => ({...w, text: show(w.w)})).filter((w) => w.text)
for (let i = 0; i < ws.length; i++) {
  const a = ws[i], b = ws[i + 1]
  const endsSentence = /[.!?]["”]?$/.test(a.w)
  const pair = b && !endsSentence && a.line === b.line && b.s - a.e < 0.3 && (a.text + ' ' + b.text).length <= 13 && (SMALL.has(a.text) || SMALL.has(b.text) || b.text.length <= 3)
  const group = pair ? [a, b] : [a]
  if (pair) i++
  rows.push(group)
}
const captions = []
for (let r = 0; r < rows.length; r++) {
  const g = rows[r]
  const start = Math.round(g[0].s * FPS)
  const next = rows[r + 1] ? Math.round(rows[r + 1][0].s * FPS) : frames
  const hold = Math.round((g[g.length - 1].e + 0.45) * FPS)
  let end = Math.min(next, hold, frames)
  const prevEnd = captions.length ? captions[captions.length - 1][1] : 0
  const a = Math.max(start, prevEnd)
  if (end <= a) end = a + 1
  const row = [a, end, g.map((w) => w.text).join(' ')]
  if (g.length === 2) {
    const split = Math.round(g[1].s * FPS)
    if (split > a && split < end) row.push(split)
    else if (end - a >= 2) row.push(a + 1)
    else row[2] = g[0].text // too short to show two words: show the first
  }
  captions.push(row)
}
const lines = []
for (const w of words) {
  const l = lines[w.line] ?? (lines[w.line] = {i: w.line, s: w.s, e: w.e, text: ''})
  l.e = w.e
  l.text += (l.text ? ' ' : '') + w.w
}
const standin = words[0]?.source === 'standin'
const story = {slug, fps: FPS, frames, seconds: +(frames / FPS).toFixed(3), standin, words: words.map(({w, line, s, e}) => ({w, line, s, e})), lines: lines.filter(Boolean), captions}
fs.mkdirSync(path.join(root, 'out', slug), {recursive: true})
fs.writeFileSync(path.join(root, 'out', slug, 'story.json'), JSON.stringify(story))
console.log(`STORY: ${frames} frames (${story.seconds} s), ${words.length} words, ${captions.length} caption groups${standin ? ', stand-in voice' : ''}.`)
