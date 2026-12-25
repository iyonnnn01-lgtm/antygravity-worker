import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";
import { createTigerCoatTexture, createTigerTailTexture, createContactShadowDecal } from "../shaders/procedural-textures.js";
import { buildProceduralPlatypus } from "../procedural-models.js";

const ink = (mesh, extrude = 0.007, hull = true, castShadow = true) =>
  addInkOutline(mesh, { extrude, hull, color: CODEBRUH_INK_COLOR, castShadow });

const mat = (color, extra = {}) => createToonMaterial({ color, ...extra });

const addPart = (parent, geo, material, pos = [0, 0, 0], { rot, scale, extrude = 0.007, hull = true, castShadow = true } = {}) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  parent.add(ink(m, extrude, hull, castShadow));
  return m;
};

function remapV(geo, v0, v1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
  uv.needsUpdate = true;
  return geo;
}

function makeTorsoLathe(profile, segments = 20) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function buildArticulatedLeg(parent, cfg) {
  const {
    side, isFront, hipPos, upperLen, lowerLen, upperR, lowerR, pawR,
    upperMat, lowerMat, pawMat, jointMat, restUpper, restLower, extrude, digitigrade = false,
  } = cfg;
  const hip = new THREE.Group();
  hip.position.set(hipPos[0], hipPos[1], hipPos[2]);
  hip.rotation.x = restUpper;
  parent.add(hip);

  const shoulderCap = addPart(hip, new THREE.SphereGeometry(upperR * 1.04, 12, 10), jointMat, [0, 0, 0], { extrude, hull: false });
  addPart(hip, new THREE.CylinderGeometry(upperR, lowerR * 1.08, upperLen, 12), upperMat, [0, -upperLen * 0.5, 0], { extrude, hull: true });

  const knee = new THREE.Group();
  knee.position.set(0, -upperLen, 0);
  knee.rotation.x = restLower;
  hip.add(knee);

  const kneeCap = addPart(knee, new THREE.SphereGeometry(lowerR * 1.06, 12, 10), jointMat, [0, 0, 0], { extrude, hull: false });
  if (digitigrade) {
    const midLen = lowerLen * 0.56;
    const lowLen = lowerLen * 0.44;
    addPart(knee, new THREE.CylinderGeometry(lowerR * 1.02, lowerR * 0.84, midLen, 12), lowerMat, [0, -midLen * 0.5, -0.02], { rot: [0.18, 0, 0], extrude, hull: true });
    addPart(knee, new THREE.SphereGeometry(lowerR * 0.86, 10, 8), jointMat, [0, -midLen, -0.04], { extrude, hull: false });
    addPart(knee, new THREE.CylinderGeometry(lowerR * 0.82, lowerR * 0.74, lowLen, 10), lowerMat, [0, -midLen - lowLen * 0.5, -0.015], { rot: [-0.22, 0, 0], extrude, hull: true });
  } else {
    addPart(knee, new THREE.CylinderGeometry(lowerR, lowerR * 0.78, lowerLen, 12), lowerMat, [0, -lowerLen * 0.5, 0], { extrude, hull: true });
  }

  const paw = new THREE.Group();
  paw.position.set(0, -lowerLen, digitigrade ? 0.01 : 0);
  const restPaw = -(restUpper + restLower);
  paw.rotation.x = restPaw;
  knee.add(paw);

  addPart(paw, new THREE.SphereGeometry(lowerR * 0.8, 10, 8), pawMat, [0, 0.008, 0], { extrude, hull: false });
  addPart(paw, new THREE.SphereGeometry(pawR, 12, 10), pawMat, [0, -pawR * 0.32, pawR * 0.45], { scale: [0.95, 0.58, 1.32], extrude, hull: true });
  for (const tx of [-0.42, 0, 0.42]) {
    addPart(paw, new THREE.SphereGeometry(pawR * 0.34, 8, 8), pawMat, [tx * pawR, -pawR * 0.44, pawR * 1.25], { scale: [0.85, 0.65, 1.1], extrude: extrude * 0.85, hull: false });
  }
  return { hip, knee, paw, shoulderCap, kneeCap, side, isFront, restUpper, restLower, restPaw };
}

function buildArticulatedTail(parent, { pos, segLens, radii, segMats, tipMat, jointMat, restX, extrude, useTailUV = false }) {
  const tail = new THREE.Group();
  tail.position.set(pos[0], pos[1], pos[2]);
  tail.rotation.x = restX[0];
  parent.add(tail);

  const pivots = [tail];
  const totalLen = segLens.reduce((a, b) => a + b, 0);
  let cur = tail;
  let acc = 0;

  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    const r0 = radii[i];
    const r1 = radii[i + 1];
    addPart(cur, new THREE.SphereGeometry(r0 * 1.02, 10, 8), jointMat, [0, 0, 0], { extrude, hull: false });
    const geo = new THREE.CylinderGeometry(r1, r0, len, 12);
    if (useTailUV) remapV(geo, acc / totalLen, (acc + len) / totalLen);
    addPart(cur, geo, segMats[i] || segMats[0], [0, 0, -len * 0.5], { rot: [-Math.PI / 2, 0, 0], extrude, hull: true });
    acc += len;
    if (i < segLens.length - 1) {
      const next = new THREE.Group();
      next.position.set(0, 0, -len);
      next.rotation.x = restX[i + 1] || 0;
      cur.add(next);
      pivots.push(next);
      cur = next;
    } else {
      addPart(cur, new THREE.SphereGeometry(r1 * 1.08, 10, 8), tipMat, [0, 0, -len], { scale: [1, 1, 1.35], extrude, hull: true });
    }
  }
  return { tail: pivots[0], tailMid: pivots[1] || null, tailTip: pivots[2] || null, restX };
}

function attachGroundAndUserData(g, bodyRoot, { species, head, tailData, legs, neck, shadowCfg, rest }) {
  const shadow = createContactShadowDecal(shadowCfg);
  g.add(shadow);

  const alignPawsToY = (targetY = 0) => {
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(bodyRoot);
    if (Number.isFinite(box.min.y)) {
      g.position.y += targetY - box.min.y;
      g.updateMatrixWorld(true);
    }
    const sy = g.scale.y || 1;
    shadow.position.y = (targetY - g.position.y) / sy + (shadowCfg.y ?? 0.004);
    return g;
  };

  const joints = {
    neck: neck || null,
    shoulders: legs.filter((l) => l.isFront).map((l) => l.hip),
    elbows: legs.filter((l) => l.isFront).map((l) => l.knee),
    hips: legs.filter((l) => !l.isFront).map((l) => l.hip),
    knees: legs.filter((l) => !l.isFront).map((l) => l.knee),
    paws: legs.map((l) => l.paw),
    tailMid: tailData?.tailMid || null,
    tailTip: tailData?.tailTip || null,
  };

  g.userData = { species, head, tail: tailData?.tail || null, legs, joints, alignPawsToY, shadow, bodyRoot, rest };
  alignPawsToY(0);
  return g;
}

function buildCodebruhTiger(scale = 1.42) {
  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(scale);
  g.add(bodyRoot);

  const ext = Math.min(0.011, Math.max(0.005, 0.0082 / scale));
  const coatTex = createTigerCoatTexture();
  if (coatTex) {
    coatTex.wrapS = coatTex.wrapT = THREE.RepeatWrapping;
    coatTex.center.set(0.5, 0.5);
    coatTex.rotation = Math.PI / 2;
  }
  const tailTex = createTigerTailTexture();
  if (tailTex) {
    tailTex.wrapS = THREE.RepeatWrapping;
    tailTex.wrapT = THREE.ClampToEdgeWrapping;
  }

  const coatMat = mat(0xffffff, coatTex ? { map: coatTex } : { color: 0xe6842c });
  const orangeMat = mat(0xe6842c);
  const creamMat = mat(0xfbf1dc);
  const inkMat = mat(0x1f1a18);
  const noseMat = mat(0xd86b56);
  const eyeMat = mat(0xe8a730);
  const whiteMat = mat(0xffffff);
  const tailMat = mat(0xffffff, tailTex ? { map: tailTex } : { color: 0xe6842c });

  const torsoGeo = makeTorsoLathe([
    [0.001, -0.52], [0.145, -0.47], [0.215, -0.32], [0.185, -0.10],
    [0.205, 0.12], [0.248, 0.34], [0.205, 0.48], [0.001, 0.54],
  ], 22);
  addPart(bodyRoot, torsoGeo, coatMat, [0, 0.57, 0], { rot: [Math.PI / 2, 0, 0], scale: [0.88, 1.0, 1.06], extrude: ext });
  addPart(bodyRoot, new THREE.SphereGeometry(0.18, 14, 12), creamMat, [0, 0.48, 0.35], { scale: [0.82, 1.05, 0.95], extrude: ext * 0.85, hull: false });
  addPart(bodyRoot, new THREE.SphereGeometry(0.14, 14, 10), creamMat, [0, 0.405, -0.02], { scale: [0.82, 0.45, 2.55], extrude: ext * 0.8, hull: false });

  const neck = new THREE.Group();
  neck.position.set(0, 0.64, 0.40);
  bodyRoot.add(neck);
  addPart(neck, new THREE.CylinderGeometry(0.14, 0.175, 0.24, 14), coatMat, [0, 0.03, 0.06], { rot: [0.68, 0, 0], extrude: ext });
  addPart(neck, new THREE.SphereGeometry(0.135, 12, 10), creamMat, [0, -0.04, 0.10], { scale: [0.85, 0.95, 0.72], extrude: ext * 0.85, hull: false });

  const head = new THREE.Group();
  head.position.set(0, 0.10, 0.16);
  neck.add(head);

  addPart(head, new THREE.SphereGeometry(0.165, 18, 14), coatMat, [0, 0.02, 0.01], { scale: [1.08, 0.94, 1.06], extrude: ext });
  for (const s of [-1, 1]) {
    addPart(head, new THREE.SphereGeometry(0.088, 12, 10), creamMat, [s * 0.135, -0.035, 0.035], { rot: [0, s * 0.25, -s * 0.32], scale: [1.15, 0.72, 0.78], extrude: ext });
    addPart(head, new THREE.SphereGeometry(0.064, 10, 8), creamMat, [s * 0.145, -0.078, 0.055], { rot: [0, s * 0.2, -s * 0.45], scale: [1.05, 0.62, 0.68], extrude: ext * 0.9 });
    addPart(head, new THREE.SphereGeometry(0.056, 12, 10), creamMat, [s * 0.048, -0.042, 0.148], { scale: [1.0, 0.82, 0.92], extrude: ext * 0.9 });

    const ear = new THREE.Group();
    ear.position.set(s * 0.118, 0.148, -0.018);
    ear.rotation.set(0.12, s * 0.28, -s * 0.34);
    head.add(ear);
    addPart(ear, new THREE.SphereGeometry(0.056, 12, 10), orangeMat, [0, 0.02, 0], { scale: [0.95, 1.18, 0.56], extrude: ext });
    addPart(ear, new THREE.SphereGeometry(0.036, 10, 8), creamMat, [0, 0.015, 0.018], { scale: [0.85, 1.02, 0.45], extrude: ext * 0.7, hull: false });
    addPart(ear, new THREE.SphereGeometry(0.034, 10, 8), inkMat, [0, 0.02, -0.018], { scale: [0.88, 0.95, 0.4], extrude: ext * 0.6, hull: false });
    addPart(ear, new THREE.SphereGeometry(0.015, 8, 8), creamMat, [0, 0.025, -0.031], { scale: [1, 0.85, 0.35], extrude: ext * 0.5, hull: false, castShadow: false });

    const eye = new THREE.Group();
    eye.position.set(s * 0.072, 0.036, 0.132);
    eye.rotation.set(-0.08, s * 0.42, -s * 0.18);
    head.add(eye);
    addPart(eye, new THREE.SphereGeometry(0.032, 10, 8), inkMat, [0, 0, 0], { scale: [1.28, 0.82, 0.52], extrude: ext * 0.5, hull: false, castShadow: false });
    addPart(eye, new THREE.SphereGeometry(0.025, 10, 8), eyeMat, [0, 0, 0.008], { scale: [1.18, 0.78, 0.45], extrude: ext * 0.4, hull: false, castShadow: false });
    addPart(eye, new THREE.SphereGeometry(0.014, 8, 8), inkMat, [0, 0, 0.015], { scale: [0.48, 1.05, 0.35], extrude: ext * 0.3, hull: false, castShadow: false });
    addPart(eye, new THREE.SphereGeometry(0.007, 6, 6), whiteMat, [s * 0.008, 0.007, 0.02], { extrude: 0.001, hull: false, castShadow: false });
  }

  addPart(head, new THREE.SphereGeometry(0.068, 12, 10), orangeMat, [0, 0.002, 0.138], { scale: [0.95, 0.72, 1.15], extrude: ext * 0.9, hull: false });
  addPart(head, new THREE.SphereGeometry(0.048, 10, 8), creamMat, [0, -0.082, 0.132], { scale: [1.12, 0.62, 0.96], extrude: ext * 0.85 });
  addPart(head, new THREE.ConeGeometry(0.034, 0.038, 6), noseMat, [0, -0.008, 0.198], { rot: [Math.PI, 0, 0], scale: [1.15, 0.78, 0.72], extrude: ext * 0.75 });
  for (let i = 0; i < 3; i++) {
    addPart(head, new THREE.SphereGeometry(0.018, 8, 6), inkMat, [0, 0.125 - i * 0.032, 0.128 + i * 0.016], { scale: [2.8 - i * 0.55, 0.42, 0.48], extrude: 0.002, hull: false, castShadow: false });
  }

  const legs = [
    buildArticulatedLeg(bodyRoot, { side: -1, isFront: true, hipPos: [-0.165, 0.53, 0.31], upperLen: 0.255, lowerLen: 0.265, upperR: 0.072, lowerR: 0.052, pawR: 0.062, upperMat: coatMat, lowerMat: coatMat, pawMat: creamMat, jointMat: orangeMat, restUpper: 0.20, restLower: -0.26, extrude: ext }),
    buildArticulatedLeg(bodyRoot, { side: 1, isFront: true, hipPos: [0.165, 0.53, 0.31], upperLen: 0.255, lowerLen: 0.265, upperR: 0.072, lowerR: 0.052, pawR: 0.062, upperMat: coatMat, lowerMat: coatMat, pawMat: creamMat, jointMat: orangeMat, restUpper: 0.20, restLower: -0.26, extrude: ext }),
    buildArticulatedLeg(bodyRoot, { side: -1, isFront: false, hipPos: [-0.16, 0.55, -0.32], upperLen: 0.25, lowerLen: 0.285, upperR: 0.082, lowerR: 0.05, pawR: 0.06, upperMat: coatMat, lowerMat: coatMat, pawMat: creamMat, jointMat: orangeMat, restUpper: -0.32, restLower: 0.52, extrude: ext, digitigrade: true }),
    buildArticulatedLeg(bodyRoot, { side: 1, isFront: false, hipPos: [0.16, 0.55, -0.32], upperLen: 0.25, lowerLen: 0.285, upperR: 0.082, lowerR: 0.05, pawR: 0.06, upperMat: coatMat, lowerMat: coatMat, pawMat: creamMat, jointMat: orangeMat, restUpper: -0.32, restLower: 0.52, extrude: ext, digitigrade: true }),
  ];

  const tailData = buildArticulatedTail(bodyRoot, {
    pos: [0, 0.58, -0.49], segLens: [0.27, 0.26, 0.24], radii: [0.044, 0.038, 0.032, 0.028],
    segMats: [tailMat, tailMat, tailMat], tipMat: inkMat, jointMat: orangeMat,
    restX: [-0.42, 0.32, 0.38], extrude: ext, useTailUV: true,
  });

  return attachGroundAndUserData(g, bodyRoot, {
    species: "tiger", head, tailData, legs, neck,
    shadowCfg: { radiusX: 0.42 * scale, radiusZ: 0.72 * scale, opacity: 0.36, y: 0.004 },
    rest: { bodyY: 0, headX: 0, tailX: tailData.restX, scale },
  });
}

const QUADRUPED_SPECS = {
  cat: {
    scale: 0.66, coat: 0xd99b66, belly: 0xf7ebd9, ear: 0xd99b66, earInner: 0xf2b5b0,
    nose: 0xe38282, eye: 0x64b85e, muzzleLen: 0.09, headScale: 1.04, earStyle: "pointy",
    tailRest: [0.35, 0.28, 0.25], tailLens: [0.24, 0.22, 0.20], legLen: [0.23, 0.24],
  },
  kitten: {
    scale: 0.48, coat: 0xf0be86, belly: 0xfff5e6, ear: 0xf0be86, earInner: 0xf7b9b5,
    nose: 0xee8d92, eye: 0x5caee6, muzzleLen: 0.075, headScale: 1.28, earStyle: "pointy",
    tailRest: [0.62, 0.26, 0.22], tailLens: [0.16, 0.15, 0.14], legLen: [0.19, 0.20],
  },
  dog: {
    scale: 0.86, coat: 0xd6964e, belly: 0xf5e5c8, ear: 0xa6682e, earInner: 0xc98a4a,
    nose: 0x26201e, eye: 0x3b2618, muzzleLen: 0.145, headScale: 1.0, earStyle: "floppy",
    tailRest: [0.48, 0.22, 0.18], tailLens: [0.19, 0.18, 0.16], legLen: [0.25, 0.26],
  },
};

function buildQuadruped(species) {
  const cfg = QUADRUPED_SPECS[species] || QUADRUPED_SPECS.cat;
  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(cfg.scale);
  g.add(bodyRoot);

  const ext = Math.min(0.012, Math.max(0.006, 0.0074 / cfg.scale));
  const coatMat = mat(cfg.coat);
  const bellyMat = mat(cfg.belly);
  const earMat = mat(cfg.ear);
  const earInMat = mat(cfg.earInner);
  const noseMat = mat(cfg.nose);
  const eyeMat = mat(cfg.eye);
  const inkMat = mat(0x1f1a18);
  const whiteMat = mat(0xffffff);

  const torsoGeo = makeTorsoLathe([
    [0.001, -0.44], [0.135, -0.39], [0.185, -0.24], [0.165, -0.06],
    [0.185, 0.14], [0.205, 0.31], [0.165, 0.42], [0.001, 0.47],
  ], 18);
  addPart(bodyRoot, torsoGeo, coatMat, [0, 0.50, 0], { rot: [Math.PI / 2, 0, 0], scale: [0.88, 1.0, 1.02], extrude: ext });
  addPart(bodyRoot, new THREE.SphereGeometry(0.13, 12, 10), bellyMat, [0, 0.38, 0.04], { scale: [0.82, 0.48, 2.35], extrude: ext * 0.8, hull: false });

  const neck = new THREE.Group();
  neck.position.set(0, 0.56, 0.34);
  bodyRoot.add(neck);
  addPart(neck, new THREE.CylinderGeometry(0.11, 0.14, 0.20, 12), coatMat, [0, 0.04, 0.05], { rot: [0.55, 0, 0], extrude: ext });

  const head = new THREE.Group();
  head.position.set(0, 0.11, 0.12);
  head.scale.setScalar(cfg.headScale);
  neck.add(head);

  addPart(head, new THREE.SphereGeometry(0.145, 16, 12), coatMat, [0, 0.02, 0], { scale: [1.04, 0.95, 1.02], extrude: ext });
  addPart(head, new THREE.SphereGeometry(0.072, 12, 10), bellyMat, [0, -0.028, 0.105 + cfg.muzzleLen * 0.35], { scale: [0.98, 0.78, 0.72 + cfg.muzzleLen * 4.2], extrude: ext * 0.9 });
  addPart(head, new THREE.SphereGeometry(0.028, 10, 8), noseMat, [0, -0.008, 0.155 + cfg.muzzleLen * 0.78], { scale: [1.18, 0.78, 0.78], extrude: ext * 0.75 });

  for (const s of [-1, 1]) {
    const ear = new THREE.Group();
    if (cfg.earStyle === "floppy") {
      ear.position.set(s * 0.128, 0.065, -0.01);
      ear.rotation.set(0.14, s * 0.15, s * 0.24);
      addPart(ear, new THREE.SphereGeometry(0.062, 10, 8), earMat, [s * 0.015, -0.075, 0.01], { scale: [0.46, 1.55, 0.95], extrude: ext });
    } else {
      ear.position.set(s * 0.098, 0.135, -0.01);
      ear.rotation.set(0.08, s * 0.18, -s * 0.26);
      addPart(ear, new THREE.ConeGeometry(0.054, 0.125, 10), earMat, [0, 0.04, 0], { scale: [0.95, 1.0, 0.62], extrude: ext });
      addPart(ear, new THREE.ConeGeometry(0.032, 0.082, 8), earInMat, [0, 0.034, 0.016], { scale: [0.9, 1.0, 0.5], extrude: ext * 0.6, hull: false });
    }
    head.add(ear);

    const eye = new THREE.Group();
    eye.position.set(s * 0.064, 0.035, 0.118);
    eye.rotation.set(-0.06, s * 0.36, 0);
    head.add(eye);
    addPart(eye, new THREE.SphereGeometry(0.027, 10, 8), eyeMat, [0, 0, 0], { scale: [1.05, 1.05, 0.58], extrude: ext * 0.45, hull: false, castShadow: false });
    addPart(eye, new THREE.SphereGeometry(0.016, 8, 8), inkMat, [0, 0, 0.01], { scale: [0.78, 0.95, 0.45], extrude: ext * 0.3, hull: false, castShadow: false });
    addPart(eye, new THREE.SphereGeometry(0.007, 6, 6), whiteMat, [s * 0.007, 0.008, 0.015], { extrude: 0.001, hull: false, castShadow: false });
  }

  const [uL, lL] = cfg.legLen;
  const legs = [
    buildArticulatedLeg(bodyRoot, { side: -1, isFront: true, hipPos: [-0.135, 0.46, 0.26], upperLen: uL, lowerLen: lL, upperR: 0.054, lowerR: 0.04, pawR: 0.048, upperMat: coatMat, lowerMat: coatMat, pawMat: bellyMat, jointMat: coatMat, restUpper: 0.18, restLower: -0.24, extrude: ext }),
    buildArticulatedLeg(bodyRoot, { side: 1, isFront: true, hipPos: [0.135, 0.46, 0.26], upperLen: uL, lowerLen: lL, upperR: 0.054, lowerR: 0.04, pawR: 0.048, upperMat: coatMat, lowerMat: coatMat, pawMat: bellyMat, jointMat: coatMat, restUpper: 0.18, restLower: -0.24, extrude: ext }),
    buildArticulatedLeg(bodyRoot, { side: -1, isFront: false, hipPos: [-0.135, 0.48, -0.27], upperLen: uL, lowerLen: lL * 1.06, upperR: 0.062, lowerR: 0.039, pawR: 0.046, upperMat: coatMat, lowerMat: coatMat, pawMat: bellyMat, jointMat: coatMat, restUpper: -0.30, restLower: 0.50, extrude: ext, digitigrade: true }),
    buildArticulatedLeg(bodyRoot, { side: 1, isFront: false, hipPos: [0.135, 0.48, -0.27], upperLen: uL, lowerLen: lL * 1.06, upperR: 0.062, lowerR: 0.039, pawR: 0.046, upperMat: coatMat, lowerMat: coatMat, pawMat: bellyMat, jointMat: coatMat, restUpper: -0.30, restLower: 0.50, extrude: ext, digitigrade: true }),
  ];

  const tailData = buildArticulatedTail(bodyRoot, {
    pos: [0, 0.51, -0.42], segLens: cfg.tailLens, radii: [0.036, 0.032, 0.027, 0.023],
    segMats: [coatMat, coatMat, coatMat], tipMat: bellyMat, jointMat: coatMat,
    restX: cfg.tailRest, extrude: ext,
  });

  return attachGroundAndUserData(g, bodyRoot, {
    species, head, tailData, legs, neck,
    shadowCfg: { radiusX: 0.38 * cfg.scale, radiusZ: 0.62 * cfg.scale, opacity: 0.34, y: 0.004 },
    rest: { bodyY: 0, headX: 0, tailX: tailData.restX, scale: cfg.scale },
  });
}

function buildPlatypus() {
  const g = new THREE.Group();
  const bodyRoot = new THREE.Group();
  const model = buildProceduralPlatypus();
  bodyRoot.add(model);
  g.add(bodyRoot);
  const ud = model?.userData || {};
  return attachGroundAndUserData(g, bodyRoot, {
    species: "platypus",
    head: ud.head || null,
    tailData: { tail: ud.tail || null, tailMid: null, tailTip: null, restX: [0, 0, 0] },
    legs: Array.isArray(ud.legs) ? ud.legs : [],
    neck: null,
    shadowCfg: { radiusX: 0.42, radiusZ: 0.58, opacity: 0.34, y: 0.004 },
    rest: { bodyY: 0, headX: 0, tailX: [0, 0, 0], scale: 1 },
  });
}

export function createAnimalRig(species = "platypus") {
  const key = String(species || "platypus").toLowerCase();
  if (key === "tiger") return buildCodebruhTiger(1.42);
  if (key === "cat" || key === "kitten" || key === "dog") return buildQuadruped(key);
  return buildPlatypus();
}

export function setAnimalPose(rig, pose = "idle", timeSec = 0, opts = {}) {
  if (!rig?.userData) return rig;
  const { species, head, tail, legs = [], joints = {}, bodyRoot, rest = {} } = rig.userData;
  const speed = opts.speed ?? 1;
  const amp = opts.intensity ?? 1;
  const t = timeSec * speed;
  const s = rest.scale ?? 1;
  const bodyY0 = rest.bodyY ?? 0;
  const tailX = rest.tailX || [0, 0, 0];
  const { tailMid, tailTip } = joints;
  const articulated = legs.length >= 4 && legs[0]?.hip && legs[0]?.knee;

  if (!bodyRoot) return rig;
  bodyRoot.position.set(0, bodyY0, 0);
  bodyRoot.rotation.set(0, 0, 0);

  if (!articulated) {
    if (pose === "walk" || pose === "run") {
      const f = pose === "run" ? 9.5 : 5.5;
      bodyRoot.position.y = bodyY0 + Math.abs(Math.sin(t * f)) * 0.025 * amp;
      bodyRoot.rotation.z = Math.sin(t * f) * 0.09 * amp;
      bodyRoot.rotation.y = Math.cos(t * f) * 0.06 * amp;
    } else if (pose === "sit") {
      bodyRoot.position.y = bodyY0 - 0.025 * amp;
      bodyRoot.rotation.x = -0.1 * amp;
    } else if (pose === "pounce") {
      bodyRoot.position.y = bodyY0 - 0.03 * amp;
      bodyRoot.rotation.x = 0.14 * amp;
    } else {
      bodyRoot.position.y = bodyY0 + Math.sin(t * 2.1) * 0.008 * amp;
    }
    if (tail) tail.rotation.y = Math.sin(t * 2.4) * 0.18 * amp;
    return rig;
  }

  const wagRate = species === "dog" ? 5.6 : 2.1;
  const setTail = (x0, x1, x2, y0, y1, y2) => {
    if (tail) { tail.rotation.x = x0; tail.rotation.y = y0; }
    if (tailMid) { tailMid.rotation.x = x1; tailMid.rotation.y = y1; }
    if (tailTip) { tailTip.rotation.x = x2; tailTip.rotation.y = y2; }
  };

  if (pose === "walk" || pose === "run") {
    const isRun = pose === "run";
    const freq = isRun ? 9.2 : 4.8;
    const swing = (isRun ? 0.72 : 0.40) * amp;
    bodyRoot.position.y = bodyY0 + Math.abs(Math.sin(t * freq)) * (isRun ? 0.055 : 0.02) * s * amp;
    bodyRoot.rotation.x = isRun ? Math.cos(t * freq) * 0.15 * amp : Math.sin(t * freq * 2) * 0.025 * amp;
    bodyRoot.rotation.z = isRun ? 0 : Math.sin(t * freq) * 0.03 * amp;
    legs.forEach((leg) => {
      const ph = isRun
        ? t * freq + (leg.isFront ? 0 : Math.PI) + (leg.side > 0 ? 0.28 : 0)
        : t * freq + ((leg.side > 0) !== leg.isFront ? Math.PI : 0) + (leg.isFront ? 0 : 0.45);
      const lift = Math.max(0, Math.cos(ph));
      leg.hip.rotation.x = leg.restUpper + Math.sin(ph) * swing;
      leg.knee.rotation.x = leg.restLower + (leg.isFront ? -lift * (isRun ? 0.82 : 0.52) : lift * (isRun ? 0.72 : 0.45)) * amp;
      leg.paw.rotation.x = -(leg.hip.rotation.x + leg.knee.rotation.x) * 0.65;
    });
    if (head) {
      head.rotation.x = (isRun ? -0.10 : 0.02) - bodyRoot.rotation.x * 0.6;
      head.rotation.y = Math.sin(t * freq * 0.5) * 0.06 * amp;
    }
    const tw = Math.sin(t * (isRun ? 8 : 4)) * 0.22 * amp;
    setTail(isRun ? -0.12 : tailX[0], isRun ? 0.08 : tailX[1], isRun ? 0.12 : tailX[2], tw, tw * 0.85, tw * 0.7);
  } else if (pose === "sit") {
    bodyRoot.position.y = bodyY0 - 0.15 * s * amp;
    bodyRoot.rotation.x = -0.44 * amp;
    legs.forEach((leg) => {
      if (leg.isFront) {
        leg.hip.rotation.x = 0.48 * amp;
        leg.knee.rotation.x = -0.10 * amp;
        leg.paw.rotation.x = 0.06 * amp;
      } else {
        leg.hip.rotation.x = -0.92 * amp;
        leg.knee.rotation.x = 1.62 * amp;
        leg.paw.rotation.x = -0.26 * amp;
      }
    });
    if (head) {
      head.rotation.x = 0.36 * amp + Math.sin(t * 1.4) * 0.04 * amp;
      head.rotation.y = Math.sin(t * 0.9) * 0.16 * amp;
    }
    const w = Math.sin(t * wagRate * 0.7) * 0.14 * amp;
    setTail(-0.55, 0.22, 0.18, 0.48 + w, 0.42 + w * 0.8, 0.36 + w);
  } else if (pose === "pounce") {
    const wiggle = Math.sin(t * 9.0) * 0.025 * amp;
    bodyRoot.position.y = bodyY0 - 0.14 * s * amp;
    bodyRoot.rotation.x = 0.24 * amp;
    bodyRoot.rotation.z = wiggle;
    legs.forEach((leg) => {
      if (leg.isFront) {
        leg.hip.rotation.x = -0.58 * amp;
        leg.knee.rotation.x = -0.78 * amp;
        leg.paw.rotation.x = 1.12 * amp;
      } else {
        leg.hip.rotation.x = -0.74 * amp;
        leg.knee.rotation.x = 1.18 * amp;
        leg.paw.rotation.x = -0.68 * amp;
      }
    });
    if (head) {
      head.rotation.x = -0.24 * amp;
      head.rotation.y = -wiggle * 1.2;
    }
    setTail(-0.34, 0.16, 0.24, Math.sin(t * 3.2) * 0.12 * amp, Math.sin(t * 5.2) * 0.18 * amp, Math.sin(t * 7.5) * 0.32 * amp);
  } else {
    bodyRoot.position.y = bodyY0 + Math.sin(t * 2.2) * 0.008 * s * amp;
    legs.forEach((leg) => {
      leg.hip.rotation.x = leg.restUpper;
      leg.knee.rotation.x = leg.restLower;
      leg.paw.rotation.x = leg.restPaw;
    });
    if (head) {
      head.rotation.x = (rest.headX ?? 0) + Math.sin(t * 1.5) * 0.045 * amp;
      head.rotation.y = Math.sin(t * 0.85) * 0.14 * amp;
    }
    setTail(
      tailX[0], tailX[1], tailX[2],
      Math.sin(t * wagRate) * (species === "dog" ? 0.38 : 0.22) * amp,
      Math.sin(t * wagRate - 0.75) * 0.26 * amp,
      Math.sin(t * wagRate - 1.5) * 0.30 * amp,
    );
  }
  return rig;
}
