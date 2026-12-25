import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";
import { createContactShadowDecal } from "../shaders/procedural-textures.js";

export const ALIEN_GREEN = 0x6eb83e;
export const ALIEN_NAIL = 0x3f6a23;
export const ALIEN_INK = CODEBRUH_INK_COLOR;

function mkMesh(geo, mat, { extrude = 0.007, hull = true, castShadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  return addInkOutline(m, { extrude, hull, color: ALIEN_INK, castShadow });
}

function mkLimb(rTop, rBot, len, mat, extrude = 0.0065, dir = -1) {
  const m = mkMesh(new THREE.CylinderGeometry(rTop, rBot, len, 12), mat, { extrude });
  m.position.y = dir * len * 0.5;
  return m;
}

function makeAlienHeadGeometry() {
  const pts = [
    [0.002, 0.0], [0.028, 0.012], [0.056, 0.045], [0.088, 0.095],
    [0.122, 0.155], [0.148, 0.215], [0.154, 0.268], [0.136, 0.312],
    [0.092, 0.345], [0.042, 0.362], [0.002, 0.368],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(0.95, 1.0, 1.07);
  geo.computeVertexNormals();
  return geo;
}

function makeAlienTorsoGeometry() {
  const pts = [
    [0.002, -0.05], [0.088, -0.03], [0.102, 0.01], [0.072, 0.075],
    [0.062, 0.135], [0.082, 0.215], [0.118, 0.305], [0.126, 0.36],
    [0.085, 0.405], [0.036, 0.422], [0.002, 0.428],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(1.12, 1.0, 0.78);
  geo.computeVertexNormals();
  return geo;
}

function makePaddleFootGeometry() {
  const geo = new THREE.SphereGeometry(0.056, 16, 12);
  geo.scale(0.82, 0.46, 2.25);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < -0.01) pos.setY(i, -0.01);
  geo.computeVertexNormals();
  return geo;
}

function makeAlienEyeMesh(side = 1) {
  const g = new THREE.Group();
  const lensMat = new THREE.MeshPhongMaterial({ color: 0x050508, specular: 0xffffff, shininess: 145 });
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.046, 18, 14), lensMat);
  lens.scale.set(1.22, 0.72, 0.4);
  g.add(lens);
  const spec = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  spec.scale.set(1.4, 0.72, 0.25);
  spec.position.set(side * 0.015, 0.011, 0.0175);
  spec.rotation.z = side * -0.25;
  g.add(spec);
  return g;
}

function makeAlien4DigitHand(side, skinMat, nailMat) {
  const hand = new THREE.Group();
  const palm = mkMesh(new THREE.SphereGeometry(0.035, 12, 10), skinMat, { extrude: 0.006 });
  palm.scale.set(0.95, 1.25, 0.42);
  palm.position.y = -0.04;
  hand.add(palm);
  const socket = new THREE.Group();
  socket.position.set(0, -0.045, 0.024);
  hand.add(socket);

  const buildDigit = (len1, len2, rBase) => {
    const proximal = new THREE.Group();
    proximal.add(mkLimb(rBase, rBase * 0.84, len1, skinMat, 0.003));
    const kn = mkMesh(new THREE.SphereGeometry(rBase * 0.85, 8, 6), skinMat, { hull: false });
    kn.position.y = -len1;
    proximal.add(kn);
    const distal = new THREE.Group();
    distal.position.y = -len1;
    distal.add(mkLimb(rBase * 0.84, rBase * 0.72, len2, skinMat, 0.003));
    const tip = mkMesh(new THREE.SphereGeometry(rBase * 1.15, 10, 8), skinMat, { extrude: 0.003 });
    tip.position.y = -len2;
    distal.add(tip);
    const nail = mkMesh(new THREE.SphereGeometry(rBase * 0.92, 8, 6), nailMat, { hull: false });
    nail.scale.set(0.85, 1.15, 0.35);
    nail.position.set(0, -len2 + 0.002, -rBase * 0.88);
    distal.add(nail);
    proximal.add(distal);
    return { proximal, distal };
  };

  const fingers = [[-0.022, 0.048, 0.04], [0, 0.055, 0.045], [0.022, 0.045, 0.038]].map(([x, l1, l2]) => {
    const d = buildDigit(l1, l2, 0.0074);
    d.proximal.position.set(x * side, -0.078, 0);
    hand.add(d.proximal);
    return d;
  });

  const thumb = buildDigit(0.034, 0.03, 0.0082);
  thumb.proximal.position.set(-side * 0.031, -0.04, 0.012);
  thumb.proximal.rotation.set(0.22, side * 0.45, -side * 0.58);
  hand.add(thumb.proximal);
  hand.userData = { fingers, thumb, side };
  return { hand, socket, fingers, thumb };
}

export function createAlienRig({ scale = 1.0, color = ALIEN_GREEN } = {}) {
  const root = new THREE.Group();
  const skinMat = createToonMaterial({ color });
  const nailMat = createToonMaterial({ color: ALIEN_NAIL });
  const darkMat = createToonMaterial({ color: ALIEN_INK });

  const hips = new THREE.Group();
  hips.position.y = 0.8;
  root.add(hips);
  const spine = new THREE.Group();
  spine.position.y = 0.04;
  hips.add(spine);
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  spine.add(torso);
  torso.add(mkMesh(makeAlienTorsoGeometry(), skinMat, { extrude: 0.008 }));

  const neck = new THREE.Group();
  neck.position.set(0, 0.41, 0);
  torso.add(neck);
  neck.add(mkLimb(0.034, 0.038, 0.1, skinMat, 0.006, 1));

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.09, 0.01);
  neck.add(headGroup);
  headGroup.add(mkMesh(makeAlienHeadGeometry(), skinMat, { extrude: 0.009 }));

  const eyes = [-1, 1].map((side) => {
    const eye = makeAlienEyeMesh(side);
    eye.position.set(side * 0.066, 0.145, 0.114);
    eye.rotation.set(0.1, side * 0.44, side * 0.34);
    headGroup.add(eye);
    return eye;
  });
  const brows = [-1, 1].map((side) => {
    const b = mkMesh(new THREE.TorusGeometry(0.042, 0.0032, 6, 14, Math.PI * 0.62), nailMat, { hull: false });
    b.position.set(side * 0.066, 0.205, 0.126);
    b.rotation.set(0.12, side * 0.42, 0.6 + side * 0.28);
    headGroup.add(b);
    return b;
  });
  for (const side of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 6), darkMat);
    nostril.scale.set(0.8, 1.2, 0.5);
    nostril.position.set(side * 0.011, 0.086, 0.114);
    headGroup.add(nostril);
  }
  const mouth = mkMesh(new THREE.TorusGeometry(0.022, 0.0036, 8, 16, Math.PI * 0.8), darkMat, { hull: false });
  mouth.position.set(0, 0.048, 0.1);
  mouth.rotation.z = Math.PI * 1.1;
  mouth.scale.y = 0.45;
  headGroup.add(mouth);

  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.142, 0.35, 0);
    shoulder.rotation.z = side * 0.14;
    torso.add(shoulder);
    shoulder.add(mkMesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat, { hull: false }));
    shoulder.add(mkLimb(0.026, 0.021, 0.31, skinMat, 0.007));
    const elbow = new THREE.Group();
    elbow.position.y = -0.31;
    shoulder.add(elbow);
    elbow.add(mkMesh(new THREE.SphereGeometry(0.022, 10, 8), skinMat, { hull: false }));
    elbow.add(mkLimb(0.021, 0.017, 0.29, skinMat, 0.006));
    const wrist = new THREE.Group();
    wrist.position.y = -0.29;
    elbow.add(wrist);
    wrist.add(mkMesh(new THREE.SphereGeometry(0.018, 10, 8), skinMat, { hull: false }));
    const h = makeAlien4DigitHand(side, skinMat, nailMat);
    wrist.add(h.hand);
    return { shoulder, elbow, wrist, ...h };
  };

  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.082, 0, 0);
    hips.add(hip);
    hip.add(mkMesh(new THREE.SphereGeometry(0.044, 12, 10), skinMat, { hull: false }));
    hip.add(mkLimb(0.042, 0.028, 0.38, skinMat, 0.007));
    const knee = new THREE.Group();
    knee.position.y = -0.38;
    hip.add(knee);
    knee.add(mkMesh(new THREE.SphereGeometry(0.029, 10, 8), skinMat, { hull: false }));
    knee.add(mkLimb(0.028, 0.02, 0.37, skinMat, 0.0065));
    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);
    ankle.add(mkMesh(new THREE.SphereGeometry(0.021, 10, 8), skinMat, { hull: false }));
    const foot = new THREE.Group();
    ankle.add(foot);
    const pad = mkMesh(makePaddleFootGeometry(), skinMat, { extrude: 0.007 });
    pad.position.set(0, -0.04, 0.052);
    foot.add(pad);
    return { hip, knee, ankle, foot };
  };

  const lArm = buildArm(-1), rArm = buildArm(1);
  const lLeg = buildLeg(-1), rLeg = buildLeg(1);
  const footShadows = [0, 1].map(() => {
    const sh = createContactShadowDecal({ radiusX: 0.095, radiusZ: 0.16, opacity: 0.34 });
    root.add(sh);
    return sh;
  });

  const tmpV = new THREE.Vector3(), footBox = new THREE.Box3();
  const updateFootShadows = (groundY = 0) => {
    root.updateMatrixWorld(true);
    [lLeg.foot, rLeg.foot].forEach((ft, i) => {
      ft.getWorldPosition(tmpV);
      const lift = Math.max(0, tmpV.y - 0.05 * root.scale.y - groundY);
      tmpV.y = groundY + 0.004;
      root.worldToLocal(tmpV);
      const s = THREE.MathUtils.clamp(1 - lift * 0.55, 0.45, 1.0);
      footShadows[i].position.copy(tmpV);
      footShadows[i].scale.setScalar(s);
      if (footShadows[i].material?.opacity !== undefined) footShadows[i].material.opacity = 0.34 * s;
    });
  };
  const alignFeetToY = (targetY = 0) => {
    root.updateMatrixWorld(true);
    let minY = Infinity;
    for (const ft of [lLeg.foot, rLeg.foot]) {
      footBox.setFromObject(ft);
      if (footBox.min.y < minY) minY = footBox.min.y;
    }
    if (Number.isFinite(minY)) root.position.y += targetY - minY;
    updateFootShadows(targetY);
  };

  root.scale.setScalar(scale);
  alignFeetToY(0);
  const joints = {
    hips, spine, torso, neck, head: headGroup,
    lShoulder: lArm.shoulder, rShoulder: rArm.shoulder, lElbow: lArm.elbow, rElbow: rArm.elbow,
    lWrist: lArm.wrist, rWrist: rArm.wrist, lHand: lArm.hand, rHand: rArm.hand,
    lHip: lLeg.hip, rHip: rLeg.hip, lKnee: lLeg.knee, rKnee: rLeg.knee,
    lAnkle: lLeg.ankle, rAnkle: rLeg.ankle, lFoot: lLeg.foot, rFoot: rLeg.foot,
  };
  root.userData = {
    joints, eyes, mouth, brows, head: headGroup, hips, spine, torso,
    arms: [lArm.shoulder, rArm.shoulder], legs: [lLeg.hip, rLeg.hip],
    leftHand: lArm.socket, rightHand: rArm.socket,
    leftHandSocket: lArm.socket, rightHandSocket: rArm.socket,
    footShadows, alignFeetToY, updateFootShadows,
  };
  setAlienHandPreset(root, "both", "idleRelaxed");
  return root;
}

export function createGiantHandRig({ color = ALIEN_GREEN, reachY = 3.2 } = {}) {
  const root = new THREE.Group();
  const skinMat = createToonMaterial({ color });
  const nailMat = createToonMaterial({ color: ALIEN_NAIL });
  const wristY = Math.max(0.8, reachY - 0.72);
  root.add(mkLimb(0.22, 0.28, wristY, skinMat, 0.012, 1));

  const wrist = new THREE.Group();
  wrist.position.y = wristY;
  root.add(wrist);
  wrist.add(mkMesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat, { hull: false }));

  const palm = mkMesh(new THREE.SphereGeometry(0.32, 18, 14), skinMat, { extrude: 0.012 });
  palm.scale.set(1.18, 1.12, 0.42);
  palm.position.y = 0.34;
  wrist.add(palm);

  const mkGiantDigit = (lens, r0) => {
    let parent = new THREE.Group();
    const segs = [];
    let r = r0;
    lens.forEach((len, idx) => {
      const piv = idx === 0 ? parent : new THREE.Group();
      if (idx > 0) segs[idx - 1].add(piv);
      piv.add(mkMesh(new THREE.SphereGeometry(r * 1.02, 10, 8), skinMat, { hull: false }));
      piv.add(mkLimb(r * 0.88, r, len, skinMat, 0.008, 1));
      if (idx > 0) piv.position.y = lens[idx - 1];
      segs.push(piv);
      r *= 0.88;
    });
    const last = segs[segs.length - 1], endY = lens[lens.length - 1];
    const tip = mkMesh(new THREE.SphereGeometry(r * 1.15, 10, 8), skinMat, { extrude: 0.008 });
    tip.position.y = endY;
    last.add(tip);
    const nail = mkMesh(new THREE.SphereGeometry(r * 0.92, 8, 6), nailMat, { hull: false });
    nail.scale.set(0.86, 1.18, 0.34);
    nail.position.set(0, endY - 0.01, -r * 0.85);
    last.add(nail);
    return { root: parent, segs };
  };

  const fingers = [
    [-0.27, 0.62, [0.3, 0.24, 0.19], 0.072], [-0.09, 0.67, [0.34, 0.26, 0.21], 0.076],
    [0.09, 0.65, [0.32, 0.25, 0.2], 0.074], [0.27, 0.56, [0.26, 0.2, 0.16], 0.066],
  ].map(([x, y, lens, r0]) => {
    const f = mkGiantDigit(lens, r0);
    f.root.position.set(x, y, 0);
    wrist.add(f.root);
    return { proximal: f.segs[0], middle: f.segs[1], distal: f.segs[2] };
  });

  const th = mkGiantDigit([0.28, 0.24], 0.088);
  th.root.position.set(-0.34, 0.22, 0.08);
  th.root.rotation.set(0.15, 0.35, 0.62);
  wrist.add(th.root);
  const thumb = { proximal: th.segs[0], distal: th.segs[1] };

  const setGrab = (amount01) => {
    const t = THREE.MathUtils.clamp(amount01, 0, 1);
    fingers.forEach((f, i) => {
      const k = t * (0.94 + i * 0.04);
      f.proximal.rotation.x = k * 1.12;
      f.middle.rotation.x = k * 1.24;
      f.distal.rotation.x = k * 0.92;
    });
    thumb.proximal.rotation.z = 0.62 - t * 0.72;
    thumb.proximal.rotation.x = 0.15 + t * 0.72;
    thumb.distal.rotation.x = t * 0.95;
  };

  root.userData = { fingers, thumb, wrist, setGrab };
  return root;
}

// Part 2/2 — expects lHand/rHand.userData = { fingers: [{ proximal, distal } x3], thumb: { proximal, distal }, side }

const HAND_PRESETS = {
  idleRelaxed: {
    f: [[-0.36, -0.42, 0.03], [-0.46, -0.52, 0.0], [-0.56, -0.6, -0.04]],
    t: [-0.28, -0.24, 0.36],
  },
  open: {
    f: [[-0.08, -0.06, 0.16], [-0.06, -0.05, 0.0], [-0.09, -0.07, -0.16]],
    t: [-0.08, -0.06, 0.52],
  },
  grip: {
    f: [[-1.12, -1.08, 0.02], [-1.18, -1.14, 0.0], [-1.22, -1.18, -0.02]],
    t: [-0.72, -0.68, -0.42],
  },
  point: {
    f: [[-0.04, -0.02, 0.02], [-1.16, -1.12, -0.03], [-1.22, -1.18, -0.05]],
    t: [-0.64, -0.52, -0.35],
  },
  pinch: {
    f: [[-0.78, -0.74, -0.06], [-0.58, -0.62, -0.04], [-0.72, -0.74, -0.06]],
    t: [-0.62, -0.54, -0.24],
  },
};

const EXPRESSIONS = {
  neutral:   { eye: [1.0, 1.0],   browY: [0.0, 0.0],      browZ: [0.0, 0.0],     mouth: [1.0, 0.45, 0.048, 0.0] },
  curious:   { eye: [1.06, 1.12], browY: [0.016, -0.005], browZ: [-0.14, 0.08],  mouth: [0.76, 0.52, 0.049, 0.14] },
  happy:     { eye: [1.04, 0.84], browY: [0.014, 0.014],  browZ: [-0.08, 0.08],  mouth: [1.22, 0.92, 0.052, 0.0] },
  angry:     { eye: [1.02, 0.72], browY: [-0.012, -0.012], browZ: [0.22, -0.22], mouth: [0.94, -0.58, 0.044, 0.0] },
  surprised: { eye: [1.14, 1.24], browY: [0.018, 0.018],  browZ: [-0.12, 0.12],  mouth: [0.62, 1.38, 0.042, 0.0] },
  worried:   { eye: [1.0, 1.08],  browY: [0.008, 0.008],  browZ: [-0.2, 0.2],    mouth: [0.84, -0.48, 0.045, 0.0] },
  focused:   { eye: [1.02, 0.82], browY: [-0.007, -0.007], browZ: [0.1, -0.1],   mouth: [0.78, 0.26, 0.048, 0.0] },
};

const setR = (obj, x = 0, y = 0, z = 0) => obj && obj.rotation.set(x, y, z);

export function setAlienHandPreset(rig, side = "right", preset = "idleRelaxed") {
  const j = rig?.userData?.joints;
  if (!j) return;
  const spec = HAND_PRESETS[preset] || HAND_PRESETS.idleRelaxed;
  const sides = side === "both" ? ["left", "right"] : [side];
  for (const sName of sides) {
    const isLeft = sName === "left";
    const hand = isLeft ? j.lHand : j.rHand;
    if (!hand?.userData) continue;
    const { fingers = [], thumb, side: hs } = hand.userData;
    const s = hs ?? (isLeft ? -1 : 1);
    for (let i = 0; i < fingers.length; i++) {
      const [px, dx, sz] = spec.f[i] || spec.f[spec.f.length - 1];
      setR(fingers[i]?.proximal, px, 0, s * sz);
      setR(fingers[i]?.distal, dx, 0, 0);
    }
    if (thumb) {
      const [tx, tdx, tz] = spec.t;
      setR(thumb.proximal, tx, 0, s * tz);
      setR(thumb.distal, tdx, 0, 0);
    }
  }
}

export function setAlienExpression(rig, expr = "neutral") {
  const u = rig?.userData;
  if (!u) return;
  const e = EXPRESSIONS[expr] || EXPRESSIONS.neutral;
  if (Array.isArray(u.eyes)) {
    for (const eye of u.eyes) eye?.scale?.set(e.eye[0], e.eye[1], 1);
  }
  if (Array.isArray(u.brows)) {
    for (let i = 0; i < u.brows.length; i++) {
      const brow = u.brows[i];
      if (!brow) continue;
      const s = i === 0 ? -1 : 1;
      brow.position.y = 0.205 + (e.browY[i] ?? 0);
      brow.rotation.z = 0.6 + s * 0.28 + (e.browZ[i] ?? 0);
    }
  }
  if (u.mouth) {
    const [mx, my, mPosY, mRotZ] = e.mouth;
    u.mouth.scale.set(mx, my, 1);
    u.mouth.position.y = mPosY;
    u.mouth.rotation.z = mRotZ;
  }
}

export function setAlienPose(rig, pose = "idle", timeSec = 0, opts = {}) {
  const u = rig?.userData;
  const j = u?.joints;
  if (!j) return;

  for (const key in j) setR(j[key], 0, 0, 0);
  j.hips?.position.set(0, 0.8, 0);

  const sL = Math.sign(j.lShoulder?.position.x) || 1;
  const sR = -sL;
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  let lHand = "idleRelaxed", rHand = "idleRelaxed", expr = "neutral";

  if (pose === "walk") {
    const p = t * 4.4 * (opts.speed ?? 1), s = Math.sin(p), c = Math.cos(p);
    j.hips.position.y = 0.765 + Math.abs(c) * 0.03;
    setR(j.hips, 0.04, s * 0.14, c * 0.045);
    setR(j.spine, 0.07, -s * 0.08, -c * 0.03);
    setR(j.torso, 0.03, -s * 0.1, -c * 0.02);
    setR(j.neck, -0.05, s * 0.04, 0);
    setR(j.head, -0.02, s * 0.04, -c * 0.02);
    setR(j.lHip, -s * 0.44 - 0.05, 0, 0.03 * sL);
    setR(j.lKnee, 0.14 + Math.max(0, c) * 0.56 + Math.max(0, -s) * 0.12, 0, 0);
    setR(j.lAnkle, -0.08 + s * 0.16 - Math.max(0, c) * 0.14, 0, 0);
    setR(j.rHip, s * 0.44 - 0.05, 0, 0.03 * sR);
    setR(j.rKnee, 0.14 + Math.max(0, -c) * 0.56 + Math.max(0, s) * 0.12, 0, 0);
    setR(j.rAnkle, -0.08 - s * 0.16 - Math.max(0, -c) * 0.14, 0, 0);
    setR(j.lFoot, 0, 0.1 * sL, 0);
    setR(j.rFoot, 0, 0.1 * sR, 0);
    setR(j.lShoulder, s * 0.34 + 0.04, 0, 0.12 * sL);
    setR(j.lElbow, -0.34 - Math.max(0, -s) * 0.32, 0, 0);
    setR(j.lWrist, -0.06, -0.14 * sL, 0);
    setR(j.rShoulder, -s * 0.34 + 0.04, 0, 0.12 * sR);
    setR(j.rElbow, -0.34 - Math.max(0, s) * 0.32, 0, 0);
    setR(j.rWrist, -0.06, -0.14 * sR, 0);
  } else if (pose === "reach") {
    expr = "curious"; rHand = "open";
    j.hips.position.set(0, 0.76, 0.04);
    setR(j.hips, 0.06, 0.18 * sR, 0);
    setR(j.spine, 0.18, -0.08 * sR, 0);
    setR(j.torso, 0.16, -0.14 * sR, 0);
    setR(j.neck, -0.14, 0.04 * sR, 0);
    setR(j.head, -0.1, 0.06 * sR, 0.08 * sL);
    setR(j.lHip, -0.22, 0, 0.05 * sL); setR(j.lKnee, 0.32, 0, 0); setR(j.lAnkle, -0.1, 0, 0);
    setR(j.rHip, 0.12, 0, 0.05 * sR); setR(j.rKnee, 0.24, 0, 0); setR(j.rAnkle, -0.14, 0, 0);
    setR(j.lFoot, 0, 0.14 * sL, 0); setR(j.rFoot, 0, 0.14 * sR, 0);
    setR(j.rShoulder, -1.18 + Math.sin(t * 2.2) * 0.05, -0.18 * sR, 0.16 * sR);
    setR(j.rElbow, -0.26, 0, 0); setR(j.rWrist, 0.18, 0, 0);
    setR(j.lShoulder, 0.24, 0, 0.26 * sL); setR(j.lElbow, -0.58, 0, 0); setR(j.lWrist, -0.1, 0, 0);
  } else if (pose === "point") {
    expr = "focused"; rHand = "point";
    j.hips.position.y = 0.775;
    setR(j.hips, 0.03, -0.14 * sR, 0);
    setR(j.spine, 0.08, 0.08 * sR, 0);
    setR(j.torso, 0.06, 0.18 * sR, 0);
    setR(j.neck, -0.06, -0.08 * sR, 0);
    setR(j.head, -0.04, -0.1 * sR, 0.04 * sL);
    setR(j.lHip, -0.14, 0, 0.05 * sL); setR(j.lKnee, 0.22, 0, 0); setR(j.lAnkle, -0.08, 0, 0);
    setR(j.rHip, 0.06, 0, 0.05 * sR); setR(j.rKnee, 0.18, 0, 0); setR(j.rAnkle, -0.12, 0, 0);
    setR(j.lFoot, 0, 0.14 * sL, 0); setR(j.rFoot, 0, 0.14 * sR, 0);
    setR(j.rShoulder, -1.28 + Math.sin(t * 3.0) * 0.03, -0.12 * sR, 0.14 * sR);
    setR(j.rElbow, -0.22, 0, 0); setR(j.rWrist, 0.08, 0, 0);
    setR(j.lShoulder, 0.1, 0, 0.24 * sL); setR(j.lElbow, -0.68, 0, 0); setR(j.lWrist, -0.1, 0, -0.15 * sL);
  } else if (pose === "inspect") {
    expr = "curious"; rHand = "pinch";
    j.hips.position.y = 0.745;
    setR(j.hips, 0.08, 0.08 * sL, 0);
    setR(j.spine, 0.24, 0.06 * sL, 0);
    setR(j.torso, 0.22, 0.12 * sL, 0);
    setR(j.neck, -0.18, -0.06 * sL, 0.06 * sL);
    setR(j.head, -0.12, -0.12 * sL, 0.24 * sL + Math.sin(t * 1.6) * 0.04);
    setR(j.lHip, -0.26, 0, 0.06 * sL); setR(j.lKnee, 0.42, 0, 0); setR(j.lAnkle, -0.16, 0, 0);
    setR(j.rHip, -0.18, 0, 0.06 * sR); setR(j.rKnee, 0.36, 0, 0); setR(j.rAnkle, -0.18, 0, 0);
    setR(j.lFoot, 0, 0.16 * sL, 0); setR(j.rFoot, 0, 0.16 * sR, 0);
    setR(j.rShoulder, -0.82, -0.14 * sR, 0.18 * sR);
    setR(j.rElbow, -1.15, 0, 0); setR(j.rWrist, 0.48, 0, 0.22 * sR);
    setR(j.lShoulder, -0.34, 0, 0.22 * sL); setR(j.lElbow, -0.92, 0, 0); setR(j.lWrist, 0.34, 0, 0);
  } else if (pose === "panic") {
    expr = "surprised"; lHand = "open"; rHand = "open";
    const jit = Math.sin(t * 18) * 0.03;
    j.hips.position.set(0, 0.715, -0.06);
    setR(j.hips, -0.06, 0, jit * 0.5);
    setR(j.spine, -0.14, 0, 0); setR(j.torso, -0.12 + jit, 0, 0);
    setR(j.neck, 0.12, 0, 0); setR(j.head, 0.08, 0, Math.sin(t * 13) * 0.07);
    setR(j.lHip, -0.34, 0, 0.12 * sL); setR(j.lKnee, 0.64, 0, 0); setR(j.lAnkle, -0.28, 0, 0);
    setR(j.rHip, -0.38, 0, 0.12 * sR); setR(j.rKnee, 0.68, 0, 0); setR(j.rAnkle, -0.28, 0, 0);
    setR(j.lFoot, 0, 0.18 * sL, 0); setR(j.rFoot, 0, 0.18 * sR, 0);
    setR(j.lShoulder, -0.95 + jit, 0, 0.52 * sL); setR(j.lElbow, -1.32, 0, 0); setR(j.lWrist, 0.36, 0, 0);
    setR(j.rShoulder, -1.05 - jit, 0, 0.56 * sR); setR(j.rElbow, -1.38, 0, 0); setR(j.rWrist, 0.38, 0, 0);
  } else if (pose === "wave") {
    expr = "happy"; rHand = "open";
    const w = Math.sin(t * 6.2);
    j.hips.position.y = 0.78;
    setR(j.hips, 0.02, 0.06 * sL, 0.04 * sL + w * 0.02);
    setR(j.spine, 0.03, 0, 0.06 * sL); setR(j.torso, -0.02, 0, 0.05 * sL);
    setR(j.neck, 0.02, 0, -0.04 * sL); setR(j.head, -0.04, 0, -0.14 * sL + w * 0.04);
    setR(j.lHip, -0.1, 0, 0.04 * sL); setR(j.lKnee, 0.18, 0, 0); setR(j.lAnkle, -0.08, 0, 0);
    setR(j.rHip, -0.12, 0, 0.04 * sR); setR(j.rKnee, 0.22, 0, 0); setR(j.rAnkle, -0.1, 0, 0);
    setR(j.lFoot, 0, 0.14 * sL, 0); setR(j.rFoot, 0, 0.14 * sR, 0);
    setR(j.rShoulder, -0.58, 0, 0.72 * sR);
    setR(j.rElbow, -1.48, 0, w * 0.24); setR(j.rWrist, 0.12, 0, w * 0.28);
    setR(j.lShoulder, 0.06, 0, 0.18 * sL); setR(j.lElbow, -0.46, 0, 0); setR(j.lWrist, -0.1, -0.16 * sL, 0);
  } else {
    const breath = Math.sin(t * 2.1), sway = Math.sin(t * 1.05);
    j.hips.position.set(sway * 0.01, 0.785 + breath * 0.008, 0);
    setR(j.hips, 0.02, sway * 0.03, sway * 0.018);
    setR(j.spine, 0.04 - breath * 0.015, -sway * 0.02, -sway * 0.012);
    setR(j.torso, -0.03 - breath * 0.018, 0, 0);
    setR(j.neck, 0.04, 0, 0);
    setR(j.head, -0.02 + breath * 0.012, sway * 0.03, sway * 0.035);
    setR(j.lHip, -0.09, 0, 0.04 * sL); setR(j.lKnee, 0.16, 0, 0); setR(j.lAnkle, -0.07, 0, 0);
    setR(j.rHip, -0.11, 0, 0.04 * sR); setR(j.rKnee, 0.18, 0, 0); setR(j.rAnkle, -0.07, 0, 0);
    setR(j.lFoot, 0, 0.14 * sL, 0); setR(j.rFoot, 0, 0.14 * sR, 0);
    setR(j.lShoulder, 0.06 + breath * 0.02, 0, 0.14 * sL);
    setR(j.lElbow, -0.34 - breath * 0.02, 0, 0); setR(j.lWrist, -0.08, -0.18 * sL, 0);
    setR(j.rShoulder, 0.07 + breath * 0.02, 0, 0.14 * sR);
    setR(j.rElbow, -0.38 - breath * 0.02, 0, 0); setR(j.rWrist, -0.08, -0.18 * sR, 0);
  }

  setAlienHandPreset(rig, "left", opts.leftHand ?? lHand);
  setAlienHandPreset(rig, "right", opts.rightHand ?? rHand);
  setAlienExpression(rig, opts.expression ?? expr);
  if (opts.groundY !== undefined) {
    u.alignFeetToY?.(opts.groundY);
    u.updateFootShadows?.(opts.groundY);
  }
}
