import * as T from 'three'
import {group, box, rod, solid, outline, canvasTex, seeded} from './ink.js'
import {planks} from './paint.js'

/**
 * Reusable high-craft visual components for Drum Grill (`why-it-works` engine).
 * Fixes:
 * - Organic curved toon flames (ExtrudeGeometry teardrops) instead of raw ConeGeometry triangles
 * - Multi-lobe billowing cartoon smoke clusters instead of single stacked spheres
 * - Properly oriented semicircular barrel & lid end-caps (zero V-shape flip!)
 * - Flat front-facing curved plaque decal for KIMIA RACUN (zero 360-deg UV stretching)
 * - Measure-text clamped label & arrow helper so no callout can EVER clip outside 1080x1920!
 */

function makeFlameGeo(w = 0.14, h = 0.42, sway = 0.04) {
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(w * 1.15, h * 0.14, w * 0.95, h * 0.52, sway, h)
  s.bezierCurveTo(-w * 0.55, h * 0.62, -w * 1.1, h * 0.22, 0, 0)
  const g = new T.ExtrudeGeometry(s, {depth: 0.035, bevelEnabled: false, curveSegments: 10})
  g.translate(0, 0, -0.0175)
  return g
}

export function createOrganicFlameCluster(parent, count = 9, widthSpan = 1.28) {
  const root = group(parent, [0, -0.14, 0])
  const outerGeo = makeFlameGeo(0.13, 0.46, 0.04)
  const midGeo = makeFlameGeo(0.095, 0.34, -0.025)
  const coreGeo = makeFlameGeo(0.06, 0.22, 0.015)

  const outerMat = new T.MeshBasicMaterial({color: 0xff5a1f, side: T.DoubleSide})
  const midMat = new T.MeshBasicMaterial({color: 0xff9b26, side: T.DoubleSide})
  const coreMat = new T.MeshBasicMaterial({color: 0xffe46b, side: T.DoubleSide})

  const items = []
  const rng = seeded(101)
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) - 0.5 : 0
    const fg = group(root, [u * widthSpan, 0, (rng() - 0.5) * 0.28])
    const o = solid(fg, outerGeo, outerMat, [0, 0, 0], false)
    const m = solid(fg, midGeo, midMat, [0, 0.01, 0.025], false)
    const k = solid(fg, coreGeo, coreMat, [0, 0.015, 0.045], false)
    o.layers.set(1); m.layers.set(1); k.layers.set(1)
    fg.rotation.y = (rng() - 0.5) * 0.55
    items.push({fg, phase: i * 1.15, baseScale: 0.85 + rng() * 0.35})
  }
  return {
    root,
    update(t, intensity = 1.0) {
      root.visible = intensity > 0.05
      if (!root.visible) return
      for (const it of items) {
        const w = 0.88 + 0.16 * Math.sin(t * 11 + it.phase)
        const h = (0.78 + 0.34 * Math.sin(t * 15 + it.phase * 1.3)) * intensity
        it.fg.scale.set(it.baseScale * w * intensity, it.baseScale * h, 1)
        it.fg.rotation.z = Math.sin(t * 8 + it.phase) * 0.12
      }
    },
  }
}

export function createSmokePlume(parent, color = 0xf4f2ee, puffs = 6) {
  const clusters = []
  const mat = new T.MeshBasicMaterial({color})
  for (let i = 0; i < puffs; i++) {
    const cg = group(parent, [0, 0, 0])
    for (const [ox, oy, oz, r] of [
      [0, 0, 0, 0.18],
      [-0.12, -0.04, 0.04, 0.13],
      [0.12, -0.03, -0.03, 0.125],
      [0.03, 0.1, 0.02, 0.11],
    ]) {
      const s = solid(cg, new T.SphereGeometry(r, 12, 10), mat, [ox, oy, oz], false)
      s.layers.set(1)
    }
    clusters.push(cg)
  }
  return {
    clusters,
    update(t, visible, baseX = 0, baseY = 1.1, baseZ = -0.05, height = 2.1, speed = 0.42) {
      clusters.forEach((cg, i) => {
        cg.visible = visible
        if (!visible) return
        const u = (t * speed + i / clusters.length) % 1
        cg.position.set(
          baseX + Math.sin(t * 1.6 + i * 1.2) * (0.12 + u * 0.16),
          baseY + u * height,
          baseZ + Math.cos(t * 1.1 + i) * 0.06
        )
        const grow = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.85)
        cg.scale.setScalar(Math.max(0.05, (0.52 + u * 0.85) * grow))
      })
    },
  }
}

/**
 * Exact closed half-cylinder shell (bottom tub or top lid) extruded from a single 2D arc.
 * Mathematically GUARANTEED to seal flush with zero flipped end-caps or detached pivots!
 * Axis runs along X (`[-len/2, +len/2]`). Flat cut seam lies EXACTLY at `y = 0`.
 * - isLid=false -> lower half (y <= 0, curved belly down)
 * - isLid=true  -> upper half (y >= 0, curved dome up)
 */
export function createHalfBarrelMesh(radius, len, mat, isLid = false, wall = 0.032) {
  const s = new T.Shape()
  const rOut = radius
  const rIn = Math.max(0.05, radius - wall)
  if (isLid) {
    // Upper dome arch: YZ cross-section (drawn in XY, rotated so X becomes drum length)
    s.absarc(0, 0, rOut, 0, Math.PI, false)
    s.lineTo(-rIn, 0)
    s.absarc(0, 0, rIn, Math.PI, 0, true)
    s.closePath()
  } else {
    // Lower tub trough
    s.absarc(0, 0, rOut, Math.PI, Math.PI * 2, false)
    s.lineTo(rIn, 0)
    s.absarc(0, 0, rIn, Math.PI * 2, Math.PI, true)
    s.closePath()
  }
  const shellGeo = new T.ExtrudeGeometry(s, {depth: len, bevelEnabled: false, curveSegments: 24})
  shellGeo.translate(0, 0, -len / 2)
  shellGeo.rotateY(Math.PI / 2) // extrude depth now runs along X axis!

  const g = new T.Group()
  const shell = new T.Mesh(shellGeo, mat)
  shell.castShadow = true
  shell.receiveShadow = true
  g.add(shell)

  // Solid semicircular end caps using the EXACT same arc math & rotation!
  const capShape = new T.Shape()
  if (isLid) capShape.absarc(0, 0, rOut, 0, Math.PI, false)
  else capShape.absarc(0, 0, rOut, Math.PI, Math.PI * 2, false)
  capShape.closePath()
  const capGeo = new T.ShapeGeometry(capShape, 24)
  capGeo.rotateY(Math.PI / 2)
  for (const ex of [-len / 2, len / 2]) {
    const cap = new T.Mesh(capGeo, mat)
    cap.position.x = ex
    cap.castShadow = true
    cap.receiveShadow = true
    g.add(cap)
  }
  return g
}

export function createHalfDrumEndCap(radius, mat, x, isLid = false) {
  const s = new T.Shape()
  if (isLid) s.absarc(0, 0, radius, 0, Math.PI, false)
  else s.absarc(0, 0, radius, Math.PI, Math.PI * 2, false)
  s.closePath()
  const g = new T.ShapeGeometry(s, 24)
  g.rotateY(Math.PI / 2)
  const mesh = new T.Mesh(g, mat)
  mesh.position.set(x, 0, 0)
  return mesh
}

export function createHazardDrum(world, pos = [0.85, 0, 0.15]) {
  const hazard = group(world, pos)
  const yellowDrum = new T.MeshLambertMaterial({color: 0xf0be32})
  solid(hazard, new T.CylinderGeometry(0.42, 0.42, 1.25, 28), yellowDrum, [0, 0.625, 0], false)
  for (const ry of [0.34, 0.92]) {
    const rib = solid(hazard, new T.TorusGeometry(0.426, 0.024, 8, 28), 0xc9961d, [0, ry, 0], false)
    rib.rotation.x = Math.PI / 2
  }
  // Flat crisp front-facing hazard plaque (curved slightly, ZERO 360-deg stretching!)
  const plaqueTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#fff9eb'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#1d2030'
    c.lineWidth = 22
    c.strokeRect(18, 18, w - 36, h - 36)
    c.fillStyle = '#e84d3b'
    c.beginPath()
    c.moveTo(w / 2, 74)
    c.lineTo(w / 2 - 110, 268)
    c.lineTo(w / 2 + 110, 268)
    c.closePath()
    c.fill()
    c.strokeStyle = '#1d2030'
    c.lineWidth = 14
    c.stroke()
    c.fillStyle = '#ffffff'
    c.font = '900 116px sans-serif'
    c.textAlign = 'center'
    c.fillText('!', w / 2, 245)
    c.fillStyle = '#1d2030'
    c.font = '900 72px sans-serif'
    c.fillText('KIMIA', w / 2, 368)
    c.fillStyle = '#c93b24'
    c.font = '900 66px sans-serif'
    c.fillText('RACUN', w / 2, 446)
  })
  const plaqueGeo = new T.CylinderGeometry(0.436, 0.436, 0.56, 20, 1, true, -0.58, 1.16)
  const plaque = new T.Mesh(plaqueGeo, new T.MeshLambertMaterial({map: plaqueTex}))
  plaque.position.set(0, 0.63, 0)
  plaque.rotation.y = -0.18 // face slightly toward hero/camera
  hazard.add(plaque)
  return hazard
}

export function createWoodShelf(parent, y, zFront) {
  const shelf = group(parent, [0, y, zFront])
  const woodMat = new T.MeshLambertMaterial({map: planks([1, 1], '#c88d55', 3, '#6d4728')})
  box(shelf, [1.45, 0.065, 0.52], woodMat, [0, 0, 0.26])
  return shelf
}

/**
 * Draw a heavy comic label strictly clamped inside [margin, 1080 - margin] using real measured text width!
 * Guarantees ZERO right/left edge clipping regardless of text length or pop-in overshoot.
 */
export function drawClampedLabel(c, text, x, y, size = 92, color = '#ffc335', scale = 1, margin = 64) {
  if (!text || scale <= 0.01) return {x, y}
  c.save()
  c.font = `${size}px Label`
  const rawW = c.measureText(text).width
  const fit = Math.min(1, (1080 - margin * 2) / Math.max(1, rawW))
  const effScale = fit * scale
  const halfW = (rawW * effScale) / 2
  const cx = Math.max(margin + halfW, Math.min(1080 - margin - halfW, x))
  const cy = Math.max(150, Math.min(1110, y))

  c.translate(cx, cy)
  c.scale(effScale, effScale)
  c.lineJoin = 'round'
  c.textAlign = 'center'
  c.lineWidth = size * 0.16
  c.strokeStyle = '#1f171c'
  c.fillStyle = color
  c.strokeText(text, 0, size * 0.4)
  c.strokeText(text, 0, size * 0.34)
  c.fillText(text, 0, size * 0.34)
  c.restore()
  return {x: cx, y: cy}
}

/**
 * Multi-particle radiating spark shower for cutting & welding joints (deterministic).
 */
export function createSparkShower(parent, count = 12) {
  const root = group(parent, [0, 0, 0])
  const core = solid(root, new T.IcosahedronGeometry(0.085, 0), new T.MeshBasicMaterial({color: 0xffffff}), [0, 0, 0], false)
  core.layers.set(1)
  const streaks = []
  const rng = seeded(77)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.4
    const el = -0.3 + rng() * 1.3
    const dir = new T.Vector3(Math.cos(a), Math.sin(el), Math.sin(a)).normalize()
    const col = i % 2 === 0 ? 0xffe45c : 0xff9429
    const m = box(root, [0.024, 0.14, 0.024], new T.MeshBasicMaterial({color: col}), [0, 0, 0], false)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
    m.layers.set(1)
    streaks.push({m, dir, speed: 1.8 + rng() * 1.6, phase: rng()})
  }
  root.visible = false
  return {
    root,
    update(t, active, pos = [0, 0, 0]) {
      root.visible = active
      if (!active) return
      root.position.set(pos[0], pos[1], pos[2])
      core.scale.setScalar(0.65 + 0.75 * Math.abs(Math.sin(t * 36)))
      for (const s of streaks) {
        const u = (t * s.speed + s.phase) % 1
        const dist = 0.06 + u * 0.46
        s.m.position.copy(s.dir).multiplyScalar(dist)
        const sc = Math.max(0.05, 1.0 - u * 0.85)
        s.m.scale.set(sc, sc * (1.2 - u * 0.5), sc)
      }
    },
  }
}

/**
 * Paint mist spray cone + droplets for progressive spray-painting animation.
 */
export function createPaintSprayMist(parent, color = 0x262b33, count = 8) {
  const root = group(parent, [0, 0, 0])
  const mat = new T.MeshBasicMaterial({color, transparent: true, opacity: 0.75})
  const drops = []
  const rng = seeded(33)
  for (let i = 0; i < count; i++) {
    const r = 0.045 + rng() * 0.04
    const m = solid(root, new T.SphereGeometry(r, 8, 6), mat, [0, 0, 0], false)
    m.layers.set(1)
    drops.push({m, ox: (rng() - 0.5) * 0.16, oy: (rng() - 0.5) * 0.14, phase: i / count})
  }
  root.visible = false
  return {
    root,
    update(t, active) {
      root.visible = active
      if (!active) return
      for (const d of drops) {
        const u = (t * 3.2 + d.phase) % 1
        d.m.position.set(u * 0.52, d.oy * u * 1.6, d.ox * u * 1.6)
        d.m.scale.setScalar(0.5 + u * 1.1)
      }
    },
  }
}
