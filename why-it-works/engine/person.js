// A person in the drawn style: real proportions (about 1.75 m), T-shirt, trousers, shoes with white soles, hair, ears,
// a nose and a face drawn on the head. Faces +x. The ink pass draws the lines, so no outlines are added here.
//
//   import {person} from './person.js'
//   const man = person(world, {shirt: '#3b78c4', pants: '#5a606b', hair: '#6b4a33', skin: '#f1c8a0'})
//   // in pose(): everything from t
//   man.set({pelvis: [0, .56, 0], yaw: 0, lean: .1, sit: true, hands: {L: wheelL, R: wheelR}, head: [0, .1, 0]})
//   man.point([.12, .45, -.12])   // a point on the chest (torso space) in world space: for straps, labels
//
// set() fields: pelvis [x,y,z] (standing pelvis height is 0.95); yaw (radians, 0 = facing +x); lean (forward is
// positive), side (lean to the person's right is positive), twist; sit (true: thighs forward, shins down); head
// [turn, nod, tilt]; hands {L, R}: world points (Vector3 or [x,y,z]) for the wrists, or null to hang; feet {L, R}:
// world points for the ankles; look: 'open' | 'closed' | 'wide'.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const toV = (p) => (p ? (p.isVector3 ? p.clone() : V(...p)) : null)
const mat = (color, map) => new T.MeshLambertMaterial({color: map ? '#ffffff' : color, map: map || null})

function faceTex(skin, look) {
  const cn = document.createElement('canvas')
  cn.width = 1024
  cn.height = 512
  const c = cn.getContext('2d')
  c.fillStyle = skin
  c.fillRect(0, 0, 1024, 512)
  const ink = '#1d2030', u = 512, deg = 1024 / 360
  c.strokeStyle = ink
  c.fillStyle = ink
  c.lineCap = 'round'
  for (const s of [-1, 1]) {
    const x = u + s * 27 * deg, y = 244
    if (look === 'closed') {
      c.lineWidth = 6
      c.beginPath()
      c.arc(x, y - 4, 13, 0.15 * Math.PI, 0.85 * Math.PI)
      c.stroke()
    } else {
      const r = look === 'wide' ? 16 : 12
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.ellipse(x, y, r * 1.25, r * 1.45, 0, 0, Math.PI * 2)
      c.fill()
      c.lineWidth = 4
      c.stroke()
      c.fillStyle = ink
      c.beginPath()
      c.ellipse(x + s * 1.5, y + 2, r * 0.78, r * 1.0, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.lineWidth = 10      // brow
    c.beginPath()
    c.moveTo(x - 24, y - 40)
    c.quadraticCurveTo(x, y - 50, x + 24, y - 42)
    c.stroke()
  }
  c.lineWidth = 7          // mouth
  c.beginPath()
  c.moveTo(u - 30, 334)
  c.quadraticCurveTo(u, 348, u + 30, 333)
  c.stroke()
  c.globalAlpha = 0.18     // a soft cheek shade under the eyes, like the painted faces
  c.fillStyle = '#c0705a'
  for (const s of [-1, 1]) {
    c.beginPath()
    c.ellipse(u + s * 36 * deg, 300, 26, 16, 0, 0, Math.PI * 2)
    c.fill()
  }
  const t = new T.CanvasTexture(cn)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function clothTex(color, folds = true) {
  const cn = document.createElement('canvas')
  cn.width = cn.height = 256
  const c = cn.getContext('2d')
  c.fillStyle = color
  c.fillRect(0, 0, 256, 256)
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 900; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'
    c.fillRect(r() * 256, r() * 256, 2 + r() * 5, 1)
  }
  if (folds) {
    c.strokeStyle = 'rgba(20,22,40,0.32)'
    c.lineWidth = 3.5
    for (let i = 0; i < 7; i++) {
      const x = r() * 256, y = r() * 256
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 20, y + 10 + r() * 20, x + 10 + r() * 30, y + 40)
      c.stroke()
    }
  }
  const t = new T.CanvasTexture(cn)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}

export function person(parent, o = {}) {
  const col = Object.assign({shirt: '#3b78c4', pants: '#5a606b', hair: '#6b4a33', skin: '#f1c8a0', shoes: '#2d3140', sole: '#f3f1ea', look: 'open'}, o)
  const root = new T.Group()
  parent.add(root)
  const skinM = mat(col.skin), shirtM = mat(col.shirt, clothTex(col.shirt)), pantsM = mat(col.pants, clothTex(col.pants)), shoeM = mat(col.shoes), soleM = mat(col.sole), hairM = mat(col.hair)
  const add = (g, m, to = root) => {
    const x = new T.Mesh(g, m)
    x.castShadow = x.receiveShadow = true
    to.add(x)
    return x
  }

  // torso: a lathe profile (hips to neck), flattened front to back; the shirt sits over the trousers' waist
  const torso = new T.Group()
  torso.rotation.order = 'YXZ'
  root.add(torso)
  const lathe = (pts) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 28)
  const pantsTop = add(lathe([[0.001, -0.1], [0.07, -0.095], [0.13, -0.06], [0.155, 0.01], [0.15, 0.15], [0.001, 0.16]]), pantsM, torso)
  const shirt = add(lathe([[0.001, 0.11], [0.162, 0.11], [0.158, 0.14], [0.15, 0.22], [0.165, 0.32], [0.182, 0.41], [0.176, 0.46], [0.13, 0.5], [0.075, 0.525], [0.001, 0.53]]), shirtM, torso)
  for (const m of [pantsTop, shirt]) m.scale.set(0.66, 1, 1)
  const collar = add(new T.TorusGeometry(0.058, 0.012, 8, 24), shirtM, torso)
  collar.position.set(0.004, 0.515, 0)
  collar.rotation.x = Math.PI / 2
  collar.scale.set(0.8, 1, 1)
  for (const s of [-1, 1]) {
    const d = add(new T.SphereGeometry(0.06, 18, 12), shirtM, torso)
    d.scale.set(1, 0.85, 1)
    d.position.set(0, 0.44, s * 0.16)
  }
  add(new T.CylinderGeometry(0.043, 0.048, 0.1, 16), skinM, torso).position.set(0.005, 0.55, 0)

  // head: an egg with the face drawn on it, a nose, ears and a cap of hair
  const head = new T.Group()
  head.position.set(0.014, 0.675, 0)
  head.scale.setScalar(1.1)
  torso.add(head)
  const faceM = mat('#ffffff', faceTex(col.skin, col.look))
  const skull = add(new T.SphereGeometry(0.105, 36, 24), faceM, head)
  skull.scale.set(0.95, 1.17, 0.9)
  const nose = add(new T.SphereGeometry(1, 14, 10), skinM, head)
  nose.scale.set(0.026, 0.032, 0.02)
  nose.position.set(0.106, -0.016, 0)
  for (const s of [-1, 1]) {
    const ear = add(new T.SphereGeometry(0.026, 12, 10), skinM, head)
    ear.scale.set(0.7, 1.15, 0.45)
    ear.position.set(-0.012, -0.005, s * 0.094)
  }
  const hair = add(new T.SphereGeometry(0.113, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), hairM, head)
  hair.scale.set(1.0, 1.2, 0.97)
  hair.rotation.z = 0.42
  const nape = add(new T.SphereGeometry(0.1, 24, 14), hairM, head)     // the back of the head, down to the neck
  nape.scale.set(0.7, 0.9, 0.9)
  nape.position.set(-0.05, 0.005, 0)
  hair.position.set(-0.012, 0.012, 0)
  const crown = add(new T.SphereGeometry(0.1, 24, 14), hairM, head)     // volume over the forehead
  crown.scale.set(0.85, 0.55, 0.95)
  crown.position.set(0.035, 0.088, 0)
  for (const s of [-1, 1]) {                                            // hair over the temples, down to the ears
    const side = add(new T.SphereGeometry(0.06, 16, 10), hairM, head)
    side.scale.set(1.1, 0.6, 0.45)
    side.position.set(0.0, 0.07, s * 0.085)
  }

  // limbs: tapered pieces placed between joints every frame
  const piece = (r1, r2, m, seg = 16) => {
    const x = add(new T.CylinderGeometry(r2, r1, 1, seg), m)
    return (a, b) => {
      const d = b.clone().sub(a), L = Math.max(d.length(), 1e-3)
      x.position.copy(a).add(b).multiplyScalar(0.5)
      x.scale.set(1, L, 1)
      x.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize())
    }
  }
  const ball = (r, m) => add(new T.SphereGeometry(r, 14, 10), m)
  const arms = {}
  for (const k of ['L', 'R']) {
    const handG = new T.Group()
    root.add(handG)
    const palm = add(new RoundedBoxGeometry(0.075, 0.085, 0.03, 2, 0.013), skinM, handG)   // palm, four fingers, a thumb
    palm.position.y = 0.045
    for (let i = 0; i < 4; i++) {
      const f = add(new T.CapsuleGeometry(0.0085, 0.045 - Math.abs(i - 1.5) * 0.006, 3, 8), skinM, handG)
      f.position.set(-0.027 + i * 0.018, 0.115 - Math.abs(i - 1.5) * 0.003, 0.004)
      f.rotation.x = 0.25
    }
    const thumb = add(new T.CapsuleGeometry(0.01, 0.035, 3, 8), skinM, handG)
    thumb.position.set(0.045, 0.05, k === 'L' ? 0.012 : -0.012)
    thumb.rotation.z = -0.7
    arms[k] = {sleeve: piece(0.064, 0.058, shirtM), upper: piece(0.044, 0.038, skinM), fore: piece(0.038, 0.029, skinM), elbow: ball(0.041, skinM), hand: handG}
  }
  const legs = {}
  for (const k of ['L', 'R']) {
    const foot = new T.Group()
    root.add(foot)
    const shoe = add(new RoundedBoxGeometry(0.27, 0.085, 0.105, 3, 0.035), shoeM, foot)
    shoe.position.set(0.075, -0.035, 0)
    const sole = add(new RoundedBoxGeometry(0.28, 0.026, 0.11, 2, 0.01), soleM, foot)
    sole.position.set(0.075, -0.075, 0)
    legs[k] = {thigh: piece(0.098, 0.072, pantsM), shin: piece(0.069, 0.056, pantsM), knee: ball(0.075, pantsM), foot}
  }

  const L1 = 0.29, L2 = 0.26, T1 = 0.45, T2 = 0.45
  function solve(S, H, a, b, pole) {
    const d = H.clone().sub(S), dir = d.clone().normalize()
    const reach = Math.min(Math.max(d.length(), 0.05), a + b - 0.002)
    const end = S.clone().add(dir.clone().multiplyScalar(reach))
    const x = (a * a - b * b + reach * reach) / (2 * reach), h = Math.sqrt(Math.max(0, a * a - x * x))
    const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
    return {mid: S.clone().add(dir.multiplyScalar(x)).add(p.multiplyScalar(h)), end}
  }
  const inRoot = (p) => root.worldToLocal(toV(p))

  const api = {
    root, torso, head,
    point(local) {
      torso.updateMatrixWorld(true)
      return torso.localToWorld(V(...local))
    },
    hand(k) { return arms[k].hand },
    set(p = {}) {
      root.position.copy(toV(p.pelvis || [0, 0.95, 0]))
      root.rotation.set(0, p.yaw || 0, 0)
      torso.rotation.set(p.side || 0, p.twist || 0, -(p.lean || 0))
      const hd = p.head || [0, 0, 0]
      head.rotation.set(hd[2] || 0, hd[0] || 0, -(hd[1] || 0), 'YXZ')
      root.updateMatrixWorld(true)
      for (const k of ['L', 'R']) {
        const s = k === 'L' ? -1 : 1
        // arms
        const S = root.worldToLocal(torso.localToWorld(V(0, 0.45, s * 0.175)))
        const target = p.hands && p.hands[k] ? inRoot(p.hands[k]) : S.clone().add(V(0.03, -0.53, s * 0.04))
        const {mid: E, end: W} = solve(S, target, L1, L2, V(-0.35, -0.5, s * 0.45))
        const A = arms[k]
        A.sleeve(S, S.clone().lerp(E, 0.5))
        A.upper(S.clone().lerp(E, 0.3), E)
        A.elbow.position.copy(E)
        A.fore(E, W)
        A.hand.position.copy(W)
        A.hand.quaternion.setFromUnitVectors(V(0, 1, 0), W.clone().sub(E).normalize())
        // legs
        const Hp = V(0, -0.03, s * 0.095)
        const foot = p.feet && p.feet[k] ? inRoot(p.feet[k]) : p.sit ? V(0.5, -0.46, s * 0.12) : V(0.01, -0.915, s * 0.1)
        const {mid: K, end: F} = solve(Hp, foot, T1, T2, p.sit ? V(0.4, 1, 0) : V(1, 0, 0))
        const G = legs[k]
        G.thigh(Hp, K)
        G.knee.position.copy(K)
        G.shin(K, F)
        G.foot.position.copy(F)
      }
    },
  }
  api.set({})
  return api
}
