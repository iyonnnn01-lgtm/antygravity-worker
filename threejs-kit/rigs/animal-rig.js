import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import { buildProceduralPlatypus } from "../procedural-models.js";

/**
 * Unified quadruped / small-animal rig factory covering species seen across the 15 Shorts:
 * 'platypus', 'tiger', 'cat', 'kitten', 'dog'.
 */

function part(geo, color, thickness = 0.048) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness });
}

function buildQuadruped({ bodyColor, stripeColor = null, earShape = "tri", size = 1.0, tailLen = 0.9 }) {
  const g = new THREE.Group();

  const body = part(new THREE.CapsuleGeometry(0.36, 0.82, 6, 14), bodyColor, 0.04);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.62, 0);
  g.add(body);

  if (stripeColor !== null) {
    for (let i = -1; i <= 1; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.055, 8, 20), createToonMaterial({ color: stripeColor, bands: 2 }));
      band.position.set(0, 0.62, i * 0.28);
      g.add(band);
    }
  }

  const head = part(new THREE.SphereGeometry(0.32, 18, 14), bodyColor, 0.045);
  head.position.set(0, 0.78, 0.72);
  g.add(head);

  // Ears
  const earGeo = earShape === "floppy" ? new THREE.CapsuleGeometry(0.08, 0.22, 4, 8) : new THREE.ConeGeometry(0.11, 0.24, 6);
  for (const side of [-1, 1]) {
    const ear = part(earGeo, bodyColor, 0.055);
    ear.position.set(side * 0.19, earShape === "floppy" ? 0.74 : 1.05, 0.68);
    if (earShape === "floppy") ear.rotation.z = side * 0.28;
    g.add(ear);
  }

  // High-contrast cartoon eyes
  const eyeGeo = new THREE.SphereGeometry(0.062, 12, 10);
  const pupilGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const side of [-1, 1]) {
    const sclera = addInkOutline(new THREE.Mesh(eyeGeo, whiteMat), { hull: true, thickness: 0.12 });
    const pupil = new THREE.Mesh(pupilGeo, darkMat);
    pupil.position.set(0, 0, 0.038);
    sclera.add(pupil);
    sclera.position.set(side * 0.13, 0.84, 0.98);
    g.add(sclera);
  }

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), darkMat);
  nose.position.set(0, 0.72, 1.03);
  g.add(nose);

  // Tail
  const tail = part(new THREE.CapsuleGeometry(0.065, tailLen, 4, 8), bodyColor, 0.06);
  tail.position.set(0, 0.72, -0.78);
  tail.rotation.x = -0.8;
  g.add(tail);

  // 4 Legs
  const legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.36, 5, 10);
  for (const [lx, lz] of [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.38], [0.22, -0.38]]) {
    const leg = part(legGeo, bodyColor, 0.055);
    leg.position.set(lx, 0.28, lz);
    g.add(leg);
    legs.push(leg);
  }

  g.scale.setScalar(size);
  g.userData = { head, tail, legs };
  return g;
}

export function createAnimalRig(species = "platypus") {
  switch (species) {
    case "tiger":
      return buildQuadruped({ bodyColor: 0xe87a24, stripeColor: 0x1a1a1a, earShape: "tri", size: 1.55, tailLen: 1.25 });
    case "cat":
      return buildQuadruped({ bodyColor: 0x1f2937, stripeColor: 0xf8fafc, earShape: "tri", size: 0.9, tailLen: 0.95 });
    case "kitten":
      return buildQuadruped({ bodyColor: 0xf5c396, stripeColor: null, earShape: "tri", size: 0.52, tailLen: 0.55 });
    case "dog":
      return buildQuadruped({ bodyColor: 0xd1a373, stripeColor: null, earShape: "floppy", size: 0.95, tailLen: 0.7 });
    case "platypus":
    default:
      return buildProceduralPlatypus();
  }
}
