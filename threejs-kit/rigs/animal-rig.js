import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import { createTigerCoatTexture, createTigerTailTexture } from "../shaders/procedural-textures.js";
import { buildProceduralPlatypus } from "../procedural-models.js";

/**
 * Unified quadruped / small-animal rig factory covering species seen across the 15 Shorts:
 * 'platypus', 'tiger', 'cat', 'kitten', 'dog'.
 *
 * Tiger is modeled directly from codebruh sheet 14:
 * - Lithe, athletic feline proportions (deep chest, tucked waist, muscular haunches — NOT a sausage!)
 * - Seamless texture-driven coat & 8-ring tail (ZERO z-fighting collar rings!)
 * - Cream-white chest bib, underbelly, chin, paws & flared scalloped cheek ruffs
 * - Digitigrade slender muscular hind legs with angled hock joint
 */

const INK = 0x1c1b1a;

function part(geo, color, { thickness = 0.032, map = null, bands = 2, castShadow = true } = {}) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color: map ? 0xffffff : color, map, bands }));
  return addInkOutline(m, { hull: true, thickness, color: INK, castShadow });
}

function buildCodebruhTiger(size = 1.0) {
  const g = new THREE.Group();
  const coatHex = 0xe87d1e;
  const creamHex = 0xf2efe9;
  const noseHex = 0xc96d63;

  // Signature codebruh tiger coat (rotate UV 90° so tapered stripes wrap VERTICALLY around ribs!)
  const bodyMap = createTigerCoatTexture({ coat: "#e87d1e", stripe: "#1c1b1a", belly: "#f2efe9", includeBelly: false, seed: 777 });
  bodyMap.center.set(0.5, 0.5);
  bodyMap.rotation = Math.PI / 2;
  const limbMap = createTigerCoatTexture({ coat: "#e87d1e", stripe: "#1c1b1a", belly: "#f2efe9", includeBelly: false, seed: 808 });
  limbMap.center.set(0.5, 0.5);
  limbMap.rotation = Math.PI / 2;
  const tailMap = createTigerTailTexture({ coat: "#e87d1e", stripe: "#1c1b1a" });

  // Sculpted athletic feline torso (deep chest -> tucked waist -> muscular rump)
  const torsoPts = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.18, -0.54),  // rump
    new THREE.Vector2(0.24, -0.34),  // muscular haunch
    new THREE.Vector2(0.195, -0.04), // tucked waist
    new THREE.Vector2(0.255, 0.3),   // deep ribcage / chest
    new THREE.Vector2(0.235, 0.5),   // shoulders
    new THREE.Vector2(0.125, 0.58),  // neck root
    new THREE.Vector2(0.0, 0.59),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 24);
  torsoGeo.rotateX(Math.PI / 2); // align along +Z
  torsoGeo.scale(0.88, 1.02, 1.0);
  torsoGeo.computeVertexNormals();
  const torso = part(torsoGeo, 0xffffff, { map: bodyMap, thickness: 0.025 });
  torso.position.set(0, 0.62, 0.0);
  g.add(torso);

  // Cream-white chest bib & smooth underbelly strip (always on the actual ventral underside!)
  const bib = part(new THREE.SphereGeometry(0.19, 16, 12), creamHex, { thickness: 0.02, castShadow: false });
  bib.scale.set(0.76, 0.85, 0.72);
  bib.position.set(0, 0.55, 0.44);
  g.add(bib);

  const bellyStrip = part(new THREE.CapsuleGeometry(0.135, 0.68, 6, 12), creamHex, { thickness: 0.015, castShadow: false });
  bellyStrip.rotation.x = Math.PI / 2;
  bellyStrip.scale.set(0.88, 1.0, 0.65);
  bellyStrip.position.set(0, 0.47, 0.02);
  g.add(bellyStrip);

  // Sturdy angled feline neck
  const neck = part(new THREE.CylinderGeometry(0.135, 0.165, 0.32, 16), 0xffffff, { map: limbMap, thickness: 0.03 });
  neck.rotation.x = 0.55;
  neck.position.set(0, 0.74, 0.54);
  g.add(neck);

  // Sculpted feline head group
  const head = new THREE.Group();
  head.position.set(0, 0.84, 0.69);

  const cranium = part(new THREE.SphereGeometry(0.175, 22, 18), coatHex, { thickness: 0.028 });
  cranium.scale.set(1.06, 0.9, 1.08);
  head.add(cranium);

  // Cream-white flared cheek ruffs (signature codebruh tiger look!)
  for (const side of [-1, 1]) {
    const ruffShape = new THREE.Shape();
    ruffShape.moveTo(0, -0.06);
    ruffShape.lineTo(0.085, -0.03);
    ruffShape.lineTo(0.065, 0.005);
    ruffShape.lineTo(0.095, 0.035);
    ruffShape.lineTo(0.015, 0.065);
    ruffShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(ruffShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 });
    rGeo.translate(0, 0, -0.015);
    const ruff = part(rGeo, creamHex, { thickness: 0.04, castShadow: false });
    ruff.position.set(side * 0.14, -0.028, 0.055);
    ruff.scale.x = side;
    ruff.rotation.y = side * -0.22;
    head.add(ruff);
  }

  // Boxy-rounded cream muzzle + lower chin
  const muzzle = part(new THREE.BoxGeometry(0.14, 0.1, 0.12), creamHex, { thickness: 0.032 });
  muzzle.position.set(0, -0.048, 0.16);
  const chin = part(new THREE.SphereGeometry(0.058, 10, 8), creamHex, { thickness: 0.035, castShadow: false });
  chin.scale.set(1.15, 0.6, 0.9);
  chin.position.set(0, -0.098, 0.168);
  head.add(muzzle, chin);

  // Muted coral-terracotta nose pad
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: noseHex }));
  nose.scale.set(1.35, 0.85, 0.85);
  nose.position.set(0, -0.018, 0.224);
  head.add(nose);

  // Crisp almond feline eyes + dark forehead chevron stripes
  const eyeMat = new THREE.MeshBasicMaterial({ color: INK });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat);
    eye.scale.set(1.1, 0.82, 0.6);
    eye.position.set(side * 0.078, 0.036, 0.168);
    head.add(eye);
  }
  // Signature black forehead stripes (painted-style slim flush strips)
  for (const sx of [-0.045, 0.0, 0.045]) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.058, 0.01), eyeMat);
    st.position.set(sx, 0.105, 0.145);
    st.rotation.x = -0.58;
    head.add(st);
  }

  // Small rounded-triangular cup ears with subtle dark back tips
  for (const side of [-1, 1]) {
    const ear = part(new THREE.ConeGeometry(0.056, 0.095, 10), coatHex, { thickness: 0.036 });
    ear.position.set(side * 0.128, 0.16, -0.018);
    ear.rotation.z = side * -0.28;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 8), new THREE.MeshBasicMaterial({ color: creamHex }));
    inner.position.set(0, -0.008, 0.026);
    ear.add(inner);
    head.add(ear);
  }
  g.add(head);

  // Expressive J/S-curve ringed tail (8 charcoal rings + solid black tip!)
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.66, -0.52),
    new THREE.Vector3(0, 0.62, -0.78),
    new THREE.Vector3(0, 0.82, -0.96),
    new THREE.Vector3(0, 1.12, -0.92),
    new THREE.Vector3(0, 1.24, -0.74),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 22, 0.046, 10, false);
  const tail = part(tailGeo, 0xffffff, { map: tailMap, thickness: 0.03 });
  g.add(tail);

  // Slender athletic forelegs
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.145, 0.56, 0.34);
    const upper = part(new THREE.CylinderGeometry(0.072, 0.052, 0.3, 12), 0xffffff, { map: limbMap, thickness: 0.036 });
    upper.position.y = -0.15;
    const lower = part(new THREE.CylinderGeometry(0.05, 0.042, 0.25, 10), coatHex, { thickness: 0.04 });
    lower.position.set(0, -0.4, 0.015);
    const paw = part(new THREE.SphereGeometry(0.06, 10, 8), creamHex, { thickness: 0.04 });
    paw.scale.set(1.0, 0.58, 1.32);
    paw.position.set(0, -0.525, 0.045);
    leg.add(upper, lower, paw);
    g.add(leg);
    legs.push(leg);
  }

  // Digitigrade feline hind legs (muscular thigh -> angled hock -> vertical lower leg -> cream paw!)
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.15, 0.58, -0.35);
    const thigh = part(new THREE.CylinderGeometry(0.095, 0.058, 0.32, 12), 0xffffff, { map: limbMap, thickness: 0.032 });
    thigh.position.set(0, -0.12, -0.02);
    thigh.rotation.x = 0.28;
    const calf = part(new THREE.CylinderGeometry(0.054, 0.044, 0.28, 10), coatHex, { thickness: 0.04 });
    calf.position.set(0, -0.38, -0.085);
    calf.rotation.x = -0.22;
    const paw = part(new THREE.SphereGeometry(0.058, 10, 8), creamHex, { thickness: 0.04 });
    paw.scale.set(0.98, 0.58, 1.32);
    paw.position.set(0, -0.545, -0.025);
    leg.add(thigh, calf, paw);
    g.add(leg);
    legs.push(leg);
  }

  g.scale.setScalar(size);
  g.userData = { head, tail, legs };
  return g;
}

function buildQuadruped({ bodyColor, muzzleColor = 0xf2e4cf, earShape = "tri", size = 1.0, tailLen = 0.9 }) {
  const g = new THREE.Group();
  const body = part(new THREE.CapsuleGeometry(0.32, 0.72, 8, 14), bodyColor, { thickness: 0.026 });
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.58, 0);
  g.add(body);

  const head = part(new THREE.SphereGeometry(0.28, 18, 14), bodyColor, { thickness: 0.028 });
  head.position.set(0, 0.74, 0.62);
  g.add(head);

  const muzzle = part(new THREE.SphereGeometry(0.135, 12, 10), muzzleColor, { thickness: 0.03 });
  muzzle.scale.set(1.12, 0.82, 0.95);
  muzzle.position.set(0, 0.67, 0.84);
  g.add(muzzle);

  const earGeo = earShape === "floppy" ? new THREE.CapsuleGeometry(0.075, 0.2, 4, 8) : new THREE.ConeGeometry(0.095, 0.2, 8);
  for (const side of [-1, 1]) {
    const ear = part(earGeo, bodyColor, { thickness: 0.038 });
    ear.position.set(side * 0.18, earShape === "floppy" ? 0.7 : 0.97, 0.58);
    if (earShape === "floppy") ear.rotation.z = side * 0.28;
    g.add(ear);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: INK });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.position.set(side * 0.1, 0.8, 0.85);
    g.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
  nose.position.set(0, 0.71, 0.96);
  g.add(nose);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.62, -0.56),
    new THREE.Vector3(0, 0.68, -0.82),
    new THREE.Vector3(0, 0.96, -0.88 * tailLen),
  ]);
  const tail = part(new THREE.TubeGeometry(tailCurve, 14, 0.052, 8, false), bodyColor, { thickness: 0.035 });
  g.add(tail);

  const legs = [];
  for (const [lx, lz] of [[-0.19, 0.34], [0.19, 0.34], [-0.19, -0.32], [0.19, -0.32]]) {
    const leg = part(new THREE.CapsuleGeometry(0.078, 0.34, 5, 10), bodyColor, { thickness: 0.035 });
    leg.position.set(lx, 0.26, lz);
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
      return buildCodebruhTiger(1.42);
    case "cat":
      return buildQuadruped({ bodyColor: 0x2f3640, muzzleColor: 0xebeef2, earShape: "tri", size: 0.9, tailLen: 0.95 });
    case "kitten":
      return buildQuadruped({ bodyColor: 0xe8bc92, muzzleColor: 0xf8eee0, earShape: "tri", size: 0.52, tailLen: 0.7 });
    case "dog":
      return buildQuadruped({ bodyColor: 0xc99f74, muzzleColor: 0xeadbc5, earShape: "floppy", size: 0.95, tailLen: 0.75 });
    case "platypus":
    default:
      return buildProceduralPlatypus();
  }
}
