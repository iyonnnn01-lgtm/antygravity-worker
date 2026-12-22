import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import {
  createWoodPlankTexture,
  createGrassTexture,
  createPegboardTexture,
  createCuttingMatTexture,
  createBrickTexture,
  createConcreteSlabTexture,
} from "../shaders/procedural-textures.js";

/**
 * 8-archetype stage factory distilled from all 15 analyzed codebruh reference Shorts:
 * 'backyard', 'dollhouse', 'underground_cutaway', 'workbench_pegboard',
 * 'interior_room', 'urban_street', 'rural_storm', 'park_yard'.
 * Every large surface (>10% viewport) uses deterministic procedural CanvasTextures + receiveShadow.
 */

function box(w, h, d, color, opts = {}) {
  const mat = createToonMaterial({
    color: opts.map ? 0xffffff : color,
    map: opts.map || null,
    opacity: opts.opacity ?? 1,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  addInkOutline(m, {
    hull: Boolean(opts.hull),
    creases: opts.creases !== false,
    thickness: opts.thickness ?? 0.018,
    castShadow: opts.castShadow ?? false,
  });
  m.receiveShadow = opts.receiveShadow !== false;
  return m;
}

function getSkyHex(archetype, timeOfDay = "day") {
  if (timeOfDay === "night") return 0x2a3650;
  if (timeOfDay === "dusk") return 0xde9e79;
  if (timeOfDay === "storm" || archetype === "rural_storm") return 0x9aa3a0;
  if (archetype === "dollhouse") return 0xa599bb;
  if (archetype === "workbench_pegboard") return 0xd6c8b2;
  if (archetype === "interior_room") return 0x7eaad0;
  if (archetype === "park_yard") return 0xb9d8e8;
  return 0xb9d8e8;
}

function addFence(group, width, z, yBase) {
  const fenceTex = createWoodPlankTexture({ base: "#cc9f72", seam: "#5c4331", planks: 4, vertical: true, repeatX: 1, repeatY: 1, seed: 71 });
  const slatCount = Math.floor(width / 0.88);
  const slatGeo = new THREE.BoxGeometry(0.84, 3.25, 0.14);
  for (let i = 0; i < slatCount; i++) {
    const shade = [0xffffff, 0xfbf2e6, 0xf5e8d8][i % 3];
    const s = new THREE.Mesh(slatGeo, createToonMaterial({ color: shade, map: fenceTex }));
    s.castShadow = true;
    s.receiveShadow = true;
    addInkOutline(s, { hull: false, creases: true, thickness: 0.01, castShadow: true });
    s.position.set(-width / 2 + i * 0.88 + 0.44, yBase + 1.62, z);
    group.add(s);
  }
  const railTex = createWoodPlankTexture({ base: "#b4865b", seam: "#563f2c", planks: 2, vertical: false, repeatX: 5, repeatY: 1, seed: 79 });
  for (const ry of [0.85, 2.6]) {
    const r = box(width, 0.22, 0.22, 0xffffff, { map: railTex, castShadow: true });
    r.position.set(0, yBase + ry, z + 0.1);
    group.add(r);
  }
  // Top fence cap beam for finished carpentry look
  const cap = box(width, 0.16, 0.28, 0xffffff, { map: railTex, castShadow: true });
  cap.position.set(0, yBase + 3.28, z + 0.02);
  group.add(cap);
}

function addGrassTufts(group, groundY, count = 140) {
  const bladeGeo = new THREE.ConeGeometry(0.065, 0.36, 4);
  bladeGeo.translate(0, 0.18, 0);
  const bladeMat = createToonMaterial({ color: 0x627c3d, bands: 2 });
  const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, count);
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let a = 9001;
  const rng = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    // Cluster along fence base and yard perimeter around patio
    const inBack = i < count * 0.55;
    const x = inBack ? (rng() - 0.5) * 18 : (rng() > 0.5 ? 1 : -1) * (3.7 + rng() * 5.2);
    const z = inBack ? -4.4 + rng() * 1.4 : -3.8 + rng() * 9.5;
    dummy.position.set(x, groundY, z);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.32);
    const sc = 0.75 + rng() * 0.85;
    dummy.scale.set(sc, sc * (0.8 + rng() * 0.5), sc);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  group.add(inst);
}

function addMultiLobeBush(group, x, y, z, color = 0x6c8846, scale = 1.0) {
  const b = new THREE.Group();
  const lobes = [
    [0, 0.55, 0, 0.72],
    [-0.58, 0.42, 0.18, 0.52],
    [0.56, 0.44, -0.1, 0.55],
    [0.12, 0.85, -0.18, 0.48],
  ];
  for (const [lx, ly, lz, r] of lobes) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), createToonMaterial({ color, bands: 3 }));
    addInkOutline(m, { hull: true, thickness: 0.025, castShadow: true });
    m.receiveShadow = true;
    m.position.set(lx, ly, lz);
    b.add(m);
  }
  b.position.set(x, y, z);
  b.scale.setScalar(scale);
  group.add(b);
}

function addBackyardHouseBackdrop(group, groundY) {
  // Subtle cream clapboard house wall + roofline rising above the wooden fence
  const house = box(14, 5.2, 4.0, 0xe3d4bc, { castShadow: false });
  house.position.set(-2.5, groundY + 4.4, -8.8);
  group.add(house);

  const roof = box(15.2, 0.85, 5.0, 0x96604e, { castShadow: false });
  roof.position.set(-2.5, groundY + 7.1, -8.6);
  group.add(roof);

  // Simple framed window so upper third feels inhabited
  for (const wx of [-5.2, -0.4]) {
    const frame = box(1.8, 1.5, 0.18, 0xf4ede0, { creases: true });
    frame.position.set(wx, groundY + 4.8, -6.75);
    const pane = box(1.42, 1.12, 0.22, 0x7eaad0, { creases: true });
    pane.position.set(wx, groundY + 4.8, -6.72);
    group.add(frame, pane);
  }
}

export function buildStageArchetype(archetype = "backyard", config = {}) {
  const { timeOfDay = "day" } = config;
  const group = new THREE.Group();
  const groundY = -1.2;
  const skyHex = getSkyHex(archetype, timeOfDay);

  switch (archetype) {
    case "dollhouse": {
      const floorTex = createWoodPlankTexture({ base: "#b68e64", planks: 6, repeatX: 2, repeatY: 1 });
      const base = box(14, 0.6, 8, 0x487e80, { hull: true });
      base.position.set(0, groundY - 0.3, -1);
      group.add(base);
      const backWall = box(12, 6.2, 0.3, 0xdda075);
      backWall.position.set(0, groundY + 3.1, -4.2);
      group.add(backWall);
      const floor = box(12, 0.24, 6.8, 0xffffff, { map: floorTex });
      floor.position.set(0, groundY + 0.12, -1);
      group.add(floor);
      const sideL = box(0.3, 6.2, 6.8, 0x7eaad0);
      sideL.position.set(-5.85, groundY + 3.1, -1);
      group.add(sideL);
      const midFloor = box(11.6, 0.22, 6.4, 0xffffff, { map: floorTex });
      midFloor.position.set(0, groundY + 3.1, -1);
      group.add(midFloor);
      break;
    }

    case "underground_cutaway": {
      addFence(group, 28, -5.5, 0.2);
      const grassTex = createGrassTexture({ repeatX: 6, repeatY: 2 });
      const grass = box(28, 0.45, 7, 0xffffff, { map: grassTex });
      grass.position.set(0, -0.05, -4.5);
      group.add(grass);
      const topsoil = box(24, 1.4, 5.4, 0x7d5d42);
      topsoil.position.set(0, -1.9, -1.2);
      group.add(topsoil);
      const subsoil = box(24, 2.8, 5.4, 0x5c432f);
      subsoil.position.set(0, -4.0, -1.2);
      group.add(subsoil);
      const water = box(11.5, 2.4, 4.4, 0x6095b2, { opacity: 0.48 });
      water.position.set(0, -0.45, -0.6);
      group.add(water);
      const filter = box(2.4, 2.2, 1.4, 0x5e8b67, { hull: true, castShadow: true });
      filter.position.set(-3.2, 1.3, -4.4);
      group.add(filter);
      break;
    }

    case "workbench_pegboard": {
      const pegTex = createPegboardTexture({ base: "#d6c8b2", hole: "#73614e", repeatX: 4, repeatY: 2.5 });
      const peg = box(28, 16, 0.3, 0xffffff, { map: pegTex, creases: false });
      peg.position.set(0, 4.8, -5.8);
      group.add(peg);

      // Wooden baseboard rail where pegboard meets workbench
      const railTex = createWoodPlankTexture({ base: "#8e6946", planks: 1, repeatX: 4, repeatY: 1 });
      const trim = box(28, 0.42, 0.42, 0xffffff, { map: railTex });
      trim.position.set(0, groundY + 0.16, -5.58);
      group.add(trim);

      // Subtle low-contrast hung workshop tools on the pegboard
      const toolCol = 0x87929e;
      const wrench = box(0.24, 1.9, 0.12, toolCol, { creases: true });
      wrench.position.set(-3.2, 2.2, -5.55);
      const wrenchHead = box(0.56, 0.42, 0.12, toolCol, { creases: true });
      wrenchHead.position.set(-3.2, 3.1, -5.55);
      const driverHandle = box(0.26, 0.72, 0.16, 0xb86646, { creases: true });
      driverHandle.position.set(2.9, 2.6, -5.52);
      const driverShaft = box(0.08, 1.15, 0.08, toolCol, { creases: true });
      driverShaft.position.set(2.9, 1.7, -5.52);
      const shelf = box(4.6, 0.22, 0.9, 0xffffff, { map: railTex });
      shelf.position.set(0.2, 3.55, -5.28);
      group.add(wrench, wrenchHead, driverHandle, driverShaft, shelf);

      // Rich cedar plank workbench tabletop
      const benchTex = createWoodPlankTexture({ base: "#b89068", seam: "#4f3a29", planks: 4, vertical: false, repeatX: 3, repeatY: 2, seed: 88 });
      const bench = box(24, 0.48, 12.5, 0xffffff, { map: benchTex, creases: true });
      bench.position.set(0, groundY - 0.24, 0.2);
      group.add(bench);

      // Teal-green self-healing cutting mat with crisp white grid
      const matTex = createCuttingMatTexture({ base: "#3b765b" });
      const mat = box(4.4, 0.08, 3.6, 0xffffff, { map: matTex, creases: true });
      mat.position.set(0, groundY + 0.04, -0.35);
      group.add(mat);
      break;
    }

    case "interior_room": {
      const floorTex = createWoodPlankTexture({ base: "#9e7756", planks: 6, repeatX: 4, repeatY: 3 });
      const wall = box(26, 14, 0.35, 0x7eaad0);
      wall.position.set(0, 4.5, -5.6);
      group.add(wall);
      const floor = box(26, 0.28, 18, 0xffffff, { map: floorTex });
      floor.position.set(0, groundY - 0.14, 1);
      group.add(floor);
      const sofa = box(5.2, 1.5, 2.1, 0xc86f7e, { hull: true, castShadow: true });
      sofa.position.set(-2.4, groundY + 0.75, -3.5);
      group.add(sofa);
      const rug = box(7.5, 0.08, 4.6, 0x487577);
      rug.position.set(0, groundY + 0.04, 0.2);
      group.add(rug);
      break;
    }

    case "urban_street": {
      const brickTex = createBrickTexture({ repeatX: 4, repeatY: 2 });
      const slabTex = createConcreteSlabTexture({ repeatX: 5, repeatY: 3 });

      // Lower storefront facade (muted slate-teal) + framed storefront window
      const store = box(28, 5.4, 1.0, 0x5e7b7a, { creases: true });
      store.position.set(0, groundY + 2.7, -5.2);
      group.add(store);
      const plinth = box(28, 0.52, 1.15, 0x86827a, { creases: true });
      plinth.position.set(0, groundY + 0.26, -5.15);
      group.add(plinth);
      const windowFrame = box(4.2, 3.0, 0.2, 0xd8d2c6, { creases: true });
      windowFrame.position.set(3.4, groundY + 2.6, -4.68);
      const windowGlass = box(3.75, 2.55, 0.22, 0x7ea6b8, { creases: true });
      windowGlass.position.set(3.4, groundY + 2.6, -4.66);
      group.add(windowFrame, windowGlass);

      // Upper weathered brick masonry wall
      const brick = box(28, 6.2, 1.15, 0xffffff, { map: brickTex, creases: true });
      brick.position.set(0, groundY + 8.5, -5.1);
      group.add(brick);
      const cornice = box(28.4, 0.36, 1.5, 0x8d877d, { creases: true });
      cornice.position.set(0, groundY + 5.45, -4.95);
      group.add(cornice);

      // Weathered concrete sidewalk slab + curb
      const walk = box(28, 0.26, 11.4, 0xffffff, { map: slabTex, creases: true });
      walk.position.set(0, groundY - 0.13, 0.4);
      group.add(walk);
      const curb = box(28, 0.32, 0.45, 0x9e988e, { creases: true });
      curb.position.set(0, groundY - 0.15, 6.1);
      group.add(curb);

      const road = box(32, 0.2, 6.2, 0x60656c, { creases: false });
      road.position.set(0, groundY - 0.28, 9.2);
      group.add(road);
      const line = box(30, 0.04, 0.2, 0xd9b44a, { creases: false });
      line.position.set(0, groundY - 0.16, 7.6);
      group.add(line);

      // Subtle urban props (metal bollard + lamp post edge)
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.1, 12), createToonMaterial({ color: 0x4f565e }));
      addInkOutline(bollard, { hull: true, thickness: 0.03, castShadow: true });
      bollard.position.set(-2.9, groundY + 0.55, 2.2);
      group.add(bollard);
      break;
    }

    case "rural_storm": {
      const grassTex = createGrassTexture({ base: "#899a60", dark: "#72824c", light: "#9eb072", repeatX: 10, repeatY: 10 });
      const field = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), createToonMaterial({ color: 0xffffff, map: grassTex }));
      field.rotation.x = -Math.PI / 2;
      field.position.y = groundY;
      field.receiveShadow = true;
      group.add(field);
      const road = box(8.5, 0.1, 70, 0x575b61);
      road.position.set(0, groundY + 0.05, 4);
      group.add(road);
      const stripe = box(0.24, 0.04, 68, 0xd9b44a, { creases: false });
      stripe.position.set(0, groundY + 0.11, 4);
      group.add(stripe);
      const barn = box(6.8, 4.4, 5.0, 0x9c544b, { hull: true, castShadow: true });
      barn.position.set(-7.5, groundY + 2.2, -12);
      group.add(barn);
      break;
    }

    case "park_yard": {
      const grassTex = createGrassTexture({ repeatX: 8, repeatY: 8 });
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), createToonMaterial({ color: 0xffffff, map: grassTex }));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      lawn.receiveShadow = true;
      group.add(lawn);
      const slabTex = createConcreteSlabTexture({ colors: ["#d1c8b4", "#c7bda8"], repeatX: 2, repeatY: 8 });
      const path = box(6.5, 0.12, 30, 0xffffff, { map: slabTex });
      path.position.set(0, groundY + 0.06, 2);
      group.add(path);
      const bushColors = [0x739150, 0xc97e49, 0xd6b258];
      for (let i = 0; i < 6; i++) {
        addMultiLobeBush(group, (i % 2 === 0 ? -1 : 1) * (4.8 + (i % 3) * 0.5), groundY, -4 - i * 1.4, bushColors[i % 3], 1.15);
      }
      break;
    }

    case "backyard":
    default: {
      const grassTex = createGrassTexture({ base: "#7b9453", dark: "#688244", light: "#8fa864", repeatX: 10, repeatY: 10 });
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), createToonMaterial({ color: 0xffffff, map: grassTex }));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      lawn.receiveShadow = true;
      group.add(lawn);
      addFence(group, 36, -4.8, groundY);
      addBackyardHouseBackdrop(group, groundY);
      addMultiLobeBush(group, 2.75, groundY, -3.75, 0x678343, 1.05);
      addMultiLobeBush(group, -3.4, groundY, -3.85, 0x708c4a, 0.92);
      addGrassTufts(group, groundY, 150);
      break;
    }
  }

  return { group, skyHex, groundY };
}
