// Time helpers for scenes. Every pose is computed from absolute time t (seconds), never accumulated.
export const fps = 60
export const mix = (x, y, k) => x + (y - x) * k
export const ramp = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
export function ease(t, a, b) {
  const x = ramp(t, a, b)
  return x * x * (3 - 2 * x)
}
// Key rows are [seconds, ...values]. Each segment is smoothed (it starts and ends at rest).
// An equal pose at a later time makes a hold. Times may come from cue() so the motion follows the voice.
export function keys(t, rows) {
  const r = rows.slice().sort((a, b) => a[0] - b[0])
  let i = r.findIndex((x) => x[0] > t)
  if (i <= 0) return r[i === 0 ? 0 : r.length - 1].slice(1)
  const a = r[i - 1], b = r[i]
  return a.slice(1).map((v, j) => mix(v, b[j + 1], ease(t, a[0], b[0])))
}
// Like keys(), but straight lines between keys: steady travel, an impact that arrives at full speed.
export function linear(t, rows) {
  const r = rows.slice().sort((a, b) => a[0] - b[0])
  let i = r.findIndex((x) => x[0] > t)
  if (i <= 0) return r[i === 0 ? 0 : r.length - 1].slice(1)
  const a = r[i - 1], b = r[i]
  return a.slice(1).map((v, j) => mix(v, b[j + 1], ramp(t, a[0], b[0])))
}
// A value that springs: 0 before start, overshoots, settles at 1.
export function spring(t, start, len = 0.45) {
  if (t <= start) return 0
  const x = Math.min(1, (t - start) / len)
  return 1 - Math.exp(-6 * x) * Math.cos(x * Math.PI * 2.5) * (1 - x)
}
// One-off bump: 0 -> 1 -> 0 between a and b (for a hit, a squash, a flash).
export const pulse = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)))

const norm = (w) => String(w).toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '')

// Spoken-word helpers. Added to the story by player.js; scenes use them as story.cue('word') etc.
export function cueTools(story) {
  const words = story.words.map((w, i) => ({...w, i, n: norm(w.w)}))
  const misses = []
  function find(phrase, nth = 1, from = 0) {
    const want = String(phrase).split(/\s+/).map(norm).filter(Boolean)
    if (!want.length) throw Error('cue(): give a word from the script')
    let seen = 0
    for (let i = 0; i + want.length <= words.length; i++) {
      if (words[i].s < from - 1e-6) continue
      if (want.every((x, k) => words[i + k].n === x)) {
        seen++
        if (seen === nth) return [words[i], words[i + want.length - 1]]
      }
    }
    const msg = `cue("${phrase}"${nth > 1 ? ', ' + nth : ''}${from ? ', from ' + from.toFixed(2) + ' s' : ''}): not in the script`
    misses.push(msg)
    throw Error(msg + '. Use a word exactly as it is written in READ_THIS.txt.')
  }
  return {
    misses,
    // when the word (or phrase) starts to be spoken, in seconds. nth: its 2nd, 3rd... time. from: search after this time.
    cue: (phrase, nth = 1, from = 0) => find(phrase, nth, from)[0].s,
    // when the word (or the last word of the phrase) ends
    cueEnd: (phrase, nth = 1, from = 0) => find(phrase, nth, from)[1].e,
    // a script line (0 = the first line of READ_THIS.txt): {s, e, text}
    line: (i) => {
      const ws = words.filter((w) => w.line === i)
      if (!ws.length) throw Error(`line(${i}): the script has no line ${i} (lines count from 0)`)
      return {s: ws[0].s, e: ws[ws.length - 1].e, text: ws.map((w) => w.w).join(' ')}
    },
  }
}
