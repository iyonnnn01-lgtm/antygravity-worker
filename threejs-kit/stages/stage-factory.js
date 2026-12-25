import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";
import {
  createWoodPlankTexture,
  createGrassTexture,
  createPegboardTexture,
  createCuttingMatTexture,
  createBrickTexture,
  createConcreteSlabTexture,
} from "../shaders/procedural-textures.js";

const GROUND_Y = -1.2;

const SKY_HEX = {
  day: 0x9cd3f2,
  dusk: 0xe69573,
  night: 0x18233a,
  storm: 0x5c6b78,
};

const ARCHETYPE_SKY = {
  dollhouse: { day: 0xd9eef7, dusk: 0xdca089, night: 0x1c2538, storm: 0x677582 },
  underground_cutaway: { day: 0xb0daf2, dusk: 0xd9967a, night: 0x162033, storm: 0x596875 },
  workbench_pegboard: { day: 0xd8d3c8, dusk: 0xc9b5a0, night: 0x262933, storm: 0x6e737a },
  interior_room: { day: 0xcbe3f2, dusk: 0xdea98e, night: 0x1b2436, storm: 0x6b7a87 },
  rural_storm: { day: 0x8ea7b8, dusk: 0xb37f6b, night: 0x141c2b, storm: 0x4f5c69 },
  park_yard: { day: 0x8fd0f5, dusk: 0xe89974, night: 0x17243b, storm: 0x5a6b78 },
};

function hashSeed(str, offset = 1337) {
  let h = offset >>> 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 2654435761);
  return (h ^ (h >>> 16)) >>> 0;
}

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tileTex(tex, rx = 1, ry = 1) {
  if (!tex) return null;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  return tex;
}

function mat(color, opts = {}) {
  return createToonMaterial({ color, ...opts });
}

function ink(mesh, opts = {}) {
  return addInkOutline(mesh, {
    extrude: 0.011,
    hull: false,
    creases: true,
    creaseAngle: 28,
    color: CODEBRUH_INK_COLOR,
    castShadow: true,
    ...opts,
  });
}

function addBox(parent, w, h, d, x, y, z, material, outline = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = outline !== false && outline.castShadow !== false;
  m.receiveShadow = true;
  if (outline !== false) ink(m, outline);
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, segs, x, y, z, material, outline = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), material);
  m.position.set(x, y, z);
  m.castShadow = outline !== false && outline.castShadow !== false;
  m.receiveShadow = true;
  if (outline !== false) ink(m, outline);
  parent.add(m);
  return m;
}

function addGableRoof(parent, width, height, depth, x, y, z, roofMat, trimMat, outline = {}) {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, height);
  shape.lineTo(hw, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  const roof = new THREE.Mesh(geo, roofMat);
  roof.position.set(x, y, z);
  roof.castShadow = true;
  roof.receiveShadow = true;
  ink(roof, { extrude: 0.012, creases: true, ...outline });
  parent.add(roof);
  if (trimMat) {
    const slope = Math.hypot(hw, height);
    const angle = Math.atan2(height, hw);
    for (const s of [-1, 1]) {
      const eave = addBox(parent, slope + 0.16, 0.1, depth + 0.18, x + s * hw * 0.5, y + height * 0.5 + 0.03, z, trimMat, {
        extrude: 0.009,
        creases: true,
      });
      eave.rotation.z = -s * angle;
    }
  }
  return roof;
}

function addWindowFrame(parent, w, h, x, y, z, frameMat, glassMat, panesX = 2, panesY = 2) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const t = 0.07;
  addBox(g, w, h, 0.04, 0, 0, 0, glassMat, false);
  addBox(g, w + t, t, 0.09, 0, h * 0.5, 0.02, frameMat, { extrude: 0.008 });
  addBox(g, w + t + 0.06, t * 1.2, 0.13, 0, -h * 0.5, 0.03, frameMat, { extrude: 0.008 });
  addBox(g, t, h, 0.09, -w * 0.5, 0, 0.02, frameMat, { extrude: 0.008 });
  addBox(g, t, h, 0.09, w * 0.5, 0, 0.02, frameMat, { extrude: 0.008 });
  for (let i = 1; i < panesX; i++) addBox(g, 0.04, h, 0.06, -w * 0.5 + (w * i) / panesX, 0, 0.02, frameMat, false);
  for (let j = 1; j < panesY; j++) addBox(g, w, 0.04, 0.06, 0, -h * 0.5 + (h * j) / panesY, 0.02, frameMat, false);
  parent.add(g);
  return g;
}

function addBush(parent, x, y, z, scale, color, rng) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const m = mat(color);
  const lobes = [
    [0, 0.36, 0, 0.48],
    [-0.38, 0.28, 0.08, 0.35],
    [0.36, 0.3, -0.06, 0.37],
    [0.06, 0.56, -0.08, 0.32],
  ];
  for (const [lx, ly, lz, r] of lobes) {
    const jitter = 0.92 + rng() * 0.16;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r * scale * jitter, 12, 10), m);
    s.position.set(lx * scale, ly * scale, lz * scale);
    s.scale.y = 0.86;
    s.castShadow = true;
    s.receiveShadow = true;
    ink(s, { extrude: 0.013, hull: true, creases: false });
    g.add(s);
  }
  parent.add(g);
  return g;
}

function addTree(parent, x, y, z, scale, foliageColor, rng) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addCyl(g, 0.14 * scale, 0.22 * scale, 1.8 * scale, 8, 0, 0.9 * scale, 0, mat(0x6e4a35), {
    extrude: 0.012,
    hull: true,
    creases: false,
  });
  const m = mat(foliageColor);
  const crowns = [
    [0, 2.25, 0, 0.95],
    [-0.62, 1.95, 0.18, 0.68],
    [0.64, 1.98, -0.14, 0.7],
    [0.04, 2.82, -0.08, 0.64],
  ];
  for (const [cx, cy, cz, r] of crowns) {
    const k = 0.92 + rng() * 0.16;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r * scale * k, 12, 10), m);
    sphere.position.set(cx * scale, cy * scale, cz * scale);
    sphere.castShadow = true;
    ink(sphere, { extrude: 0.014, hull: true, creases: false });
    g.add(sphere);
  }
  parent.add(g);
  return g;
}

function addGrassTufts(parent, rng, count, bounds, baseY, color = 0x5da644) {
  const geo = new THREE.ConeGeometry(0.045, 0.22, 4);
  geo.translate(0, 0.11, 0);
  const inst = new THREE.InstancedMesh(geo, mat(color), count);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < count; i++) {
    const cx = bounds.minX + rng() * (bounds.maxX - bounds.minX);
    const cz = bounds.minZ + rng() * (bounds.maxZ - bounds.minZ);
    // Keep hero patio/drum/scorch clearing free of grass tufts poking through dirt or decals
    if (Math.hypot(cx - 0.5, cz) < 2.6) continue;
    dummy.position.set(cx, baseY, cz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    const sc = 0.75 + rng() * 0.7;
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.5), sc);
    dummy.updateMatrix();
    inst.setMatrixAt(placed++, dummy.matrix);
  }
  inst.count = placed;
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  return inst;
}

function buildBackyard(group, rng) {
  const grassMat = mat(0xffffff, { map: tileTex(createGrassTexture(), 6, 6) });
  addBox(group, 26, 0.4, 22, 0, GROUND_Y - 0.2, -2.5, grassMat, false);

  const fenceZ = -4.8;
  const woodMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#c48f5a" }), 2, 1) });
  const postMat = mat(0x9e6d41);
  for (let x = -8.4; x <= 8.4; x += 0.42) {
    addBox(group, 0.36, 3.25, 0.08, x, GROUND_Y + 1.625, fenceZ, woodMat, { extrude: 0.008, creases: true });
  }
  addBox(group, 17.4, 0.12, 0.16, 0, GROUND_Y + 3.28, fenceZ, postMat, { extrude: 0.01 });
  for (let x = -8.4; x <= 8.4; x += 2.8) {
    addBox(group, 0.18, 3.42, 0.18, x, GROUND_Y + 1.71, fenceZ - 0.05, postMat, { extrude: 0.01 });
  }

  const houseX = 1.6;
  const houseZ = -8.2;
  const clapMat = mat(0xebe3d3);
  addBox(group, 7.6, 3.6, 4.4, houseX, GROUND_Y + 1.8, houseZ, clapMat, { extrude: 0.014 });
  for (let i = 1; i <= 7; i++) {
    addBox(group, 7.64, 0.05, 0.06, houseX, GROUND_Y + i * 0.45, houseZ + 2.22, mat(0xd8ceb8), false);
  }
  addGableRoof(group, 8.2, 2.2, 4.8, houseX, GROUND_Y + 3.6, houseZ, mat(0x525d6b), mat(0xf4f0e6), { extrude: 0.014 });
  const brickMat = mat(0xffffff, { map: tileTex(createBrickTexture(), 1.5, 2) });
  addBox(group, 0.72, 1.9, 0.72, houseX + 2.2, GROUND_Y + 5.1, houseZ - 0.5, brickMat, { extrude: 0.011 });
  addBox(group, 0.86, 0.14, 0.86, houseX + 2.2, GROUND_Y + 6.08, houseZ - 0.5, mat(0x6e6a66), { extrude: 0.009 });

  const frameMat = mat(0xf7f5ef);
  const glassMat = mat(0x7fb4d9);
  addWindowFrame(group, 1.25, 1.35, houseX - 1.9, GROUND_Y + 2.25, houseZ + 2.21, frameMat, glassMat, 2, 2);
  addWindowFrame(group, 1.25, 1.35, houseX + 1.9, GROUND_Y + 2.25, houseZ + 2.21, frameMat, glassMat, 2, 2);
  addWindowFrame(group, 0.9, 0.9, houseX, GROUND_Y + 4.45, houseZ + 2.41, frameMat, glassMat, 2, 2);

  addBush(group, -4.6, GROUND_Y, -3.9, 1.15, 0x4c9442, rng);
  addBush(group, -2.7, GROUND_Y, -4.15, 0.88, 0x5aa64b, rng);
  addBush(group, 4.4, GROUND_Y, -3.95, 1.1, 0x4b8f44, rng);
  addTree(group, -5.8, GROUND_Y, -6.9, 1.35, 0x437a3d, rng);
  addGrassTufts(group, rng, 95, { minX: -7.5, maxX: 7.5, minZ: -4.2, maxZ: 2.6 }, GROUND_Y);
}

function buildDollhouse(group) {
  const z = -2.4;
  const plinthMat = mat(0x3a8c8c);
  const floorMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#c9935b" }), 3, 1.5) });
  const wallOuter = mat(0xf2e4ce);
  const wallTop = mat(0xdbe8ef);
  const wallBot = mat(0xf4e3c8);
  const trimMat = mat(0xf7f3ea);

  addBox(group, 8.6, 0.45, 3.2, 0, GROUND_Y - 0.225, z, plinthMat, { extrude: 0.013 });
  addBox(group, 7.8, 0.14, 2.5, 0, GROUND_Y + 0.07, z, floorMat, { extrude: 0.01 });
  addBox(group, 7.8, 0.14, 2.5, 0, GROUND_Y + 2.45, z, floorMat, { extrude: 0.01 });

  addBox(group, 7.8, 2.35, 0.16, 0, GROUND_Y + 1.28, z - 1.18, wallBot, { extrude: 0.01 });
  addBox(group, 7.8, 2.35, 0.16, 0, GROUND_Y + 3.68, z - 1.18, wallTop, { extrude: 0.01 });
  addBox(group, 0.22, 4.86, 2.55, -3.9, GROUND_Y + 2.43, z, wallOuter, { extrude: 0.012 });
  addBox(group, 0.22, 4.86, 2.55, 3.9, GROUND_Y + 2.43, z, wallOuter, { extrude: 0.012 });
  addBox(group, 0.16, 2.35, 2.3, 0.2, GROUND_Y + 1.28, z - 0.05, wallOuter, { extrude: 0.01 });
  addBox(group, 0.16, 2.35, 2.3, -0.8, GROUND_Y + 3.68, z - 0.05, wallOuter, { extrude: 0.01 });

  addGableRoof(group, 8.8, 1.9, 2.9, 0, GROUND_Y + 4.86, z, mat(0xb85848), trimMat, { extrude: 0.014 });

  addWindowFrame(group, 1.2, 1.15, -2.0, GROUND_Y + 1.45, z - 1.07, trimMat, mat(0x9bd2f2), 2, 2);
  addWindowFrame(group, 1.35, 1.15, 1.7, GROUND_Y + 3.75, z - 1.07, trimMat, mat(0x9bd2f2), 2, 2);

  addBox(group, 1.02, 1.85, 0.12, 2.15, GROUND_Y + 1.06, z - 1.06, trimMat, { extrude: 0.009 });
  addBox(group, 0.84, 1.72, 0.14, 2.15, GROUND_Y + 1.02, z - 1.04, mat(0x8c5a3c), { extrude: 0.008 });

  const stairMat = mat(0xa8764a);
  for (let i = 0; i < 8; i++) {
    addBox(group, 0.72, 0.14, 0.28, -1.9 + i * 0.24, GROUND_Y + 0.28 + i * 0.27, z - 0.78, stairMat, {
      extrude: 0.008,
    });
  }
}

function buildUndergroundCutaway(group, rng) {
  const frontZ = 1.2;
  const depth = 5.6;
  const midZ = frontZ - depth * 0.5;
  const grassMat = mat(0xffffff, { map: tileTex(createGrassTexture(), 5, 3) });
  addBox(group, 14, 0.24, depth, 0, GROUND_Y - 0.12, midZ, grassMat, { extrude: 0.01 });

  const fenceMat = mat(0xc28e5a);
  for (let x = -5.6; x <= 5.6; x += 0.52) {
    addBox(group, 0.18, 0.95, 0.06, x, GROUND_Y + 0.475, -1.6, fenceMat, { extrude: 0.008 });
  }
  addBox(group, 11.6, 0.09, 0.09, 0, GROUND_Y + 0.72, -1.6, fenceMat, { extrude: 0.008 });

  addBox(group, 14, 0.7, depth, 0, GROUND_Y - 0.59, midZ, mat(0x6b4730), { extrude: 0.01 });
  addBox(group, 14, 1.05, depth, 0, GROUND_Y - 1.465, midZ, mat(0x8c6244), { extrude: 0.01 });
  addBox(group, 14, 1.15, depth, 0, GROUND_Y - 2.565, midZ, mat(0x5b5d63), { extrude: 0.01 });

  const pebbleMat = mat(0x9a978f);
  for (let i = 0; i < 22; i++) {
    const r = 0.07 + rng() * 0.09;
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), pebbleMat);
    p.position.set(-5.8 + rng() * 11.6, GROUND_Y - 0.45 - rng() * 2.1, frontZ + 0.01);
    p.scale.set(1.2, 0.78, 0.55);
    ink(p, { extrude: 0.008, hull: true, creases: false });
    group.add(p);
  }

  const rootMat = mat(0x543823);
  for (let i = 0; i < 5; i++) {
    const rx = -4.2 + i * 2.1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, GROUND_Y - 0.22, frontZ + 0.04),
      new THREE.Vector3(rx + (rng() - 0.5) * 0.55, GROUND_Y - 0.75, frontZ + 0.06),
      new THREE.Vector3(rx + (rng() - 0.5) * 0.85, GROUND_Y - 1.35, frontZ + 0.04),
    ]);
    const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.032, 6, false), rootMat);
    ink(root, { extrude: 0.008, hull: true, creases: false });
    group.add(root);
  }

  const waterMat = mat(0x3ea6e0, { transparent: true, opacity: 0.72 });
  addBox(group, 5.2, 0.72, 0.36, -2.4, GROUND_Y - 2.38, frontZ - 0.06, waterMat, { extrude: 0.009 });

  const unitX = 2.6;
  const unitY = GROUND_Y - 1.55;
  addBox(group, 1.35, 1.1, 0.65, unitX, unitY, frontZ - 0.1, mat(0x7c909c), { extrude: 0.012, hull: true });
  addBox(group, 0.95, 0.26, 0.08, unitX, unitY + 0.22, frontZ + 0.24, mat(0x3c4b54), { extrude: 0.008 });
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(unitX - 0.68, unitY - 0.15, frontZ + 0.05),
    new THREE.Vector3(unitX - 1.55, unitY - 0.15, frontZ + 0.05),
    new THREE.Vector3(unitX - 1.85, unitY - 0.42, frontZ + 0.05),
    new THREE.Vector3(unitX - 1.85, GROUND_Y - 2.32, frontZ + 0.05),
  ]);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 16, 0.075, 8, false), mat(0xb8c2c7));
  ink(pipe, { extrude: 0.009, hull: true, creases: false });
  group.add(pipe);
}

function buildWorkbenchPegboard(group) {
  const benchMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#b87646" }), 3, 2) });
  addBox(group, 11.5, 0.36, 5.2, 0, GROUND_Y - 0.18, -0.2, benchMat, { extrude: 0.012 });

  const matTex = tileTex(createCuttingMatTexture(), 1, 1);
  addBox(group, 5.4, 0.024, 3.1, 0, GROUND_Y + 0.012, 0.2, mat(0xffffff, { map: matTex }), {
    extrude: 0.008,
    castShadow: false,
  });

  const pegZ = -2.45;
  const pegMat = mat(0xffffff, { map: tileTex(createPegboardTexture(), 4, 2.5) });
  addBox(group, 11.4, 4.8, 0.14, 0, GROUND_Y + 2.4, pegZ, pegMat, { extrude: 0.011 });
  addBox(group, 11.5, 0.22, 0.2, 0, GROUND_Y + 0.11, pegZ + 0.05, mat(0x6e4a30), { extrude: 0.009 });
  addBox(group, 4.4, 0.16, 0.72, -2.5, GROUND_Y + 2.85, pegZ + 0.38, mat(0xa86f44), { extrude: 0.01 });

  const steel = mat(0x9ca5ad);
  const gripRed = mat(0xc74438);
  const gripYel = mat(0xe0b23a);

  addBox(group, 0.14, 1.05, 0.06, 1.2, GROUND_Y + 2.15, pegZ + 0.12, steel, { extrude: 0.009, hull: true });
  addCyl(group, 0.16, 0.16, 0.07, 10, 1.2, GROUND_Y + 2.72, pegZ + 0.12, steel, { extrude: 0.009 }).rotation.x = Math.PI * 0.5;

  addCyl(group, 0.07, 0.07, 0.42, 8, 2.05, GROUND_Y + 2.55, pegZ + 0.12, gripRed, { extrude: 0.009, hull: true });
  addCyl(group, 0.025, 0.025, 0.56, 8, 2.05, GROUND_Y + 2.06, pegZ + 0.12, steel, { extrude: 0.008 });

  addBox(group, 0.13, 0.98, 0.08, 2.95, GROUND_Y + 2.02, pegZ + 0.12, gripYel, { extrude: 0.009, hull: true });
  addBox(group, 0.62, 0.22, 0.18, 2.95, GROUND_Y + 2.56, pegZ + 0.14, steel, { extrude: 0.01, hull: true });
}

function buildInteriorRoom(group) {
  const floorMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#c7925e" }), 5, 4) });
  addBox(group, 14, 0.3, 10, 0, GROUND_Y - 0.15, -0.5, floorMat, false);

  const wallZ = -3.4;
  addBox(group, 14, 6.2, 0.24, 0, GROUND_Y + 3.1, wallZ, mat(0xcce2f0), false);
  addBox(group, 14, 0.24, 0.08, 0, GROUND_Y + 0.12, wallZ + 0.14, mat(0xf5f2eb), { extrude: 0.008 });

  const winX = -2.4;
  const winY = GROUND_Y + 3.05;
  addWindowFrame(group, 2.3, 2.0, winX, winY, wallZ + 0.14, mat(0xf7f5ef), mat(0x9bd3f5), 2, 2);
  for (let i = 0; i < 6; i++) {
    addBox(group, 2.18, 0.04, 0.06, winX, winY + 0.85 - i * 0.13, wallZ + 0.2, mat(0xebe7de), false);
  }

  addBox(group, 1.55, 1.2, 0.09, 2.5, GROUND_Y + 3.1, wallZ + 0.16, mat(0x524034), { extrude: 0.01 });
  addBox(group, 1.32, 0.98, 0.05, 2.5, GROUND_Y + 3.1, wallZ + 0.2, mat(0xf2e8d5), false);
  addBox(group, 0.56, 0.42, 0.06, 2.35, GROUND_Y + 3.18, wallZ + 0.21, mat(0xd97352), false);

  addBox(group, 4.8, 0.03, 2.9, 0.2, GROUND_Y + 0.015, -0.7, mat(0xd9c2a3), { extrude: 0.008, castShadow: false });
  addBox(group, 4.2, 0.036, 2.3, 0.2, GROUND_Y + 0.018, -0.7, mat(0xbf6f52), false);

  const sofa = new THREE.Group();
  sofa.position.set(0.3, GROUND_Y, -2.35);
  const fabric = mat(0x4f7c8a);
  const legMat = mat(0x5e3f2b);
  addBox(sofa, 3.3, 0.42, 1.25, 0, 0.42, 0, fabric, { extrude: 0.013, hull: true });
  for (const cx of [-0.78, 0.78]) {
    addBox(sofa, 1.48, 0.24, 1.1, cx, 0.74, 0.06, mat(0x5a8a99), { extrude: 0.012, hull: true });
    addBox(sofa, 1.44, 0.88, 0.28, cx, 1.15, -0.44, fabric, { extrude: 0.013, hull: true });
  }
  for (const ax of [-1.62, 1.62]) {
    addBox(sofa, 0.32, 0.78, 1.26, ax, 0.72, 0, fabric, { extrude: 0.013, hull: true });
    addCyl(sofa, 0.06, 0.04, 0.22, 8, ax * 0.9, 0.11, 0.46, legMat, { extrude: 0.008 });
    addCyl(sofa, 0.06, 0.04, 0.22, 8, ax * 0.9, 0.11, -0.46, legMat, { extrude: 0.008 });
  }
  group.add(sofa);
}

function buildUrbanStreet(group) {
  addBox(group, 22, 0.3, 6.2, 0, GROUND_Y - 0.15, 1.1, mat(0x454952), false);
  for (let x = -8.5; x <= 8.5; x += 2.2) {
    addBox(group, 1.1, 0.02, 0.16, x, GROUND_Y + 0.01, 0.85, mat(0xe8c348), false);
  }

  const slabMat = mat(0xffffff, { map: tileTex(createConcreteSlabTexture(), 5, 1.5) });
  addBox(group, 22, 0.18, 2.6, 0, GROUND_Y + 0.05, -3.2, slabMat, { extrude: 0.009 });
  addBox(group, 22, 0.18, 0.22, 0, GROUND_Y + 0.05, -1.9, mat(0x9a9e9b), { extrude: 0.01 });

  const bldgZ = -5.7;
  addBox(group, 12.6, 2.8, 2.8, 0, GROUND_Y + 1.54, bldgZ, mat(0x3e6b73), { extrude: 0.013 });
  addWindowFrame(group, 3.6, 1.85, -2.5, GROUND_Y + 1.55, bldgZ + 1.41, mat(0x28383d), mat(0x8ec3d9), 3, 1);
  addWindowFrame(group, 3.6, 1.85, 2.5, GROUND_Y + 1.55, bldgZ + 1.41, mat(0x28383d), mat(0x8ec3d9), 3, 1);
  addBox(group, 1.25, 2.2, 0.14, 0, GROUND_Y + 1.24, bldgZ + 1.38, mat(0x2d4a50), { extrude: 0.01 });

  const brickMat = mat(0xffffff, { map: tileTex(createBrickTexture(), 4, 2) });
  addBox(group, 12.6, 3.1, 2.8, 0, GROUND_Y + 4.49, bldgZ, brickMat, { extrude: 0.013 });
  addBox(group, 13.0, 0.32, 3.1, 0, GROUND_Y + 6.14, bldgZ + 0.08, mat(0xc7c2b6), { extrude: 0.012 });

  for (let i = 0; i < 12; i++) {
    const stripe = addBox(
      group,
      0.72,
      0.12,
      1.15,
      -3.96 + i * 0.72,
      GROUND_Y + 2.75,
      bldgZ + 1.9,
      mat(i % 2 === 0 ? 0xc94d3f : 0xf2ece1),
      { extrude: 0.008 }
    );
    stripe.rotation.x = 0.28;
  }

  for (const bx of [-4.2, -1.6, 1.6, 4.2]) {
    addCyl(group, 0.11, 0.12, 0.85, 10, bx, GROUND_Y + 0.56, -2.15, mat(0x3c434a), {
      extrude: 0.012,
      hull: true,
      creases: false,
    });
  }

  const lampX = 5.4;
  addCyl(group, 0.07, 0.11, 4.4, 8, lampX, GROUND_Y + 2.34, -2.25, mat(0x32383e), { extrude: 0.011, hull: true });
  addBox(group, 1.15, 0.09, 0.09, lampX - 0.52, GROUND_Y + 4.46, -2.25, mat(0x32383e), { extrude: 0.009 });
  addBox(group, 0.42, 0.16, 0.24, lampX - 1.0, GROUND_Y + 4.35, -2.25, mat(0xf7e6a1), { extrude: 0.009 });
}

function buildRuralStorm(group) {
  const grassMat = mat(0xffffff, { map: tileTex(createGrassTexture({ base: "#5d7a4a", dark: "#486139", light: "#73915d" }), 7, 6) });
  addBox(group, 30, 0.4, 24, 0, GROUND_Y - 0.2, -3.5, grassMat, false);

  addBox(group, 30, 0.04, 2.7, 0, GROUND_Y + 0.02, -0.35, mat(0x42474d), { extrude: 0.008, castShadow: false });
  for (let x = -11; x <= 11; x += 2.4) {
    addBox(group, 1.2, 0.05, 0.14, x, GROUND_Y + 0.025, -0.35, mat(0xd9b84c), false);
  }

  const fenceMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#826346" }), 2, 1) });
  for (let x = -10.5; x <= 10.5; x += 2.1) {
    addBox(group, 0.14, 1.1, 0.14, x, GROUND_Y + 0.55, -2.6, fenceMat, { extrude: 0.009 });
  }
  addBox(group, 21.4, 0.09, 0.07, 0, GROUND_Y + 0.86, -2.6, fenceMat, { extrude: 0.008 });
  addBox(group, 21.4, 0.09, 0.07, 0, GROUND_Y + 0.46, -2.6, fenceMat, { extrude: 0.008 });

  const barnX = -1.6;
  const barnZ = -6.8;
  addBox(group, 5.4, 3.1, 4.2, barnX, GROUND_Y + 1.55, barnZ, mat(0x9e342c), { extrude: 0.015, hull: true });
  addGableRoof(group, 5.9, 2.0, 4.5, barnX, GROUND_Y + 3.1, barnZ, mat(0x4c5259), mat(0xe8e2d5), {
    extrude: 0.014,
    hull: true,
  });
  addBox(group, 1.75, 2.1, 0.12, barnX, GROUND_Y + 1.05, barnZ + 2.12, mat(0xe8e2d5), { extrude: 0.01 });
  addBox(group, 1.52, 1.88, 0.14, barnX, GROUND_Y + 1.05, barnZ + 2.14, mat(0x852922), false);

  const siloX = barnX + 3.85;
  addCyl(group, 1.02, 1.02, 4.7, 14, siloX, GROUND_Y + 2.35, barnZ - 0.3, mat(0xc2c5c9), {
    extrude: 0.014,
    hull: true,
    creases: false,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.03, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mat(0x6e7680)
  );
  dome.position.set(siloX, GROUND_Y + 4.7, barnZ - 0.3);
  ink(dome, { extrude: 0.013, hull: true, creases: false });
  group.add(dome);
}

function buildParkYard(group, rng) {
  const grassMat = mat(0xffffff, { map: tileTex(createGrassTexture(), 7, 7) });
  addBox(group, 26, 0.4, 22, 0, GROUND_Y - 0.2, -2.5, grassMat, false);

  const walkMat = mat(0xffffff, { map: tileTex(createConcreteSlabTexture(), 2, 1) });
  for (let i = -5; i <= 5; i++) {
    const t = i / 5;
    const wx = t * 8.2;
    const wz = Math.sin(t * 1.65) * 1.15 - 0.15;
    const slab = addBox(group, 1.55, 0.05, 1.75, wx, GROUND_Y + 0.025, wz, walkMat, {
      extrude: 0.008,
      castShadow: false,
    });
    slab.rotation.y = -Math.cos(t * 1.65) * 0.24;
  }

  const bench = new THREE.Group();
  bench.position.set(0.4, GROUND_Y, -2.35);
  const slatMat = mat(0xffffff, { map: tileTex(createWoodPlankTexture({ base: "#b87b48" }), 2, 1) });
  const ironMat = mat(0x383e45);
  for (const lz of [-0.22, 0.02, 0.24]) addBox(bench, 2.3, 0.07, 0.18, 0, 0.54, lz, slatMat, { extrude: 0.01, hull: true });
  for (const by of [0.84, 1.08]) {
    const back = addBox(bench, 2.3, 0.16, 0.07, 0, by, -0.34, slatMat, { extrude: 0.01, hull: true });
    back.rotation.x = -0.18;
  }
  for (const lx of [-0.95, 0.95]) {
    addBox(bench, 0.09, 0.54, 0.62, lx, 0.27, 0, ironMat, { extrude: 0.01, hull: true });
    addBox(bench, 0.09, 0.68, 0.09, lx, 0.86, -0.32, ironMat, { extrude: 0.01 });
  }
  group.add(bench);

  addBush(group, -4.6, GROUND_Y, -2.9, 1.15, 0xd97d34, rng);
  addBush(group, -2.8, GROUND_Y, -3.5, 0.95, 0x54a346, rng);
  addBush(group, 3.8, GROUND_Y, -3.2, 1.1, 0xc95d38, rng);
  addBush(group, 5.4, GROUND_Y, -2.8, 0.9, 0x4e9942, rng);

  addTree(group, -5.8, GROUND_Y, -5.4, 1.25, 0x4e9c46, rng);
  addTree(group, 5.6, GROUND_Y, -5.8, 1.35, 0xdf8e3b, rng);
  addGrassTufts(group, rng, 70, { minX: -7.5, maxX: 7.5, minZ: -5.0, maxZ: 2.2 }, GROUND_Y, 0x61ad45);
}

const BUILDERS = {
  backyard: buildBackyard,
  dollhouse: buildDollhouse,
  underground_cutaway: buildUndergroundCutaway,
  workbench_pegboard: buildWorkbenchPegboard,
  interior_room: buildInteriorRoom,
  urban_street: buildUrbanStreet,
  rural_storm: buildRuralStorm,
  park_yard: buildParkYard,
};

export function buildStageArchetype(archetype = "backyard", config = {}) {
  const key = BUILDERS[archetype] ? archetype : "backyard";
  const defaultTod = key === "rural_storm" ? "storm" : "day";
  const tod = SKY_HEX[config.timeOfDay] !== undefined ? config.timeOfDay : defaultTod;
  const skyHex = config.skyHex ?? ARCHETYPE_SKY[key]?.[tod] ?? SKY_HEX[tod];
  const group = new THREE.Group();
  group.name = `stage_${key}`;
  const rng = createRng(hashSeed(key, Number.isFinite(config.seed) ? config.seed : 1337));
  BUILDERS[key](group, rng, config);
  return { group, skyHex, groundY: GROUND_Y };
}
