import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * codebruh-accurate alien Grey rig & disembodied giant overhead god-hand rig
 * directly modeled from reference sheets 01, 03, 05, and 09:
 * - Vivid apple/lime green (#6eb83e) with deep leaf shadow & crisp #1a1918 ink border
 * - Sculpted inverted-pear/teardrop skull (LatheGeometry): broad domed cranium -> narrow rounded chin
 * - HUGE glossy jet-black tilted almond eyes (MeshPhongMaterial + crisp white specular oval dots)
 * - Long slender neck, wasp-waisted naked anatomical torso, spindly articulated limbs
 * - Signature 4-digit spindly hands (opposable thumb + 3 long jointed fingers with bulbous tips & dark olive fingernails)
 * - Flat-bottomed elongated paddle feet
 */

const INK = 0x1a1918;
const ALIEN_GREEN = 0x6eb83e;
const ALIEN_NAIL = 0x3f6a23;

function part(geo, color = ALIEN_GREEN, { thickness = 0.032, castShadow = true } = {}) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 2 }));
  return addInkOutline(m, { hull: true, thickness, color: INK, castShadow });
}

function makeAlienHeadGeometry() {
  // Inverted pear / classic Grey skull (y: -0.22 chin to +0.26 crown)
  const pts = [
    new THREE.Vector2(0.0, -0.22),
    new THREE.Vector2(0.048, -0.205), // narrow soft chin
    new THREE.Vector2(0.088, -0.145), // slender jaw
    new THREE.Vector2(0.132, -0.05),  // lower cheek
    new THREE.Vector2(0.195, 0.055),  // wide cheekbones
    new THREE.Vector2(0.228, 0.145),  // broad domed cranium
    new THREE.Vector2(0.19, 0.22),
    new THREE.Vector2(0.095, 0.258),
    new THREE.Vector2(0.0, 0.265),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  // Subtle elongated rear cranium typical of codebruh's alien!
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0.02 && z < 0) pos.setZ(i, z * 1.18);
  }
  geo.scale(0.95, 1.0, 0.96);
  geo.computeVertexNormals();
  return geo;
}

function makeAlienTorsoGeometry() {
  // Slender anatomical wasp-waist build (y: -0.29 pelvis to +0.29 shoulders)
  const pts = [
    new THREE.Vector2(0.0, -0.29),
    new THREE.Vector2(0.12, -0.265),  // narrow pelvis
    new THREE.Vector2(0.132, -0.17),  // hip flare
    new THREE.Vector2(0.098, -0.04),  // signature thin wasp waist
    new THREE.Vector2(0.142, 0.14),   // slim ribcage
    new THREE.Vector2(0.165, 0.255),  // delicate sloping shoulders
    new THREE.Vector2(0.068, 0.292),  // neck root
    new THREE.Vector2(0.0, 0.295),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(1.06, 1.0, 0.62);
  geo.computeVertexNormals();
  return geo;
}

function makeAlienEyeMesh() {
  // Large glossy jet-black tilted almond/teardrop lens + white specular oval dot
  const shape = new THREE.Shape();
  shape.moveTo(-0.088, 0.0);
  shape.bezierCurveTo(-0.072, 0.068, 0.028, 0.074, 0.092, 0.012);
  shape.bezierCurveTo(0.056, -0.048, -0.046, -0.058, -0.088, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
  geo.center();
  const eyeMat = new THREE.MeshPhongMaterial({ color: 0x0d100d, shininess: 105, specular: 0x444c44 });
  const eye = new THREE.Mesh(geo, eyeMat);

  // Pure white specular catchlight oval in upper-outer corner
  const spec = new THREE.Mesh(
    new THREE.CircleGeometry(0.016, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  spec.scale.set(1.45, 0.72, 1);
  spec.position.set(0.028, 0.022, 0.021);
  eye.add(spec);
  return eye;
}

function makeAlien4DigitHand(color = ALIEN_GREEN) {
  const hand = new THREE.Group();
  const palm = part(new THREE.BoxGeometry(0.056, 0.076, 0.019), color, { thickness: 0.055 });
  palm.position.set(0, -0.038, 0);
  hand.add(palm);

  // 3 long spindly fingers with bulbous tips + dark olive fingernails!
  const lengths = [0.095, 0.112, 0.086];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Group();
    const len = lengths[i];
    const shaft = part(new THREE.CylinderGeometry(0.0068, 0.006, len, 7), color, { thickness: 0.09, castShadow: false });
    shaft.position.y = -len * 0.5;
    const tip = part(new THREE.SphereGeometry(0.0105, 8, 8), color, { thickness: 0.08, castShadow: false });
    tip.scale.set(1.0, 1.25, 0.9);
    tip.position.y = -len;
    const nail = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), new THREE.MeshBasicMaterial({ color: ALIEN_NAIL }));
    nail.scale.set(0.85, 1.25, 0.35);
    nail.position.set(0, -len + 0.002, 0.009);
    f.add(shaft, tip, nail);
    f.position.set(-0.02 + i * 0.02, -0.072, 0);
    f.rotation.z = (i - 1) * 0.12;
    hand.add(f);
  }
  // Opposable thumb
  const thumb = new THREE.Group();
  const tShaft = part(new THREE.CylinderGeometry(0.0072, 0.0062, 0.068, 7), color, { thickness: 0.09, castShadow: false });
  tShaft.position.y = -0.034;
  const tTip = part(new THREE.SphereGeometry(0.0105, 8, 8), color, { thickness: 0.08, castShadow: false });
  tTip.position.y = -0.068;
  thumb.add(tShaft, tTip);
  thumb.position.set(0.034, -0.038, 0.008);
  thumb.rotation.z = -0.68;
  hand.add(thumb);
  return hand;
}

export function createAlienRig({ scale = 1.0, color = ALIEN_GREEN } = {}) {
  const root = new THREE.Group();

  // Slim anatomical torso (y: 0.88 → 1.46)
  const torso = part(makeAlienTorsoGeometry(), color, { thickness: 0.028 });
  torso.position.y = 1.17;
  root.add(torso);

  // Elongated slender neck
  const neck = part(new THREE.CylinderGeometry(0.038, 0.056, 0.21, 12), color, { thickness: 0.04 });
  neck.position.y = 1.54;
  root.add(neck);

  // Signature inverted-pear skull (y: 1.62 → 2.10)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.84;
  const head = part(makeAlienHeadGeometry(), color, { thickness: 0.024 });
  headGroup.add(head);

  // HUGE tilted jet-black almond eyes spaced cleanly apart on cheeks (NOT touching at bridge!)
  for (const side of [-1, 1]) {
    const eye = makeAlienEyeMesh();
    // Positive Z rotation tilts outer corner UP & inner corner DOWN for classic Grey alien eyes
    eye.position.set(side * 0.098, 0.016, 0.158);
    eye.rotation.set(-0.08, side * 0.42, side * 0.34);
    if (side === -1) eye.scale.x = -1;
    headGroup.add(eye);
  }
  // Tiny minimal ink mouth dash near narrow chin
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: INK }));
  mouth.position.set(0, -0.145, 0.084);
  headGroup.add(mouth);
  root.add(headGroup);

  // Long spindly arms + 4-digit hands
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.165, 1.41, 0);
    const cap = part(new THREE.SphereGeometry(0.045, 10, 8), color, { thickness: 0.04 });
    const upper = part(new THREE.CylinderGeometry(0.036, 0.028, 0.32, 10), color, { thickness: 0.042 });
    upper.position.y = -0.16;
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    const eCap = part(new THREE.SphereGeometry(0.03, 8, 8), color, { thickness: 0.045 });
    const forearm = part(new THREE.CylinderGeometry(0.028, 0.021, 0.3, 10), color, { thickness: 0.048 });
    forearm.position.y = -0.15;
    const hand = makeAlien4DigitHand(color);
    hand.position.y = -0.3;
    elbow.add(eCap, forearm, hand);
    shoulder.add(cap, upper, elbow);
    shoulder.rotation.z = side * 0.14;
    root.add(shoulder);
    arms.push(shoulder);
  }

  // Long spindly legs + elongated flat paddle feet
  for (const side of [-1, 1]) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.075, 0.9, 0);
    const thigh = part(new THREE.CylinderGeometry(0.048, 0.036, 0.44, 10), color, { thickness: 0.038 });
    thigh.position.y = -0.22;
    const shin = part(new THREE.CylinderGeometry(0.034, 0.026, 0.43, 10), color, { thickness: 0.042 });
    shin.position.y = -0.64;
    // Flat-bottomed elongated alien paddle foot
    const foot = part(new THREE.SphereGeometry(0.068, 12, 8), color, { thickness: 0.038 });
    foot.scale.set(0.75, 0.38, 1.85);
    foot.position.set(0, -0.865, 0.055);
    legGroup.add(thigh, shin, foot);
    root.add(legGroup);
  }

  root.scale.setScalar(scale);
  root.userData = { head: headGroup, arms };
  return root;
}

export function createGiantHandRig({ color = ALIEN_GREEN, reachY = 3.2 } = {}) {
  const root = new THREE.Group();
  const arm = part(new THREE.CylinderGeometry(0.32, 0.28, 3.6, 12), color);
  arm.position.y = 2.1;
  root.add(arm);

  const palm = part(new THREE.SphereGeometry(0.46, 16, 12), color);
  palm.scale.set(1.0, 0.82, 0.72);
  palm.position.y = 0.25;
  root.add(palm);

  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = part(new THREE.CapsuleGeometry(0.075, 0.48, 4, 8), color, { thickness: 0.045 });
    f.position.set(-0.28 + i * 0.19, -0.26, 0.08);
    root.add(f);
    fingers.push(f);
  }

  root.position.y = reachY;
  root.userData = { fingers };
  return root;
}
