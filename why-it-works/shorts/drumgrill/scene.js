import * as T from 'three'
import {group, box, rod, rounded, solid, outline, lights, aim, projected, label, pop, arrow, canvasTex, seeded, contact} from './ink.js'
import {grass, planks, dirt, paving, metal} from './paint.js'
import {person} from './person.js'
import {keys, linear, ease, ramp, mix, pulse, spring} from './timing.js'

// Drum Pemanggang — built on the exact why-it-works-shorts engine:
// screen-space MSAA ink pass, 2-bone analytical IK person(), painted textures,
// word-synced keys()/spring(), dynamic aim() shadow box, projected() labels & live inset() cutaway!

const R = 0.56          // drum radius (meters, real-world ~112cm tall barrel on legs)
const LEN = 1.65        // drum length
const LEG_H = 0.62      // leg lift height

function makeLabelTex(bg, border, line1, line2) {
  return canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.strokeStyle = border
    c.lineWidth = 22
    c.strokeRect(24, 24, w - 48, h - 48)
    // hazard triangle
    c.fillStyle = '#f5c542'
    c.beginPath()
    c.moveTo(w / 2, 110)
    c.lineTo(w / 2 - 96, 285)
    c.lineTo(w / 2 + 96, 285)
    c.closePath()
    c.fill()
    c.strokeStyle = '#1d2030'
    c.lineWidth = 14
    c.stroke()
    c.fillStyle = '#1d2030'
    c.font = 'bold 92px sans-serif'
    c.textAlign = 'center'
    c.fillText('!', w / 2, 260)
    c.font = 'bold 64px sans-serif'
    c.fillText(line1, w / 2, 372)
    c.font = 'bold 58px sans-serif'
    c.fillText(line2, w / 2, 446)
  })
}

function makeGaugeFace() {
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#f6f3ec'
    c.beginPath(); c.arc(w / 2, h / 2, 120, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#1d2030'; c.lineWidth = 10; c.stroke()
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5
      c.strokeStyle = i >= 7 ? '#d94832' : i <= 2 ? '#3f8fd4' : '#1d2030'
      c.lineWidth = i % 2 === 0 ? 7 : 4
      c.beginPath()
      c.moveTo(w / 2 + Math.cos(a) * 84, h / 2 + Math.sin(a) * 84)
      c.lineTo(w / 2 + Math.cos(a) * 106, h / 2 + Math.sin(a) * 106)
      c.stroke()
    }
    c.fillStyle = '#1d2030'; c.font = 'bold 28px sans-serif'; c.textAlign = 'center'
    c.fillText('°C', w / 2, h / 2 + 68)
  })
}

export function build(world, story) {
  const {cue, cueEnd} = story
  const end = story.seconds

  // ---- word-synced beats from READ_THIS.txt ----
  const tPaint   = cue('hitam')
  const tBounce  = cue('memantul')
  const tCut     = cue('membelahnya')
  const tLid     = cue('tutupnya', 1)
  const tLift    = cue('diangkat')
  const tDrop    = cue('jatuh')
  const tHinge   = cue('engselnya')
  const tCoal    = cue('arang', 1)
  const tBurn    = cue('terbakar')
  const tWeld1   = cue('mengelas', 1)
  const tLegs    = cue('kakinya')
  const tGlow    = cue('membara')
  const tBlister = cue('melepuh')
  const tWood    = cue('kayu')
  const tHandle  = cue('pegangannya')
  const tChoke   = cue('tercekik')
  const tAshCan  = cue('menggantung')
  const tAshLab  = cue('abu', 1)
  const tClose   = cue('dirapatkan')
  const tAir     = cue('udara')
  const tVent    = cue('ventilasinya')
  const tBurnt   = cue('gosong')
  const tWeld2   = cue('mengelas', 2)
  const tGrate   = cue('jeruji', 2)
  const tHeavy   = cue('berat')
  const tFriends = cue('teman')
  const tAxle    = cue('poros')
  const tWheel   = cue('roda')
  const tPlate   = cue('piring')
  const tBoard   = cue('papan')
  const tShelf   = cue('raknya')
  const tRib     = cue('iga')
  const tDrill   = cue('mengebor')
  const tCoil    = cue('kumparan')
  const tNeedle  = cue('jarum')
  const tHot     = cue('panas', 3)
  const tCold    = cue('dingin')
  const tTherm   = cue('termometernya')
  const tWarn    = cue('peringatan')
  const tGalv    = cue('galvanis')

  // Look tuned to why-it-works-shorts MSAA screen-space ink
  const look = {ink: 3.1, inkColor: '#1d2030', toon: true, normalEdge: 0.28, depthEdge: 0.012}
  const sun = lights(world, 6)
  world.add(sun.target)
  world.background = new T.Color('#8ec8ea')

  // =========================================================
  // Backyard world (painted grass, fence, house, bushes, patio)
  // =========================================================
  const lawn = box(world, [42, 0.2, 42], new T.MeshLambertMaterial({map: grass([14, 14], '#78bd57')}), [0, -0.1, 0], false)
  lawn.receiveShadow = true

  // Dirt patch under grill that scorches when hot coals hit grass
  const scorchMat = new T.MeshLambertMaterial({map: dirt([2, 2], '#5f4331'), transparent: true, opacity: 0.0})
  const scorch = solid(world, new T.CircleGeometry(1.45, 28), scorchMat, [0, 0.004, 0], false)
  scorch.rotation.x = -Math.PI / 2

  // Wooden fence behind yard (z = -4.2)
  const fenceTex = planks([1, 1], '#c1844f', 5, '#5a3a26')
  const fenceMat = new T.MeshLambertMaterial({map: fenceTex})
  for (let i = -9; i <= 9; i++) {
    const slat = box(world, [0.9, 2.35, 0.09], fenceMat, [i * 0.94, 1.175, -4.2], 0x4b3222)
    slat.layers.set(0)
  }
  box(world, [19, 0.14, 0.14], 0x9b663a, [0, 0.55, -4.12], false)
  box(world, [19, 0.14, 0.14], 0x9b663a, [0, 1.95, -4.12], false)

  // House corner + window backdrop (gives strong scale & warmth)
  const house = group(world, [-4.8, 0, -6.2])
  box(house, [6.4, 4.4, 3.2], 0xe8d9be, [0, 2.2, 0])
  box(house, [6.8, 0.5, 3.6], 0xb85845, [0, 4.55, 0])
  box(house, [1.5, 1.35, 0.12], 0x5ea1c9, [1.2, 2.7, 1.62])
  box(house, [1.65, 0.12, 0.2], 0xf4eee2, [1.2, 2.0, 1.66])
  // Bushes
  const rng = seeded(19)
  for (const [bx, bz, s] of [[3.2, -3.5, 1.0], [4.1, -3.6, 0.78], [-2.9, -3.55, 0.88], [5.8, -3.4, 1.15]]) {
    const bush = group(world, [bx, 0, bz])
    for (let k = 0; k < 4; k++) {
      const m = solid(bush, new T.IcosahedronGeometry(0.42 * s * (0.8 + rng() * 0.35), 1), k % 2 ? 0x5b9444 : 0x6ba650, [(rng() - 0.5) * 0.55, 0.32 * s + rng() * 0.18, (rng() - 0.5) * 0.25], false)
      outline(m, 1.6)
    }
  }
  // Stepping stone path on left side (front depth landmark)
  const stones = new T.MeshLambertMaterial({map: paving([2, 2], '#d1bfa4', '#8f7b62')})
  for (let i = 0; i < 4; i++) {
    box(world, [1.25, 0.06, 0.9], stones, [-3.4 + (i % 2) * 0.15, 0.03, 2.4 - i * 1.15], false)
  }

  // String lights across yard posts
  for (const px of [-4.5, 4.5]) {
    rod(world, [px, 0, -3.95], [px, 3.1, -3.95], 0.055, 0x5d4433)
  }
  const cablePts = []
  for (let i = 0; i <= 14; i++) {
    const u = i / 14
    cablePts.push(new T.Vector3(mix(-4.5, 4.5, u), 3.05 - Math.sin(u * Math.PI) * 0.48, -3.95))
  }
  const cableGeo = new T.TubeGeometry(new T.CatmullRomCurve3(cablePts), 24, 0.015, 6, false)
  const cable = solid(world, cableGeo, 0x2a2f3a, [0, 0, 0], false)
  cable.layers.set(1)
  for (let i = 1; i < 14; i += 2) {
    const p = cablePts[i]
    const bulb = solid(world, new T.SphereGeometry(0.065, 10, 8), new T.MeshBasicMaterial({color: 0xffe49c}), [p.x, p.y - 0.07, p.z], false)
    bulb.layers.set(1)
  }

  // Clouds
  const clouds = []
  for (const [cx, cy, cz, cs] of [[-4, 5.4, -11, 1.1], [3.5, 6.2, -13, 1.3], [0.2, 5.8, -12, 0.85]]) {
    const cg = group(world, [cx, cy, cz])
    for (let k = 0; k < 3; k++) {
      const m = solid(cg, new T.SphereGeometry(0.8 * cs, 14, 10), new T.MeshBasicMaterial({color: 0xffffff}), [(k - 1) * 0.75 * cs, k === 1 ? 0.25 * cs : 0, 0], false)
      m.scale.set(1.2, 0.65, 0.7)
      m.layers.set(1)
    }
    clouds.push({cg, x0: cx})
  }

  // =========================================================
  // Hero Steel Drum Grill (real jointed parts & hinges!)
  // =========================================================
  const grill = group(world, [0, 0, 0])
  const grillShadow = contact(world, 1.15, [0, 0, 0], 0.26)
  const drumMat = new T.MeshLambertMaterial({color: 0x7b8896, side: T.DoubleSide})
  const lidMat  = new T.MeshLambertMaterial({color: 0x7b8896, side: T.DoubleSide})
  const body = group(grill, [0, R, 0])

  // Bottom half-cylinder barrel
  const halfGeo = new T.CylinderGeometry(R, R, LEN, 28, 1, false, 0, Math.PI)
  halfGeo.rotateZ(Math.PI / 2)
  halfGeo.rotateX(Math.PI / 2)
  const bottomShell = solid(body, halfGeo, drumMat, [0, 0, 0], false)
  // End caps (bottom half discs)
  const capGeo = new T.CircleGeometry(R, 28, Math.PI, Math.PI)
  const capL = solid(body, capGeo, drumMat, [-LEN / 2, 0, 0], false); capL.rotation.y = -Math.PI / 2
  const capR = solid(body, capGeo, drumMat, [ LEN / 2, 0, 0], false); capR.rotation.y =  Math.PI / 2

  // Cut rim bars (crisp visual edge where drum was split lengthwise)
  for (const rz of [-R, R]) {
    box(body, [LEN + 0.02, 0.035, 0.035], 0xcfd7e0, [0, 0, rz], 0x1d2030)
  }

  // Hinged top lid (pivots EXACTLY around rear seam z = -R!)
  const lidPivot = group(body, [0, 0, -R])
  const lidGeo = new T.CylinderGeometry(R, R, LEN, 28, 1, false, 0, Math.PI)
  lidGeo.rotateZ(Math.PI / 2)
  lidGeo.rotateX(-Math.PI / 2)
  const lidShell = solid(lidPivot, lidGeo, lidMat, [0, 0, R], false)
  const lcapGeo = new T.CircleGeometry(R, 28, 0, Math.PI)
  const lcapL = solid(lidPivot, lcapGeo, lidMat, [-LEN / 2, 0, R], false); lcapL.rotation.y = -Math.PI / 2
  const lcapR = solid(lidPivot, lcapGeo, lidMat, [ LEN / 2, 0, R], false); lcapR.rotation.y =  Math.PI / 2

  // Rear hinges (2 folding plates)
  const hinges = group(body, [0, 0, -R - 0.03])
  const hingeEls = []
  for (const hx of [-0.46, 0.46]) {
    const h = group(hinges, [hx, 0, 0])
    box(h, [0.16, 0.2, 0.035], 0xd4dbe4, [0, 0, 0])
    rod(h, [-0.09, 0, 0.02], [0.09, 0, 0.02], 0.024, 0x9aa3ad)
    hingeEls.push(h)
  }

  // 4 steel pipe legs
  const legs = group(grill, [0, 0, 0])
  const legEls = []
  for (const [lx, lz] of [[-0.64, -0.34], [-0.64, 0.34], [0.64, -0.34], [0.64, 0.34]]) {
    const lg = rod(legs, [lx, 0, lz], [lx, LEG_H + 0.14, lz], 0.042, 0x56606d)
    legEls.push(lg)
  }

  // Cool wooden lid handle (front of lid)
  const handle = group(lidPivot, [0, 0.07, R * 2 + 0.09])
  rod(handle, [-0.28, -0.05, -0.09], [-0.28, 0.02, 0.04], 0.022, 0xb8c0ca)
  rod(handle, [ 0.28, -0.05, -0.09], [ 0.28, 0.02, 0.04], 0.022, 0xb8c0ca)
  const woodGrip = solid(handle, new T.CylinderGeometry(0.048, 0.048, 0.72, 16), new T.MeshLambertMaterial({map: planks([1, 1], '#c88d55', 2, '#6d4728')}), [0, 0.03, 0.05], false)
  woodGrip.rotation.z = Math.PI / 2
  outline(woodGrip, 2.0)

  // Glowing coals + ash bed + suspended ash bucket
  const coals = group(body, [0, -0.28, 0])
  const coalMeshes = []
  const cRng = seeded(55)
  for (let i = 0; i < 24; i++) {
    const col = i % 3 === 0 ? 0xff702b : i % 3 === 1 ? 0xd94825 : 0x454952
    const cm = new T.MeshLambertMaterial({color: col})
    const m = solid(coals, new T.DodecahedronGeometry(0.095 + cRng() * 0.04, 0), cm, [(cRng() - 0.5) * 1.25, cRng() * 0.11, (cRng() - 0.5) * 0.62], false)
    coalMeshes.push({m, mat: cm, base: col})
  }

  const ashBucket = group(body, [0, -R - 0.18, 0])
  solid(ashBucket, new T.CylinderGeometry(0.26, 0.2, 0.28, 18), 0x8f98a3, [0, 0, 0], false)
  rod(ashBucket, [-0.23, 0.14, 0], [-0.23, 0.26, 0], 0.015, 0x3b424c, false)
  rod(ashBucket, [ 0.23, 0.14, 0], [ 0.23, 0.26, 0], 0.015, 0x3b424c, false)
  // Falling ash particles
  const ashPuffs = []
  for (let i = 0; i < 8; i++) {
    const p = solid(body, new T.SphereGeometry(0.032, 8, 6), 0x9aa0a8, [(i - 3.5) * 0.045, -0.5, 0], false)
    p.layers.set(1)
    ashPuffs.push(p)
  }

  // Stylized flame cluster (clean layered toon cones)
  const flames = group(body, [0, -0.14, 0])
  const flameEls = []
  for (let i = 0; i < 9; i++) {
    const fg = group(flames, [(i - 4) * 0.16, 0, (i % 2 ? -1 : 1) * 0.12])
    const outer = solid(fg, new T.ConeGeometry(0.11 + (i % 3) * 0.02, 0.42 + (i % 2) * 0.1, 7), new T.MeshBasicMaterial({color: 0xff6b26}), [0, 0.21, 0], false)
    const inner = solid(fg, new T.ConeGeometry(0.06, 0.25, 7), new T.MeshBasicMaterial({color: 0xffd147}), [0, 0.14, 0.01], false)
    outer.layers.set(1); inner.layers.set(1)
    flameEls.push({fg, phase: i * 1.1})
  }
  // Grass fire ring (before legs are welded)
  const grassFire = group(world, [0, 0.02, 0])
  const gFlameEls = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const c = solid(grassFire, new T.ConeGeometry(0.1, 0.34, 6), new T.MeshBasicMaterial({color: i % 2 ? 0xff7026 : 0xffbb33}), [Math.cos(a) * 0.85, 0.16, Math.sin(a) * 0.6], false)
    c.layers.set(1)
    gFlameEls.push({c, phase: i * 0.8})
  }

  // Rotating damper vents (bottom right side & top lid)
  function makeVent() {
    const vg = group(world, [0, 0, 0])
    const ring = solid(vg, new T.CylinderGeometry(0.16, 0.16, 0.04, 18), 0xcfd7e0, [0, 0, 0], false)
    ring.rotation.x = Math.PI / 2
    const disc = group(vg, [0, 0, 0.02])
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      box(disc, [0.06, 0.09, 0.03], 0x252a34, [Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0], false)
    }
    return {vg, disc}
  }
  const ventBot = makeVent()
  body.add(ventBot.vg); ventBot.vg.position.set(LEN / 2 + 0.02, -0.18, 0.08); ventBot.vg.rotation.y = Math.PI / 2
  const ventTop = makeVent()
  lidPivot.add(ventTop.vg); ventTop.vg.position.set(0.45, 0.44, R + 0.25); ventTop.vg.rotation.x = -0.7

  // Internal grate rods + ribs
  const grate = group(body, [0, -0.02, 0])
  const rodEls = []
  for (let i = -4; i <= 4; i++) {
    const r = rod(grate, [-LEN / 2 + 0.06, 0, i * 0.095], [LEN / 2 - 0.06, 0, i * 0.095], 0.014, 0xd8dfe6, false)
    r.layers.set(1)
    rodEls.push(r)
  }

  // Steaks on grate + hero bouncing steak
  function makeSteak(col = 0xb54b38) {
    const sg = group(world, [0, 0, 0])
    const mat = new T.MeshLambertMaterial({color: col})
    const m = solid(sg, new T.CylinderGeometry(0.16, 0.17, 0.06, 14), mat, [0, 0, 0], false)
    m.scale.set(1.25, 1, 0.78)
    outline(m, 1.8)
    solid(sg, new T.CylinderGeometry(0.03, 0.03, 0.065, 8), 0xf3eee4, [-0.06, 0.005, 0], false)
    return {sg, mat}
  }
  const heroSteak = makeSteak(0xb54b38)
  const grateSteaks = []
  for (const [sx, sz] of [[-0.42, 0.05], [0.05, -0.08], [0.46, 0.06]]) {
    const s = makeSteak(0x7c3e26)
    grate.add(s.sg); s.sg.position.set(sx, 0.05, sz); s.sg.scale.setScalar(0.85)
    grateSteaks.push(s.sg)
  }

  // Wheels + axle (on right legs x = +0.64)
  const wheels = group(grill, [0, 0, 0])
  rod(wheels, [0.64, 0.24, -0.46], [0.64, 0.24, 0.46], 0.028, 0x9aa3ad)
  const wheelSpinners = []
  for (const wz of [-0.46, 0.46]) {
    const wp = group(wheels, [0.64, 0.24, wz])
    solid(wp, new T.TorusGeometry(0.19, 0.055, 10, 22), 0x2c3038, [0, 0, 0], false)
    const hub = solid(wp, new T.CylinderGeometry(0.13, 0.13, 0.065, 14), 0xc94230, [0, 0, 0], false)
    hub.rotation.x = Math.PI / 2
    box(wp, [0.22, 0.03, 0.08], 0x2c3038, [0, 0, 0], false)
    wheelSpinners.push(wp)
  }

  // Front wooden shelf + resting plate
  const shelf = group(body, [0, -0.03, R + 0.02])
  box(shelf, [1.45, 0.065, 0.52], new T.MeshLambertMaterial({map: planks([1, 1], '#c88d55', 3, '#6d4728')}), [0, 0, 0.26])
  const plate = group(world, [0, 0, 0])
  solid(plate, new T.CylinderGeometry(0.22, 0.15, 0.035, 18), 0xf6f3ee, [0, 0.015, 0], false)
  const plateSteak = makeSteak(0xa84331); plate.add(plateSteak.sg); plateSteak.sg.position.set(0, 0.055, 0); plateSteak.sg.scale.setScalar(0.85)
  const shelfPlate = plate.clone()
  shelf.add(shelfPlate); shelfPlate.position.set(-0.28, 0.035, 0.28)

  // Lid thermometer dial
  const therm = group(lidPivot, [0.0, 0.36, R + 0.34])
  therm.rotation.x = -0.62
  const dialBody = solid(therm, new T.CylinderGeometry(0.16, 0.16, 0.06, 20), 0xd8dfe6, [0, 0, 0], false)
  dialBody.rotation.x = Math.PI / 2
  const face = solid(therm, new T.CircleGeometry(0.14, 20), new T.MeshBasicMaterial({map: makeGaugeFace()}), [0, 0, 0.034], false)
  face.layers.set(1)
  const needlePivot = group(therm, [0, 0, 0.042])
  box(needlePivot, [0.018, 0.1, 0.008], new T.MeshBasicMaterial({color: 0xd93829}), [0, 0.04, 0], false)

  // Chemical hazard drum (warning finale)
  const hazard = group(world, [0.9, 0, 0.15])
  const hazMat = new T.MeshLambertMaterial({map: makeLabelTex('#f2c43d', '#1d2030', 'KIMIA', 'RACUN')})
  solid(hazard, new T.CylinderGeometry(0.42, 0.42, 1.25, 24), [hazMat, 0xe0b231, 0x333742], [0, 0.625, 0], false)
  for (const ry of [0.35, 0.9]) {
    const rib = solid(hazard, new T.TorusGeometry(0.425, 0.024, 8, 24), 0xc99c22, [0, ry, 0], false)
    rib.rotation.x = Math.PI / 2
  }
  const hazardShadow = contact(world, 0.72, [0.9, 0, 0.15], 0.28)
  const toxPuffs = []
  for (let i = 0; i < 6; i++) {
    const p = solid(hazard, new T.IcosahedronGeometry(0.14 + i * 0.02, 1), new T.MeshBasicMaterial({color: 0x76c949}), [0, 1.35 + i * 0.24, 0], false)
    p.layers.set(1)
    toxPuffs.push(p)
  }

  // Secondary inset stage: oversized spinning bimetal coil for thermometer cutaway!
  const coilCam = new T.PerspectiveCamera(36, 630 / 540, 0.1, 50)
  const coilBox = group(world, [0, 18, 0])
  box(coilBox, [3.2, 2.8, 0.2], 0x2f3c4e, [0, 0, -0.5], false)
  const coilPts = []
  for (let i = 0; i <= 70; i++) {
    const a = i * 0.28
    const r = 0.08 + i * 0.011
    coilPts.push(new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0))
  }
  const coilGeo = new T.TubeGeometry(new T.CatmullRomCurve3(coilPts), 64, 0.036, 8, false)
  const coilPivot = group(coilBox, [0, 0, 0])
  solid(coilPivot, coilGeo, 0xff9b3b, [0, 0, 0], false)
  const insetNeedle = group(coilBox, [0, 0, 0.12])
  box(insetNeedle, [0.06, 0.85, 0.04], 0xe84d3b, [0, 0.35, 0], false)

  // Cartoon smoke puffs
  const smoke = []
  for (let i = 0; i < 6; i++) {
    const p = solid(world, new T.SphereGeometry(0.18 + i * 0.035, 10, 8), new T.MeshBasicMaterial({color: 0xf4f2ee}), [0, 0, 0], false)
    p.layers.set(1)
    smoke.push(p)
  }

  // =========================================================
  // REAL 2-BONE IK CHARACTERS (person.js)
  // =========================================================
  const hero = person(world, {shirt: '#d94d3b', pants: '#355c96', hair: '#5a3d2b', skin: '#f1c8a0', look: 'open'})
  const heroShadow = contact(world, 0.42, [0, 0, 0], 0.24)
  const buddy1 = person(world, {shirt: '#3f8c66', pants: '#4f5663', hair: '#2c2623', skin: '#e8b992'})
  const buddy2 = person(world, {shirt: '#d49a3a', pants: '#465266', hair: '#734a31', skin: '#f1c8a0'})

  // Hand tools (parented cleanly to hero's IK wrist objects!)
  const torch = group(hero.hand('R'), [0, 0.12, 0])
  rod(torch, [0, -0.05, 0], [0, 0.14, 0], 0.025, 0x3f4754)
  rod(torch, [0, 0.14, 0], [0.1, 0.2, 0], 0.018, 0xd8a845)
  const sparkBall = solid(torch, new T.IcosahedronGeometry(0.08, 0), new T.MeshBasicMaterial({color: 0xffe45c}), [0.13, 0.22, 0], false)
  sparkBall.layers.set(1)

  const drill = group(hero.hand('R'), [0, 0.08, 0])
  box(drill, [0.14, 0.18, 0.09], 0x2c6db5, [0.02, 0.04, 0])
  rod(drill, [0.09, 0.08, 0], [0.24, 0.08, 0], 0.014, 0xd5dce4)

  // Sound list (respects noisy SFX cap: max 6 whoosh/sweep spaced >=3s apart!)
  const sounds = [
    [tPaint, 'pop', 0.16],
    [tBounce, 'boing', 0.24],
    [tCut, 'whoosh', 0.14],
    [tLid, 'pop', 0.2],
    [tDrop, 'thud', 0.3],
    [tHinge, 'click', 0.26],
    [tBurn, 'pop', 0.22],
    [tWeld1, 'buzz', 0.16],
    [tLegs, 'click', 0.24],
    [tBlister, 'boing', 0.26],
    [tHandle, 'pop', 0.2],
    [tChoke, 'thud', 0.2],
    [tAshCan, 'click', 0.26],
    [tVent, 'whoosh', 0.12],
    [tBurnt, 'thud', 0.25],
    [tWeld2, 'buzz', 0.16],
    [tGrate, 'click', 0.25],
    [tHeavy, 'thud', 0.22],
    [tWheel, 'whoosh', 0.14],
    [tShelf, 'pop', 0.22],
    [tDrill, 'buzz', 0.18],
    [tCoil, 'whoosh', 0.12],
    [tTherm, 'ding', 0.2],
    [tWarn, 'thud', 0.32],
    [tGalv, 'chime', 0.2],
  ]

  // Helper to show hero walking smoothly (legs swing opposite travel direction!)
  function walkCycle(t, speed = 5.5, baseX = 0, baseZ = 0, yaw = 0) {
    const s = Math.sin(t * speed)
    const dirX = Math.cos(yaw), dirZ = -Math.sin(yaw)
    const sideX = Math.sin(yaw), sideZ = Math.cos(yaw)
    return {
      feet: {
        L: [baseX + dirX * s * 0.26 - sideX * 0.11, Math.max(0.08, 0.08 + Math.max(0, s) * 0.12), baseZ + dirZ * s * 0.26 - sideZ * 0.11],
        R: [baseX - dirX * s * 0.26 + sideX * 0.11, Math.max(0.08, 0.08 + Math.max(0, -s) * 0.12), baseZ - dirZ * s * 0.26 + sideZ * 0.11],
      },
    }
  }

  return {
    look,
    sounds,
    music: 'pad',
    pose(t, camera) {
      // Clouds drift gently across entire short
      for (const c of clouds) c.cg.position.x = c.x0 + Math.sin(t * 0.12) * 1.1

      // Default resets
      grill.visible = true; grillShadow.visible = true
      hazard.visible = false; hazardShadow.visible = false
      hero.root.visible = true; heroShadow.visible = true
      buddy1.root.visible = false; buddy2.root.visible = false
      torch.visible = false; sparkBall.visible = false; drill.visible = false
      plate.visible = false; heroSteak.sg.visible = false
      grassFire.visible = false; flames.visible = false
      drumMat.transparent = false; drumMat.opacity = 1; lidMat.transparent = false; lidMat.opacity = 1
      drumMat.color.setHex(t < tPaint ? 0x7b8896 : 0x2e333c)
      lidMat.color.setHex(t < tPaint ? 0x7b8896 : 0x2e333c)

      // Progressive drum assembly driven by spoken words!
      const legLift = t >= tWeld1 ? ease(t, tWeld1, tLegs) : 0
      grill.position.set(0, 0, 0)
      body.position.y = R + legLift * LEG_H
      hinges.visible = t >= tHinge - 0.5
      hinges.scale.setScalar(t >= tHinge - 0.5 ? Math.max(0.01, spring(t, tHinge - 0.5, 0.45)) : 0.01)
      legs.visible = t >= tWeld1
      legs.scale.set(1, t >= tWeld1 ? Math.max(0.01, spring(t, tWeld1, 0.5)) : 0.01, 1)
      handle.visible = t >= tWood
      handle.scale.setScalar(t >= tWood ? Math.max(0.01, spring(t, tWood, 0.4)) : 0.01)
      coals.visible = t >= tCoal
      ashBucket.visible = t >= tAshCan - 0.3
      ashBucket.scale.setScalar(t >= tAshCan - 0.3 ? Math.max(0.01, spring(t, tAshCan - 0.3, 0.45)) : 0.01)
      ventBot.vg.visible = t >= tVent - 0.8
      ventTop.vg.visible = t >= tVent - 0.8
      grate.visible = t >= tWeld2
      grateSteaks.forEach((s) => (s.visible = t >= tGrate))
      wheels.visible = t >= tAxle
      shelf.visible = t >= tBoard
      shelfPlate.visible = t >= tShelf - 0.1
      therm.visible = t >= tDrill + 0.4
      scorchMat.opacity = t >= tBurn ? ease(t, tBurn, tBurn + 0.5) * 0.9 : 0

      // Smooth lid angle timeline
      let lidAng = 0
      if (t >= tCut && t < tLift) lidAng = -ease(t, tCut, tLid) * 1.45
      else if (t >= tLift && t < tDrop) lidAng = -1.45 + Math.sin(t * 4) * 0.06
      else if (t >= tDrop && t < tHinge - 0.3) lidAng = mix(-1.45, -2.25, ease(t, tDrop, tDrop + 0.45))
      else if (t >= tHinge - 0.3 && t < tGlow) lidAng = -1.52
      else if (t >= tGlow && t < tWood) lidAng = -0.15
      else if (t >= tWood && t < tClose) lidAng = -1.5
      else if (t >= tClose && t < tBurnt) lidAng = -0.02
      else if (t >= tBurnt && t < tRib) lidAng = -1.55
      else if (t >= tRib) lidAng = -0.02
      lidPivot.rotation.x = lidAng

      // Hot lid glow during handle burn beat
      if (t >= tGlow && t < tWood) {
        const hp = 0.5 + 0.5 * Math.sin(t * 10)
        lidMat.color.lerp(new T.Color(0xc93b24), 0.72 + hp * 0.18)
      }

      // Flames & smoke motion (always alive when lit)
      const fireOn = t >= tCoal && t < tWarn
      flames.visible = fireOn
      if (fireOn) {
        const dim = t >= tClose && t < tAir ? 0.25 : 1.0
        for (const f of flameEls) {
          f.fg.scale.set(dim * (0.9 + 0.2 * Math.sin(t * 14 + f.phase)), dim * (0.75 + 0.38 * Math.sin(t * 18 + f.phase * 1.3)), dim)
        }
      }
      grassFire.visible = t >= tBurn - 0.2 && t < tLegs
      if (grassFire.visible) {
        for (const g of gFlameEls) g.c.scale.set(1, 0.75 + 0.4 * Math.sin(t * 16 + g.phase), 1)
      }
      smoke.forEach((p, i) => {
        p.visible = fireOn && !(t >= tClose && t < tAir)
        const u = ((t * 0.45 + i / smoke.length) % 1)
        p.position.set(Math.sin(t * 1.6 + i) * 0.22, body.position.y + 0.5 + u * 2.2, -0.05)
        p.scale.setScalar((0.55 + u * 0.9) * (1 - u * 0.35))
      })
      ashPuffs.forEach((p, i) => {
        p.visible = t >= tAshCan - 0.2 && t < tClose
        const u = ((t * 1.4 + i / ashPuffs.length) % 1)
        p.position.set((i - 3.5) * 0.045, -0.45 - u * 0.38, 0)
      })
      // Damper disc spin
      if (ventBot.vg.visible) {
        const openA = t >= tHot ? (t < tCold ? 0.0 : 1.4) : t * 1.2
        ventBot.disc.rotation.z = openA
        ventTop.disc.rotation.z = -openA
      }
      // Thermometer needle & inset coil
      const tempVal = t >= tCold ? 0.28 : t >= tHot ? 0.88 : 0.55 + 0.25 * Math.sin(t * 2.2)
      needlePivot.rotation.z = -(tempVal - 0.5) * 4.0
      coilPivot.rotation.z = (tempVal - 0.5) * 1.4
      insetNeedle.rotation.z = -(tempVal - 0.5) * 4.0
      coilCam.position.set(0, 18, 3.1)
      coilCam.lookAt(0, 18, 0)

      // Wheel roll distance during heavy->wheel beat
      if (t >= tWheel - 0.1 && t < tPlate) {
        const shift = ease(t, tWheel, tPlate - 0.3) * 1.9
        grill.position.x = shift
        grillShadow.position.x = shift
        for (const wp of wheelSpinners) wp.rotation.z = -shift / 0.19
      }

      // ---- Character blocking + 2-bone IK hands + Camera choreography ----
      let cam = [2.6, 2.2, 5.2, 0, 0.9, 0], fov = 38, focus = [0, 0.9, 0], span = 3.5

      if (t < tLift) {
        // BEAT 1: Throw steak -> bounces off closed drum -> split lengthwise!
        hero.set({
          pelvis: [-1.45, 0.95, 0.7], yaw: -0.35, lean: 0.12 + pulse(t, tBounce - 0.2, tBounce + 0.2) * 0.2,
          head: [0, 0.15, 0],
          hands: {
            R: t < tBounce ? [-0.65, 1.2 + Math.sin(t * 4) * 0.12, 0.45] : [-0.85, 1.38, 0.65],
            L: [-1.25, 0.92, 0.92],
          },
        })
        heroShadow.position.set(-1.45, 0, 0.7)
        if (t >= tBounce - 0.65 && t < tCut) {
          heroSteak.sg.visible = true
          const p = keys(t, [[tBounce - 0.65, -0.75, 1.35, 0.35], [tBounce, 0, R * 2 + 0.08, 0.05], [tBounce + 0.45, 0.45, 1.65, 0.95], [tCut, 0.8, 0.08, 1.65]])
          heroSteak.sg.position.set(...p)
          heroSteak.sg.rotation.set(t * 6, t * 3, 0)
        }
        cam = keys(t, [
          [0, 2.9, 2.1, 5.4, -0.25, 0.8, 0.15],
          [tBounce, 1.7, 1.9, 4.4, -0.1, 0.88, 0.05],
          [tLid, 2.4, 2.4, 4.7, 0.0, 0.95, 0.0],
        ])
        fov = 39
      } else if (t < tCoal) {
        // BEAT 2: Rear 3/4 hinge shot (hero exits frame after lid drops so hinge mechanism is crystal clear!)
        hero.root.visible = t < tDrop + 0.6; heroShadow.visible = hero.root.visible
        hero.set({pelvis: [-1.2, 0.95, 0.85], yaw: -0.4, lean: 0.25, hands: {R: [-0.45, 1.25, 0.45], L: [-0.85, 1.15, 0.65]}})
        heroShadow.position.set(-1.2, 0, 0.85)
        cam = keys(t, [
          [tLift, 2.4, 2.4, 4.7, 0, 0.95, 0],
          [tDrop + 0.5, 2.3, 1.55, -3.1, 0, 0.72, -0.45],
          [tCoal, 1.85, 1.35, -2.5, 0, 0.72, -0.45],
        ])
        focus = [0, 0.7, -0.4]; span = 2.4
      } else if (t < tGlow) {
        // BEAT 3: Grass burns -> hero crouches & welds 4 legs!
        torch.visible = t >= tWeld1 - 0.1
        sparkBall.visible = t >= tWeld1 && t < tLegs + 0.2
        const crouch = t >= tWeld1 ? ease(t, tWeld1 - 0.2, tWeld1 + 0.2) : 0
        hero.set({
          pelvis: [1.35, mix(0.95, 0.68, crouch), 0.75], yaw: -2.4, lean: mix(0.05, 0.42, crouch),
          hands: {R: t >= tWeld1 ? [0.74, 0.55 + Math.sin(t * 9) * 0.08, 0.36] : [1.05, 1.65 + Math.sin(t * 14) * 0.15, 0.6], L: t >= tWeld1 ? [0.95, 0.72, 0.62] : [1.45, 1.62 + Math.cos(t * 14) * 0.15, 0.8]},
        })
        heroShadow.position.set(1.35, 0, 0.75)
        cam = keys(t, [
          [tCoal, 3.2, 1.45, 4.2, 0.35, 0.62, 0.1],
          [tWeld1, 2.8, 1.1, 3.4, 0.55, 0.68, 0.15],
          [tGlow, 3.1, 1.65, 4.3, 0.3, 0.85, 0.1],
        ])
      } else if (t < tChoke) {
        // BEAT 4: Glowing hot lid -> recoil -> wooden cool handle!
        const recoil = ease(t, tBlister, tBlister + 0.25)
        hero.set({
          pelvis: [-0.95 - recoil * 0.25, 0.95, 1.45 + recoil * 0.15], yaw: -1.1, lean: -recoil * 0.18,
          head: [0.15, -0.08, 0],
          hands: {
            R: t < tBlister ? [-0.15, 1.38, 0.65] : t < tWood ? [-0.85, 1.55 + Math.sin(t * 18) * 0.08, 1.18] : [-0.25, 1.32, 0.72],
            L: [-1.15, 1.1, 1.2],
          },
        })
        heroShadow.position.set(-0.95 - recoil * 0.25, 0, 1.45 + recoil * 0.15)
        cam = keys(t, [
          [tGlow, 1.6, 2.0, 4.1, -0.1, 1.28, 0.35],
          [tBlister, 1.2, 1.85, 3.3, -0.15, 1.32, 0.42],
          [tChoke, 1.9, 2.05, 3.9, 0.0, 1.25, 0.3],
        ])
        focus = [0, 1.2, 0.3]; span = 2.6
      } else if (t < tClose) {
        // BEAT 5: Worm's-eye under-barrel ash bucket (0% human — clean silhouette!)
        hero.root.visible = false; heroShadow.visible = false
        cam = keys(t, [
          [tChoke, 1.6, 0.42, 3.6, 0, 0.65, 0],
          [tAshCan, 1.1, 0.34, 2.9, 0, 0.55, 0],
          [tClose, 1.75, 0.52, 3.4, 0, 0.7, 0],
        ])
        focus = [0, 0.6, 0]; span = 2.5
      } else if (t < tBurnt) {
        // BEAT 6: X-Ray cutaway side view showing coals & damper vents!
        hero.root.visible = false; heroShadow.visible = false
        drumMat.transparent = true; drumMat.opacity = 0.24
        lidMat.transparent = true; lidMat.opacity = 0.24
        cam = keys(t, [
          [tClose, 3.0, 1.65, 3.1, 0, 1.15, 0],
          [tAir, 3.4, 1.95, 2.2, 0.25, 1.18, 0],
          [tBurnt, 2.8, 2.05, 3.0, 0.1, 1.22, 0],
        ])
        focus = [0, 1.1, 0]; span = 2.8
      } else if (t < tHeavy) {
        // BEAT 7: Elevated 45° macro straight onto burning coals & welded steel grate!
        hero.root.visible = t >= tWeld2; heroShadow.visible = hero.root.visible
        torch.visible = t >= tWeld2 && t < tGrate + 0.15
        sparkBall.visible = t >= tWeld2 && t < tGrate - 0.15
        hero.set({pelvis: [-1.45, 0.95, 0.85], yaw: -0.45, lean: 0.3, hands: {R: [-0.35, 1.22, 0.1], L: [-1.05, 1.15, 0.65]}})
        heroShadow.position.set(-1.45, 0, 0.85)
        if (t < tWeld2) {
          heroSteak.sg.visible = true
          const sy = mix(2.4, body.position.y - 0.16, ease(t, tBurnt - 0.5, tBurnt + 0.3))
          heroSteak.sg.position.set(0.05, sy, 0.0)
          heroSteak.mat.color.lerp(new T.Color(0x211d1c), ease(t, tBurnt, tBurnt + 0.5))
        }
        cam = keys(t, [
          [tBurnt, 1.1, 3.4, 2.9, 0, 1.12, 0],
          [tGrate, 1.5, 3.6, 3.4, 0, 1.18, 0.05],
        ])
        focus = [0, 1.15, 0]; span = 2.6
      } else if (t < tPlate) {
        // BEAT 8: Side tracking shot — buddies push, then wheels roll grill across yard!
        const pushing = t < tWheel
        const shift = GrillShift(t)
        hero.set({
          pelvis: [-1.18 + shift, 0.95, 0.45], yaw: 0.0, lean: 0.35,
          hands: {R: [-0.7 + shift, 1.1, 0.2], L: [-0.7 + shift, 1.1, 0.48]},
          ...(pushing ? {} : walkCycle(t, 6.2, -1.18 + shift, 0.45, 0)),
        })
        heroShadow.position.set(-1.18 + shift, 0, 0.45)
        if (t >= tFriends - 0.4 && t < tAxle) {
          buddy1.root.visible = true; buddy2.root.visible = true
          buddy1.set({pelvis: [-1.72, 0.95, 0.1], yaw: 0.0, lean: 0.38, hands: {R: [-1.2, 1.12, -0.05], L: [-1.2, 1.12, 0.22]}})
          buddy2.set({pelvis: [-1.68, 0.95, 0.85], yaw: 0.0, lean: 0.34, hands: {R: [-1.15, 1.1, 0.72], L: [-1.15, 1.1, 0.98]}})
        }
        cam = [0.25 + shift * 0.9, 1.95, 6.2, 0.1 + shift * 0.9, 1.0, 0.0]
        fov = 40; focus = [shift, 0.95, 0]; span = 4.8
      } else if (t < tRib) {
        // BEAT 9: Front-left close-up approaching & setting plate flat onto wooden shelf!
        const approach = ease(t, tPlate - 0.2, tBoard)
        const hx = mix(-1.45, -0.35, approach), hz = mix(1.9, 1.38, approach)
        plate.visible = t < tShelf
        plate.position.set(hx + 0.35, 1.12, hz - 0.35)
        hero.set({
          pelvis: [hx, 0.95, hz], yaw: -1.15, lean: 0.14,
          hands: {R: [hx + 0.22, 1.12, hz - 0.3], L: [hx + 0.48, 1.12, hz - 0.32]},
          ...(approach < 0.98 ? walkCycle(t, 6.0, hx, hz, -1.15) : {}),
        })
        heroShadow.position.set(hx, 0, hz)
        cam = keys(t, [
          [tPlate, -2.1, 2.25, 4.9, 0.0, 1.15, 0.35],
          [tShelf, -1.45, 2.05, 4.0, -0.1, 1.2, 0.45],
        ])
      } else if (t < tWarn) {
        // BEAT 10: Reverse 3/4 climax — hero cleanly on RIGHT of closed drum (ZERO occlusion!)
        drill.visible = t >= tDrill && t < tCoil
        sparkBall.visible = t >= tDrill && t < tCoil - 0.3
        const wave = t >= tTherm - 0.3
        hero.set({
          pelvis: [1.45, 0.95, 0.2], yaw: -2.05, lean: 0.05,
          head: [0.1, 0, 0],
          hands: {
            R: drill.visible ? [0.22, 1.55, 0.35] : wave ? [1.28, 1.78 + Math.sin(t * 14) * 0.12, 0.42] : [1.32, 1.0, 0.42],
            L: wave ? [1.62, 1.75 + Math.cos(t * 14) * 0.12, 0.05] : [1.55, 1.02, -0.02],
          },
        })
        heroShadow.position.set(1.45, 0, 0.2)
        cam = keys(t, [
          [tRib, 1.35, 2.55, 5.2, 0.45, 1.25, 0.0],
          [tDrill, 0.95, 2.25, 4.1, 0.3, 1.4, 0.15],
          [tWarn, 1.65, 2.45, 4.9, 0.5, 1.25, 0.0],
        ])
        fov = 40; focus = [0.4, 1.2, 0]; span = 3.8
      } else {
        // BEAT 11: Wide pull-back — chemical hazard drum drops in, hero leaps back!
        grill.visible = false; grillShadow.visible = false
        hazard.visible = true; hazardShadow.visible = true
        const dropY = (1 - spring(t, tWarn, 0.45)) * 2.8
        hazard.position.set(0.85, dropY, 0.15)
        hazardShadow.position.set(0.85, 0, 0.15)
        for (let i = 0; i < toxPuffs.length; i++) {
          const u = ((t * 0.5 + i / toxPuffs.length) % 1)
          toxPuffs[i].position.set(Math.sin(t * 2 + i) * 0.18, 1.35 + u * 1.5, 0)
          toxPuffs[i].scale.setScalar(0.6 + u * 0.65)
        }
        const jump = ease(t, tWarn, tWarn + 0.7)
        const hx = mix(-0.15, -1.05, jump)
        hero.set({
          pelvis: [hx, 0.95 + pulse(t, tWarn, tWarn + 0.35) * 0.22, 0.25], yaw: -0.5, lean: -0.18,
          hands: {R: [hx + 0.18, 1.82 + Math.sin(t * 16) * 0.1, 0.48], L: [hx - 0.18, 1.82 + Math.cos(t * 16) * 0.1, 0.05]},
        })
        heroShadow.position.set(hx, 0, 0.25)
        cam = keys(t, [
          [tWarn, 0.35, 2.2, 5.2, 0.1, 1.0, 0.1],
          [end, 0.55, 2.7, 7.2, 0.0, 1.05, 0.1],
        ])
        fov = 40; focus = [0.2, 0.9, 0.1]; span = 5.0
      }

      function GrillShift(now) {
        return now >= tWheel ? ease(now, tWheel, tPlate - 0.3) * 1.9 : 0
      }

      camera.fov = fov
      camera.position.set(cam[0], cam[1], cam[2])
      camera.lookAt(cam[3], cam[4], cam[5])
      aim(sun, focus, span)
    },
    overlay(c, t, camera, inset) {
      const clampX = (x) => Math.max(190, Math.min(890, x))
      const clampY = (y) => Math.max(210, Math.min(1080, y))
      const call = (txt, obj, offset, tStart, dur = 1.65, color = '#ffc335', sz = 92) => {
        if (t < tStart || t > tStart + dur) return
        const [px, py] = projected(obj, camera, offset)
        const lx = clampX(px), ly = clampY(py - 260)
        const sc = pop(t, tStart)
        label(c, txt, lx, ly, sz, color, sc)
        if (sc > 0.55) arrow(c, [lx, ly + 56], [Math.max(80, Math.min(1000, px)), Math.max(120, Math.min(1160, py))], color, 18)
      }

      call('TUTUP', lidShell, [0, 0.45, 0], tLid - 0.1)
      call('ENGSEL', hinges, [0, 0.1, 0], tHinge - 0.1)
      call('KAKI', legs, [0.55, 0.3, 0.3], tLegs - 0.1)
      call('PEGANGAN', handle, [0, 0.1, 0], tHandle - 0.1, 1.65, '#ffc335', 80)
      call('PENAMPUNG ABU', ashBucket, [0, 0, 0], tAshLab - 0.2, 1.8, '#ffc335', 68)
      call('VENTILASI', ventBot.vg, [0, 0, 0], tVent - 0.15, 1.7, '#57c4ff', 80)
      call('JERUJI', grate, [0, 0.05, 0], tGrate - 0.1)
      call('RODA', wheels, [0.64, 0.25, 0.48], tWheel - 0.1)
      call('RAK', shelf, [0, 0.1, 0.3], tShelf - 0.1)
      call('TERMOMETER', therm, [0, 0.15, 0], tTherm - 0.15, 1.8, '#ffc335', 74)

      // Airflow arrows during X-Ray ventilation beat
      if (t >= tAir && t < tBurnt) {
        const a1 = projected(ventBot.vg, camera, [0.5, 0, 0])
        const b1 = projected(ventBot.vg, camera, [-0.35, 0.25, 0])
        arrow(c, a1, b1, '#57c4ff', 24)
        const a2 = projected(ventTop.vg, camera, [0, 0.1, 0])
        const b2 = projected(ventTop.vg, camera, [0.1, 0.65, 0])
        arrow(c, a2, b2, '#ff7a59', 24)
      }

      // Live PiP cutaway inset showing spinning bimetal coil!
      if (t >= tCoil - 0.1 && t < tTherm + 0.5) {
        inset(coilCam, 225, 165, 630, 480)
        label(c, 'KUMPARAN', 540, 710, 74, '#ffc335', pop(t, tCoil))
      }

      // Warning badge on finale
      if (t >= tWarn) {
        const [hx, hy] = projected(hazard, camera, [0, 1.35, 0])
        label(c, 'BAHAYA!', clampX(hx), clampY(hy - 280), 108, '#ff5c4d', pop(t, tWarn))
      }
    },
  }
}
