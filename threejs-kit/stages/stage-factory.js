import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * 8-archetype stage factory distilled from all 15 analyzed codebruh reference Shorts:
 * 'backyard', 'dollhouse', 'underground_cutaway', 'workbench_pegboard',
 * 'interior_room', 'urban_street', 'rural_storm', 'park_yard'.
 */

function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), createToonMaterial({ color, opacity: opts.opacity ?? 1 }));
  addInkOutline(m, { hull: Boolean(opts.hull), creases: opts.creases !== false, thickness: opts.thickness ?? 0.024 });
  return m;
}

function getSkyHex(archetype, timeOfDay = "day") {
  if (timeOfDay === "night") return 0x1f2d4a;
  if (timeOfDay === "dusk") return 0xd88b68;
  if (timeOfDay === "storm" || archetype === "rural_storm") return 0x8d9996;
  if (archetype === "dollhouse") return 0x9c8cb9;
  if (archetype === "workbench_pegboard") return 0xcbbba0;
  if (archetype === "interior_room") return 0x5ca0d3;
  if (archetype === "park_yard") return 0x91c9ed;
  return 0x7ec4f2;
}

function addFence(group, width, z, yBase) {
  const slatCount = Math.floor(width / 0.72);
  const slatGeo = new THREE.BoxGeometry(0.64, 3.2, 0.14);
  for (let i = 0; i < slatCount; i++) {
    const shade = i % 2 === 0 ? 0xb58454 : 0xa9794b;
    const s = new THREE.Mesh(slatGeo, createToonMaterial({ color: shade }));
    addInkOutline(s, { hull: false, creases: true });
    s.position.set(-width / 2 + i * 0.72 + 0.36, yBase + 1.6, z);
    group.add(s);
  }
  for (const ry of [0.85, 2.5]) {
    const r = box(width, 0.24, 0.22, 0x946438);
    r.position.set(0, yBase + ry, z + 0.1);
    group.add(r);
  }
}

export function buildStageArchetype(archetype = "backyard", config = {}) {
  const { timeOfDay = "day" } = config;
  const group = new THREE.Group();
  const groundY = -1.2;
  const skyHex = getSkyHex(archetype, timeOfDay);

  switch (archetype) {
    case "dollhouse": {
      const base = box(14, 0.6, 8, 0x267b7e, { hull: true });
      base.position.set(0, groundY - 0.3, -1);
      group.add(base);
      const backWall = box(12, 6.2, 0.3, 0xeb9c67);
      backWall.position.set(0, groundY + 3.1, -4.2);
      group.add(backWall);
      const floor = box(12, 0.24, 6.8, 0xb88652);
      floor.position.set(0, groundY + 0.12, -1);
      group.add(floor);
      const sideL = box(0.3, 6.2, 6.8, 0x6aa8d8);
      sideL.position.set(-5.85, groundY + 3.1, -1);
      group.add(sideL);
      const midFloor = box(11.6, 0.22, 6.4, 0xb88652);
      midFloor.position.set(0, groundY + 3.1, -1);
      group.add(midFloor);
      break;
    }

    case "underground_cutaway": {
      addFence(group, 28, -5.5, 0.2);
      const grass = box(28, 0.45, 7, 0x5e9e3c);
      grass.position.set(0, -0.05, -4.5);
      group.add(grass);
      const topsoil = box(24, 1.4, 5.4, 0x7a5332);
      topsoil.position.set(0, -1.9, -1.2);
      group.add(topsoil);
      const subsoil = box(24, 2.8, 5.4, 0x593a21);
      subsoil.position.set(0, -4.0, -1.2);
      group.add(subsoil);
      const water = box(11.5, 2.4, 4.4, 0x4c8eb5, { opacity: 0.5 });
      water.position.set(0, -0.45, -0.6);
      group.add(water);
      const filter = box(2.4, 2.2, 1.4, 0x4f8a5b, { hull: true });
      filter.position.set(-3.2, 1.3, -4.4);
      group.add(filter);
      break;
    }

    case "workbench_pegboard": {
      const peg = box(28, 16, 0.3, 0xcbbba0);
      peg.position.set(0, 4.2, -5.8);
      group.add(peg);
      for (let i = -3; i <= 3; i++) {
        const plank = box(22, 0.38, 1.5, i % 2 === 0 ? 0xb68b60 : 0xa67c52);
        plank.position.set(0, groundY - 0.19, i * 1.54);
        group.add(plank);
      }
      // Subtle green PCB accent pad
      const pcb = box(3.6, 0.12, 2.8, 0x2f7d4e, { hull: true });
      pcb.position.set(0, groundY + 0.06, -0.4);
      group.add(pcb);
      break;
    }

    case "interior_room": {
      const wall = box(26, 14, 0.35, 0x5ca0d3);
      wall.position.set(0, 4.5, -5.6);
      group.add(wall);
      const floor = box(26, 0.28, 18, 0x9b6b43);
      floor.position.set(0, groundY - 0.14, 1);
      group.add(floor);
      const sofa = box(5.2, 1.5, 2.1, 0xd95f76, { hull: true });
      sofa.position.set(-2.4, groundY + 0.75, -3.5);
      group.add(sofa);
      const rug = box(7.5, 0.08, 4.6, 0x2e6a6e);
      rug.position.set(0, groundY + 0.04, 0.2);
      group.add(rug);
      break;
    }

    case "urban_street": {
      const store = box(26, 7.2, 1.0, 0x2d8582);
      store.position.set(0, 2.4, -5.2);
      group.add(store);
      const brick = box(26, 4.2, 1.15, 0xb96b4b);
      brick.position.set(0, 8.1, -5.1);
      group.add(brick);
      for (let x = -5; x <= 5; x++) {
        for (let z = -2; z <= 3; z++) {
          const t = box(2.05, 0.24, 2.05, (x + z) % 2 === 0 ? 0xc2b9a8 : 0xb3aa98);
          t.position.set(x * 2.1, groundY - 0.12, z * 2.1 - 0.6);
          group.add(t);
        }
      }
      const road = box(32, 0.2, 6.2, 0x5a6068);
      road.position.set(0, groundY - 0.14, 8.5);
      group.add(road);
      const line = box(30, 0.04, 0.2, 0xe8b828, { creases: false });
      line.position.set(0, groundY - 0.02, 7.2);
      group.add(line);
      break;
    }

    case "rural_storm": {
      const field = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), createToonMaterial({ color: 0x869e4e }));
      field.rotation.x = -Math.PI / 2;
      field.position.y = groundY;
      group.add(field);
      const road = box(8.5, 0.1, 70, 0x4e5258);
      road.position.set(0, groundY + 0.05, 4);
      group.add(road);
      const stripe = box(0.24, 0.04, 68, 0xe8b828, { creases: false });
      stripe.position.set(0, groundY + 0.11, 4);
      group.add(stripe);
      const barn = box(6.8, 4.4, 5.0, 0x9e443b, { hull: true });
      barn.position.set(-7.5, groundY + 2.2, -12);
      group.add(barn);
      break;
    }

    case "park_yard": {
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), createToonMaterial({ color: 0x5e9e3c }));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      group.add(lawn);
      const path = box(6.5, 0.12, 30, 0xd6c9a8);
      path.position.set(0, groundY + 0.06, 2);
      group.add(path);
      const bushColors = [0x5e9e3c, 0xd97834, 0xe2b33c];
      for (let i = 0; i < 6; i++) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 12), createToonMaterial({ color: bushColors[i % 3] }));
        addInkOutline(bush, { hull: true, thickness: 0.036 });
        bush.position.set((i % 2 === 0 ? -1 : 1) * (4.6 + (i % 3) * 0.6), groundY + 0.9, -4 - i * 1.4);
        group.add(bush);
      }
      break;
    }

    case "backyard":
    default: {
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), createToonMaterial({ color: 0x5e9e3c }));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      group.add(lawn);
      addFence(group, 36, -4.8, groundY);
      break;
    }
  }

  return { group, skyHex, groundY };
}
