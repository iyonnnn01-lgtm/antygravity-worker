// Draws one short in the browser: the short's scene.js plus story.json (word times, captions, frame count).
// The renderer (scripts/render.mjs) calls window.frame(f) for every frame; a person can scrub with the slider.
import * as T from 'three'
import {fps, cueTools} from './timing.js'
import {caption} from './ink.js'
import * as sceneModule from '/scene.js'

const story = await fetch('/story.json').then((r) => r.json())
Object.assign(story, cueTools(story))
await Promise.all(['Speech', 'Label'].map((name) => document.fonts.load('84px ' + name)))
const params = new URLSearchParams(location.search)
const W = Number(params.get('w') || 540), H = Math.round((W * 16) / 9)
const canvas = document.querySelector('canvas'), c = canvas.getContext('2d', {alpha: false, willReadFrequently: true})
canvas.width = W
canvas.height = H
const renderer = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true})
renderer.setSize(W, H, false)
renderer.setPixelRatio(1)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const world = new T.Scene()
world.background = new T.Color('#9bccef')
const camera = new T.PerspectiveCamera(40, 9 / 16, 0.04, 300)
camera.layers.enable(1)   // layer 1: drawn lines and contours (left out of the ink pass's normal render)
const scene = await sceneModule.build(world, story)
if (!scene || typeof scene.pose !== 'function') throw Error('scene.js: build() must return an object with pose(t, camera, f)')
// The drawn look: flat toon shading on every lit material, and an ink pass that draws dark lines wherever depth or
// surface direction jumps (silhouettes, folds, seams), about 2-3 px wide at 1080. A scene can tune it:
// return {look: {ink: 3.4, inkColor: '#1d2030', toon: true, normalEdge: 0.28, depthEdge: 0.012}}.
const look = Object.assign({ink: 3.4, inkColor: '#1d2030', toon: true, normalEdge: 0.28, depthEdge: 0.012}, scene.look || {})
const toonPairs = [] // [original material, toon copy]: the scene animates the original, the toon copy is what is drawn
if (look.toon) toonify(world)
const ink = look.ink > 0 ? makeInk() : null

function toonify(root) {
  const g = new Uint8Array([178, 178, 178, 255, 222, 222, 222, 255, 255, 255, 255, 255])
  const ramp = new T.DataTexture(g, 3, 1, T.RGBAFormat)
  ramp.minFilter = ramp.magFilter = T.NearestFilter
  ramp.needsUpdate = true
  const made = new Map()
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return
    const swap = (m) => {
      if (!(m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial)) return m
      if (made.has(m)) return made.get(m)
      const t = new T.MeshToonMaterial({color: m.color, map: m.map, side: m.side, transparent: m.transparent, opacity: m.opacity, vertexColors: m.vertexColors, gradientMap: ramp})
      if (m.emissive) t.emissive.copy(m.emissive)
      made.set(m, t)
      toonPairs.push([m, t])
      return t
    }
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
  })
}
function syncToon() {
  for (const [m, t] of toonPairs) {
    t.color.copy(m.color)
    if (m.emissive) {
      t.emissive.copy(m.emissive)
      t.emissiveIntensity = m.emissiveIntensity ?? 1
    }
    t.opacity = m.opacity
    if (t.transparent !== m.transparent) {
      t.transparent = m.transparent
      t.needsUpdate = true
    }
  }
}
function makeInk() {
  const size = [W, H]
  const colorRT = new T.WebGLRenderTarget(W, H, {samples: 4, type: T.HalfFloatType})
  const normalRT = new T.WebGLRenderTarget(W, H, {type: T.HalfFloatType})
  normalRT.depthTexture = new T.DepthTexture(W, H)
  const normalMat = new T.MeshNormalMaterial({side: T.DoubleSide})
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: {
      tColor: {value: colorRT.texture}, tNormal: {value: normalRT.texture}, tDepth: {value: normalRT.depthTexture},
      px: {value: new T.Vector2(1 / W, 1 / H)}, radius: {value: (look.ink * W) / 1080 / 2}, inkColor: {value: new T.Color(look.inkColor)},
      nearF: {value: new T.Vector2(0.04, 300)}, normalEdge: {value: look.normalEdge}, depthEdge: {value: look.depthEdge},
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      #include <packing>
      uniform sampler2D tColor, tNormal, tDepth; uniform vec2 px, nearF; uniform float radius, normalEdge, depthEdge; uniform vec3 inkColor;
      varying vec2 vUv;
      float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return d >= 0.99999 ? 1e4 : -perspectiveDepthToViewZ(d, nearF.x, nearF.y); }
      vec3 nrm(vec2 uv){ return texture2D(tNormal, uv).xyz * 2. - 1.; }
      float edgeAt(vec2 uv, float r){
        float z0 = viewZ(uv); vec3 n0 = nrm(uv); float e = 0.;
        for (int i = 0; i < 4; i++) {
          float a = float(i) * 0.7853982;
          vec2 o = vec2(cos(a), sin(a)) * r * px;
          float za = viewZ(uv + o), zb = viewZ(uv - o);
          float lap = abs(za + zb - 2. * z0) / max(min(z0, min(za, zb)), 0.05);
          e = max(e, smoothstep(depthEdge, depthEdge * 2.5, lap));
          float dn = max(1. - dot(n0, nrm(uv + o)), 1. - dot(n0, nrm(uv - o)));
          if (z0 < 1e3) e = max(e, smoothstep(normalEdge, normalEdge * 1.6, dn));
        }
        return e;
      }
      void main(){
        vec4 c = texture2D(tColor, vUv);
        float r = max(radius, 0.5);
        float e = edgeAt(vUv, r);
        e = max(e, 0.6 * edgeAt(vUv, r * 0.5));
        gl_FragColor = vec4(mix(c.rgb, inkColor, e), 1.);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  }))
  const quadScene = new T.Scene(), quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quadScene.add(quad)
  return (cam) => {
    quad.material.uniforms.nearF.value.set(cam.near, cam.far)
    renderer.setRenderTarget(colorRT)
    renderer.render(world, cam)
    const bg = world.background, ov = world.overrideMaterial, layers = cam.layers.mask
    world.background = null
    world.overrideMaterial = normalMat
    cam.layers.set(0)
    renderer.setRenderTarget(normalRT)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(world, cam)
    cam.layers.mask = layers
    world.overrideMaterial = ov
    world.background = bg
    renderer.setRenderTarget(null)
    renderer.render(quadScene, quadCam)
  }
}
const drawWorld = (cam) => (ink ? ink(cam) : renderer.render(world, cam))
const slider = document.querySelector('input'), output = document.querySelector('output')
slider.max = story.frames - 1

// A second live camera drawn in an outlined, rounded box (design space 1080 x 1920).
function inset(cam, x = 225, y = 145, w = 630, h = 540) {
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  cam.layers.enable(1)
  drawWorld(cam)
  c.save()
  c.beginPath()
  c.roundRect(x, y, w, h, 34)
  c.clip()
  c.drawImage(renderer.domElement, x, y, w, h)
  c.strokeStyle = '#251c24'
  c.lineWidth = 15
  c.stroke()
  c.restore()
}
let showCaptions = true
function draw(f) {
  if (!Number.isInteger(f) || f < 0 || f >= story.frames) throw Error('Frame outside the short: ' + f)
  const t = f / fps
  camera.aspect = 9 / 16
  scene.pose(t, camera, f)
  syncToon()
  camera.updateProjectionMatrix()
  drawWorld(camera)
  c.save()
  c.scale(W / 1080, W / 1080)
  c.drawImage(renderer.domElement, 0, 0, 1080, 1920)
  scene.overlay?.(c, t, camera, inset, f)
  if (showCaptions) caption(c, f, story.captions)
  c.restore()
  slider.value = f
  output.value = 'f ' + f + ' / ' + (story.frames - 1) + '  ·  ' + t.toFixed(3) + ' s'
}

let start = null
const play = document.querySelector('button')
function stop() {
  start = null
  play.textContent = 'Play'
}
function step(now) {
  if (start === null) return
  const f = Math.max(0, Math.floor(((now - start) * fps) / 1000))
  draw(Math.min(story.frames - 1, f))
  if (f >= story.frames - 1) stop()
  else requestAnimationFrame(step)
}
play.onclick = () => {
  if (start !== null) return stop()
  start = performance.now() - (+slider.value === story.frames - 1 ? 0 : +slider.value) * 1000 / fps
  play.textContent = 'Pause'
  requestAnimationFrame(step)
}
slider.oninput = () => {
  stop()
  draw(+slider.value)
}
onkeydown = (e) => {
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    stop()
    draw(Math.min(story.frames - 1, Math.max(0, +slider.value + (e.key === 'ArrowRight' ? 1 : -1))))
  }
}
draw(0)

// ---- what the renderer asks for ----
const gl = renderer.getContext()
const dbg = gl.getExtension('WEBGL_debug_renderer_info')
const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
let sounds = scene.sounds ?? sceneModule.sounds?.(story) ?? []
if (typeof sounds === 'function') sounds = sounds(story)
window.info = {
  frames: story.frames,
  fps,
  sounds,
  music: scene.music ?? 'pad',
  gpu,
  software: /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gpu),
}
window.frame = (f, format = 'png') => {
  draw(f)
  return canvas.toDataURL('image/' + format, 0.92).split(',')[1]
}
// Pose the whole short and report what is wrong. Never draws captions over the check.
const SOUND_TYPES = ['tick', 'click', 'pop', 'thud', 'whoosh', 'sweep', 'ding', 'chime', 'zip', 'splash', 'crack', 'rumble', 'boing', 'buzz', 'rise'] // same list as scripts/sound.mjs
window.selfcheck = (every = 0.25) => {
  const problems = [], still = []
  c.font = '84px Speech'
  for (const [a, , text] of story.captions) if (c.measureText(text).width > 925) problems.push(`caption at ${(a / fps).toFixed(2)} s is too wide: "${text}" (split it into one word)`)
  for (const s of sounds) {
    if (!Array.isArray(s) || !Number.isFinite(s[0]) || typeof s[1] !== 'string') problems.push(`a sound is not [seconds, "type", gain]: ${JSON.stringify(s)}`)
    else if (!SOUND_TYPES.includes(s[1])) problems.push(`sound "${s[1]}" is not a known effect (it would be silent): use ${SOUND_TYPES.join(' ')}`)
    else if (s[0] < 0 || s[0] >= story.frames / fps) problems.push(`sound "${s[1]}" at ${s[0].toFixed(2)} s is outside the short`)
  }
  // Filtered-noise effects turn into a sandy hiss when they repeat: at most 4 in a short up to 40 s, one more for
  // every further 10 s (a 90 s short may have 9), and never two within 3 s.
  const noisy = sounds.filter((s) => Array.isArray(s) && ['whoosh', 'sweep', 'rumble', 'zip', 'splash'].includes(s[1])).sort((a, b) => a[0] - b[0])
  const maxNoisy = Math.max(4, Math.ceil(story.frames / fps / 10))
  if (noisy.length > maxNoisy) problems.push(`${noisy.length} noisy effects (whoosh, sweep, rumble, zip, splash): keep at most ${maxNoisy} in a ${(story.frames / fps).toFixed(0)} s short (4 up to 40 s, one more per 10 s after that), use thud, click, pop, tick or ding instead`)
  for (let i = 1; i < noisy.length; i++) if (noisy[i][0] - noisy[i - 1][0] < 3) problems.push(`noisy effects "${noisy[i - 1][1]}" and "${noisy[i][1]}" at ${noisy[i - 1][0].toFixed(2)} s and ${noisy[i][0].toFixed(2)} s are less than 3 s apart`)
  showCaptions = false
  const stepF = Math.max(1, Math.round(every * fps))
  let prev = null, quietFrom = null
  for (let f = 0; f < story.frames; f += stepF) {
    const t = f / fps
    try {
      draw(f)
      const p = camera.position
      if (![p.x, p.y, p.z].every(Number.isFinite)) problems.push(`${t.toFixed(2)} s: the camera position is not a number`)
    } catch (e) {
      problems.push(`${t.toFixed(2)} s: ${e.message}`)
      continue
    }
    if (f % 30 === 0) {
      const img = c.getImageData(0, 0, W, H).data
      let diff = 0
      if (prev) {
        for (let i = 0; i < img.length; i += 16) diff += Math.abs(img[i] - prev[i]) + Math.abs(img[i + 1] - prev[i + 1])
        diff /= img.length / 8
      }
      if (prev && diff < 0.35) {
        if (quietFrom === null) quietFrom = t - 0.5
      } else if (quietFrom !== null) {
        if (t - 0.5 - quietFrom >= 2.5) still.push(`nothing moves from ${quietFrom.toFixed(1)} s to ${(t - 0.5).toFixed(1)} s`)
        quietFrom = null
      }
      prev = img
    }
  }
  if (quietFrom !== null && story.frames / fps - quietFrom >= 3.5) still.push(`nothing moves from ${quietFrom.toFixed(1)} s to the end`)
  showCaptions = true
  draw(0)
  return {problems, still, cueMisses: story.misses}
}
window.ready = true
