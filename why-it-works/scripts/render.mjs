// The browser side of every picture command. run.mjs calls it; you do not need to.
//   node scripts/render.mjs stills <name> <frames,comma,separated> <width> <prefix>   -> out/<name>/<prefix><frame>.jpg
//   node scripts/render.mjs video  <name> <width> <out.mp4>                          -> a silent H.264 video, 60 fps
//   node scripts/render.mjs check  <name>                                            -> pose every quarter second, list problems
//   node scripts/render.mjs info   <name>                                            -> frames, sound list, music, graphics device
//                                            CHUNK_FROM=<first frame> CHUNK_TO=<end frame> renders only that part (see .github/workflows/render.yml)
//   node scripts/render.mjs speed  <name> [--software]                               -> seconds of rendering per second of video
//   node scripts/render.mjs serve  <name>                                            -> a local page to scrub the short (silent)
// It serves the engine (engine/), the short's scene (shorts/<name>/scene.js and files next to it) and its story
// (out/<name>/story.json) on 127.0.0.1 only, opens a browser with playwright-core and asks the page for frames.
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {once} from 'node:events'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {create} from '../aiquest/run-lib.mjs'
import {findBrowser} from './browser.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const k = create(root)
const args = process.argv.slice(2)
const software = args.includes('--software')
const [mode, slug, ...rest] = args.filter((a) => !a.startsWith('--'))
if (!mode || !slug || !/^[a-z][a-z0-9]*$/.test(slug)) k.die('usage: node scripts/render.mjs <stills|video|check|info|speed|serve> <name> ...')
const shortDir = path.join(root, 'shorts', slug)
const outDir = path.join(root, 'out', slug)
const storyFile = path.join(outDir, 'story.json')
if (!fs.existsSync(path.join(shortDir, 'scene.js'))) k.die(`There is no shorts/${slug}/scene.js.`)
if (!fs.existsSync(storyFile)) k.die(`There is no out/${slug}/story.json yet: the voice has to be timed first (node run.mjs standin ${slug} or node run.mjs voice ${slug}).`)
const story = JSON.parse(fs.readFileSync(storyFile, 'utf8'))

// ---------------------------------------------------------------- the local server
const pkg = (name, ...p) => {
  const dir = k.findPkg(name)
  if (!dir) k.die(`The package ${name} is not installed. Run: node run.mjs setup`)
  return path.join(dir, ...p)
}
const fixed = new Map([
  ['/', path.join(root, 'engine', 'index.html')],
  ['/player.js', path.join(root, 'engine', 'player.js')],
  ['/ink.js', path.join(root, 'engine', 'ink.js')],
  ['/timing.js', path.join(root, 'engine', 'timing.js')],
  ['/person.js', path.join(root, 'engine', 'person.js')],
  ['/paint.js', path.join(root, 'engine', 'paint.js')],
  ['/scene.js', path.join(shortDir, 'scene.js')],
  ['/story.json', storyFile],
  ['/three.module.js', pkg('three', 'build', 'three.module.js')],
  ['/three.core.js', pkg('three', 'build', 'three.core.js')],
  ['/speech.woff2', pkg('@fontsource/poppins', 'files', 'poppins-latin-600-normal.woff2')],
  ['/label.woff2', pkg('@fontsource/montserrat', 'files', 'montserrat-latin-900-normal.woff2')],
])
const addons = pkg('three', 'examples', 'jsm')
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'}
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
  let file = fixed.get(p)
  if (!file && /^\/addons\/[a-zA-Z0-9_/-]+\.js$/.test(p) && !p.includes('..')) file = path.join(addons, p.slice(8))
  // more modules of the short, next to scene.js: import './parts.js' in scene.js
  if (!file && /^\/[a-zA-Z0-9_-]+\.js$/.test(p)) file = path.join(shortDir, p.slice(1))
  // pictures and models of the short: shorts/<name>/assets/<file>, loaded as '/assets/<file>'
  if (!file && /^\/assets\/[a-zA-Z0-9_-]+\.(glb|png|jpg|webp|json)$/.test(p)) file = path.join(shortDir, 'assets', p.slice(8))
  try {
    if (!file) throw Error()
    const bytes = fs.readFileSync(file)
    res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store'})
    res.end(bytes)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = `http://127.0.0.1:${server.address().port}/`

if (mode === 'serve') {
  console.log(`Silent scrub page: ${base}?w=540   (drag the slider or use the arrow keys; Ctrl+C stops it)`)
  await new Promise(() => {})
}

// ---------------------------------------------------------------- the browser
const exe = findBrowser(k)
if (!exe) k.die('No Chrome, Edge or Chromium was found. Install Google Chrome (or set CHROME_PATH to a Chrome, Edge or Chromium program) and run this again.')
const {chromium} = await import(pathToFileURL(pkg('playwright-core', 'index.mjs')).href)
const flags0 = software
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu']
  : ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
// Chrome's sandbox cannot start inside CI runners (GitHub Actions, Ubuntu 24), containers or as root: switch it off there.
// NO_SANDBOX=1 forces it off, NO_SANDBOX=0 keeps it on.
const noSandbox = process.env.NO_SANDBOX ? process.env.NO_SANDBOX === '1' : !!process.env.CI || (process.getuid?.() === 0)
const flags = noSandbox ? [...flags0, '--no-sandbox', '--disable-setuid-sandbox'] : flags0
const width = Number(mode === 'video' ? rest[0] : mode === 'stills' ? rest[1] : mode === 'check' ? 180 : mode === 'speed' ? 1080 : 360)
if (![180, 270, 360, 540, 720, 1080].includes(width)) k.die('Use a width of 180, 270, 360, 540, 720 or 1080 pixels.')
let browser
let ff = null
try {
  browser = await chromium.launch({executablePath: exe, headless: true, args: flags})
  const page = await browser.newPage({viewport: {width: 1200, height: 1000}})
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404|favicon/.test(m.text())) errors.push(m.text())
  })
  await page.goto(`${base}?w=${width}`)
  const t0 = Date.now()
  while (!(await page.evaluate(() => window.ready === true || !!window.pageError).catch(() => false))) {
    if (Date.now() - t0 > 60000) break
    await new Promise((r) => setTimeout(r, 100))
  }
  const pageError = await page.evaluate(() => window.pageError || '')
  if (pageError || !(await page.evaluate(() => window.ready === true))) {
    k.die(`The short's page did not start.\n${pageError || errors.join('\n') || 'It took longer than a minute.'}\nThe fault is usually in shorts/${slug}/scene.js (the first line above says where).`)
  }
  const info = await page.evaluate(() => window.info)

  if (mode === 'info') {
    fs.mkdirSync(outDir, {recursive: true})
    fs.writeFileSync(path.join(outDir, 'info.json'), JSON.stringify({...info, browser: exe}))
    console.log(`INFO: ${info.frames} frames, ${info.sounds.length} sound effects, music ${info.music}. Drawn by ${info.gpu}${info.software ? ' (SOFTWARE: slow)' : ''} in ${path.basename(exe)}. -> out/${slug}/info.json`)
  } else if (mode === 'check') {
    const r = await page.evaluate(() => window.selfcheck(0.25))
    console.log('CHECK_RESULT ' + JSON.stringify({...r, errors, gpu: info.gpu}))
  } else if (mode === 'stills') {
    fs.mkdirSync(outDir, {recursive: true})
    const made = []
    for (const f of rest[0].split(',').map(Number)) {
      if (!Number.isInteger(f) || f < 0 || f >= info.frames) {
        console.log(`skipped frame ${f}: the short has frames 0 to ${info.frames - 1}`)
        continue
      }
      const file = path.join(outDir, `${rest[2]}${(f / 60).toFixed(2)}s_f${f}.jpg`)
      fs.writeFileSync(file, Buffer.from(await page.evaluate((i) => window.frame(i, 'jpeg'), f), 'base64'))
      made.push(path.relative(root, file).split(path.sep).join('/'))
    }
    if (errors.length) k.die(errors.join('\n'))
    console.log('STILLS_JSON ' + JSON.stringify(made))
  } else if (mode === 'speed') {
    const n = Math.min(info.frames - 20, software ? 60 : 150)
    const first = Math.floor(info.frames / 3)
    for (let f = first; f < first + 10; f++) await page.evaluate((i) => window.frame(i), f) // warm-up
    const s0 = Date.now()
    for (let f = first + 10; f < first + 10 + n; f++) await page.evaluate((i) => window.frame(i), f)
    const perFrame = (Date.now() - s0) / 1000 / n
    console.log('SPEED_RAW ' + JSON.stringify({perFrame, frames: info.frames, gpu: info.gpu, software: info.software || software}))
  } else if (mode === 'video') {
    const out = path.resolve(root, rest[1])
    fs.mkdirSync(path.dirname(out), {recursive: true})
    const ffmpeg = process.env.AIQUEST_FFMPEG || 'ffmpeg'
    ff = spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-vcodec', 'png', '-i', 'pipe:0',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', width === 1080 ? '17' : '20', '-pix_fmt', 'yuv420p', '-r', '60', '-movflags', '+faststart', out], {stdio: ['pipe', 'inherit', 'inherit']})
    let streamError = null, spawnError = null
    ff.stdin.on('error', (e) => (streamError = e))
    const done = new Promise((resolve) => {
      ff.on('error', (e) => {
        spawnError = e
        resolve(e.message)
      })
      ff.on('close', (code) => resolve(code ?? 'stopped'))
    })
    const t1 = Date.now()
    const from = Number(process.env.CHUNK_FROM ?? 0)
    const to = Math.min(info.frames, Number(process.env.CHUNK_TO ?? info.frames))
    for (let f = from; f < to; f++) {
      const buf = Buffer.from(await page.evaluate((i) => window.frame(i), f), 'base64')
      if (spawnError) throw Error(`FFmpeg could not start (${ffmpeg}): ${spawnError.message}. Run: node run.mjs setup (or set AIQUEST_FFMPEG to an ffmpeg file).`)
      if (streamError || ff.exitCode !== null) throw streamError || Error('FFmpeg stopped early')
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain')
      if (f % 30 === 29 || f === to - 1) console.log(`Rendered ${f + 1}/${to}`)
    }
    ff.stdin.end()
    const code = await done
    if (code !== 0) throw Error('FFmpeg failed: ' + code)
    if (errors.length) throw Error(errors.join('\n'))
    console.log(`VIDEO_DONE ${path.relative(root, out).split(path.sep).join('/')} ${to - from} frames in ${((Date.now() - t1) / 1000).toFixed(0)} s (${info.gpu})`)
  } else k.die('Unknown mode: ' + mode)
} catch (e) {
  console.error(e.stack || String(e))
  process.exitCode = 1
} finally {
  if (ff && ff.exitCode === null) ff.kill()
  await browser?.close()
  server.close()
}
