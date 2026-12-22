import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import { buildProceduralPlatypus } from "../procedural-models.js";

/**
 * Unified quadruped / small-animal rig factory covering species seen across the 15 Shorts:
 * 'platypus', 'tiger', 'cat', 'kitten', 'dog'.
 * Includes sculpted muzzle/snout, flush torso markings, and curved upward CatmullRom tail.
 */

function part(geo, color, thickness = 0.03) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness, castShadow: true });
}

function buildCurvedTail(color, stripeColor, scaleLen = 1.0) {
  const tailGroup = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.06 * scaleLen, -0.34 * scaleLen),
    new THREE.Vector3(0, 0.36 * scaleLen, -0.58 * scaleLen),
    new THREE.Vector3(0, 0.72 * scaleLen, -0.46 * scaleLen),
    new THREE.Vector3(0, 0.84 * scaleLen, -0.22 * scaleLen),
  ]);
  const geo = new THREE.TubeGeometry(curve, 18, 0.065, 10, false);
  const mesh = part(geo, color, 0.035);
  tailGroup.add(mesh);

  const tip = part(new THREE.SphereGeometry(0.068, 10, 8), stripeColor ?? color, 0.035);
  tip.position.set(0, 0.84 * scaleLen, -0.22 * scaleLen);
  tailGroup.add(tip);
  return tailGroup;
}

function buildQuadruped({ bodyColor, muzzleColor = 0xf2e4cf, stripeColor = null, earShape = "tri", size = 1.0, tailLen = 1.0 }) {
  const g = new THREE.Group();

  const bodyR = 0.35;
  const body = part(new THREE.CapsuleGeometry(bodyR, 0.82, 8, 16), bodyColor, 0.025);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.62, 0);
  g.add(body);

  // Flush torso stripes (sunk slightly so they don't look like protruding collars!)
  if (stripeColor !== null) {
    for (const sz of [-0.32, -0.06, 0.2]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(bodyR * 1.008, bodyR * 1.008, 0.085, 18, 1, false),
        createToonMaterial({ color: stripeColor, bands: 2 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.62, sz);
      g.add(band);
    }
  }

  // Head + sculpted cheeks + protruding muzzle/snout so eyes sit INSIDE face silhouette
  const head = part(new THREE.SphereGeometry(0.32, 20, 16), bodyColor, 0.028);
  head.scale.set(1.06, 0.96, 1.0);
  head.position.set(0, 0.78, 0.7);
  g.add(head);

  const muzzle = part(new THREE.SphereGeometry(0.155, 14, 12), muzzleColor, 0.028);
  muzzle.scale.set(1.18, 0.84, 0.96);
  muzzle.position.set(0, 0.7, 0.96);
  g.add(muzzle);

  // Ears with subtle inner pink/warm ear patch
  const earGeo = earShape === "floppy" ? new THREE.CapsuleGeometry(0.08, 0.22, 4, 8) : new THREE.ConeGeometry(0.105, 0.22, 8);
  for (const side of [-1, 1]) {
    const ear = part(earGeo, bodyColor, 0.036);
    ear.position.set(side * 0.2, earShape === "floppy" ? 0.74 : 1.04, 0.66);
    if (earShape === "floppy") ear.rotation.z = side * 0.28;
    else ear.rotation.z = side * -0.18;
    g.add(ear);
  }

  // Cartoon eyes recessed cleanly inside upper-front face
  const eyeGeo = new THREE.SphereGeometry(0.056, 12, 10);
  const pupilGeo = new THREE.SphereGeometry(0.034, 10, 8);
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x2a221c });
  for (const side of [-1, 1]) {
    const sclera = addInkOutline(new THREE.Mesh(eyeGeo, whiteMat), { hull: true, thickness: 0.08, castShadow: false });
    const pupil = new THREE.Mesh(pupilGeo, darkMat);
    pupil.position.set(0, 0, 0.032);
    sclera.add(pupil);
    sclera.position.set(side * 0.125, 0.84, 0.94);
    g.add(sclera);
  }

  // Nose on top of muzzle
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), darkMat);
  nose.scale.set(1.25, 0.85, 0.9);
  nose.position.set(0, 0.75, 1.09);
  g.add(nose);

  // Curved upward tail that stays INSIDE the 9:16 silhouette!
  const tail = buildCurvedTail(bodyColor, stripeColor, tailLen);
  tail.position.set(0, 0.66, -0.68);
  g.add(tail);

  // 4 rounded legs with paw caps
  const legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.34, 6, 12);
  const pawGeo = new THREE.SphereGeometry(0.105, 10, 8);
  for (const [lx, lz] of [[-0.22, 0.4], [0.22, 0.4], [-0.22, -0.36], [0.22, -0.36]]) {
    const legGroup = new THREE.Group();
    const leg = part(legGeo, bodyColor, 0.035);
    leg.position.set(0, 0.28, 0);
    const paw = part(pawGeo, muzzleColor, 0.035);
    paw.scale.set(1.0, 0.68, 1.18);
    paw.position.set(0, 0.08, 0.035);
    legGroup.add(leg, paw);
    legGroup.position.set(lx, 0, lz);
    g.add(legGroup);
    legs.push(legGroup);
  }

  g.scale.setScalar(size);
  g.userData = { head, tail, legs };
  return g;
}

export function createAnimalRig(species = "platypus") {
  switch (species) {
    case "tiger":
      return buildQuadruped({ bodyColor: 0xe07b39, muzzleColor: 0xf4e8d3, stripeColor: 0x2a221c, earShape: "tri", size: 1.48, tailLen: 0.92 });
    case "cat":
      return buildQuadruped({ bodyColor: 0x2f3640, muzzleColor: 0xebeef2, stripeColor: 0xebeef2, earShape: "tri", size: 0.9, tailLen: 0.9 });
    case "kitten":
      return buildQuadruped({ bodyColor: 0xe8bc92, muzzleColor: 0xf8eee0, stripeColor: null, earShape: "tri", size: 0.52, tailLen: 0.65 });
    case "dog":
      return buildQuadruped({ bodyColor: 0xc99f74, muzzleColor: 0xeadbc5, stripeColor: null, earShape: "floppy", size: 0.95, tailLen: 0.72 });
    case "platypus":
    default:
      return buildProceduralPlatypus();
  }
}
