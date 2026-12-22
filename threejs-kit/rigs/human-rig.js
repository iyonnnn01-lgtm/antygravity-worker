import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Modular cel-shaded human rig covering all adult & baby archetypes across the 15 reference Shorts.
 * Outfits: 'tee', 'flannel', 'hoodie', 'prisoner', 'vet', 'guard', 'robber'.
 */

const OUTFIT_COLORS = {
  tee:      { shirt: 0x2b6fd6, pants: 0x3b4d63, hat: null },
  flannel:  { shirt: 0xd6453a, pants: 0x3b4d63, hat: 0xc2410c },
  hoodie:   { shirt: 0xf08a24, pants: 0x334155, hat: null },
  prisoner: { shirt: 0xe5e7eb, pants: 0x1f2937, hat: null },
  vet:      { shirt: 0x10b981, pants: 0x0f766e, hat: null },
  guard:    { shirt: 0x1e3a8a, pants: 0x1e293b, hat: 0x172554 },
  robber:   { shirt: 0x334155, pants: 0x1e293b, hat: 0x111827 },
};

function part(geo, color, thickness = 0.045) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness });
}

export function createHumanRig({ variant = "adult", outfit = "tee", shirtColor = null, pantsColor = null, skinTone = 0xf2c6a0, hairColor = 0x4b3222 } = {}) {
  const cfg = OUTFIT_COLORS[outfit] || OUTFIT_COLORS.tee;
  const sCol = shirtColor ?? cfg.shirt;
  const pCol = pantsColor ?? cfg.pants;
  const isBaby = variant === "baby";

  const root = new THREE.Group();
  const bodyScale = isBaby ? 0.56 : 1.0;

  // Torso
  const torso = part(new THREE.CapsuleGeometry(isBaby ? 0.34 : 0.28, isBaby ? 0.34 : 0.68, 6, 12), sCol, 0.045);
  torso.position.y = isBaby ? 0.52 : 1.18;
  root.add(torso);

  // Head
  const headR = isBaby ? 0.3 : 0.25;
  const head = part(new THREE.SphereGeometry(headR, 18, 14), skinTone, 0.045);
  head.position.y = isBaby ? 1.02 : 1.9;
  root.add(head);

  // Hair cap / hat
  const hair = part(new THREE.SphereGeometry(headR * 1.04, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), cfg.hat ?? hairColor, 0.04);
  hair.position.y = head.position.y + 0.03;
  root.add(hair);

  // Simple expressive eyes
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(side * 0.09, head.position.y + 0.02, headR * 0.9);
    root.add(e);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.02), eyeMat);
  mouth.position.set(0, head.position.y - 0.08, headR * 0.94);
  root.add(mouth);

  // Limbs
  const arms = [];
  const legs = [];
  const armGeo = new THREE.CapsuleGeometry(0.085, isBaby ? 0.25 : 0.52, 5, 10);
  const legGeo = new THREE.CapsuleGeometry(0.1, isBaby ? 0.22 : 0.62, 5, 10);

  for (const side of [-1, 1]) {
    const arm = part(armGeo, sCol, 0.055);
    arm.position.set(side * (isBaby ? 0.36 : 0.39), isBaby ? 0.58 : 1.25, 0);
    root.add(arm);
    arms.push(arm);

    const leg = part(legGeo, pCol, 0.055);
    leg.position.set(side * (isBaby ? 0.16 : 0.15), isBaby ? 0.18 : 0.42, 0);
    root.add(leg);
    legs.push(leg);
  }

  root.scale.setScalar(bodyScale);
  root.userData = { torso, head, arms, legs, mouth };
  return root;
}

export function setHumanPose(rig, pose = "idle", timeSec = 0) {
  const { arms, legs, torso, head } = rig.userData || {};
  if (!arms || !legs) return;
  const [armL, armR] = arms;
  const [legL, legR] = legs;

  // Reset
  armL.rotation.set(0, 0, 0.08);
  armR.rotation.set(0, 0, -0.08);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);
  torso.rotation.x = 0;

  switch (pose) {
    case "walk": {
      const s = Math.sin(timeSec * 6.5);
      armL.rotation.x = s * 0.55;
      armR.rotation.x = -s * 0.55;
      legL.rotation.x = -s * 0.52;
      legR.rotation.x = s * 0.52;
      break;
    }
    case "panic_hands_on_head":
      armL.rotation.set(-2.5, 0, -0.55);
      armR.rotation.set(-2.5, 0, 0.55);
      head.position.x = Math.sin(timeSec * 14) * 0.025;
      break;
    case "point":
      armR.rotation.set(-1.35, 0, -0.15);
      break;
    case "sit":
      legL.rotation.x = -1.45;
      legR.rotation.x = -1.45;
      break;
    case "kneel":
      torso.rotation.x = 0.28;
      legL.rotation.x = -1.1;
      legR.rotation.x = -1.1;
      break;
    case "weld":
    case "spray":
      armR.rotation.set(-1.1 + Math.sin(timeSec * 4) * 0.12, 0, -0.2);
      armL.rotation.set(-0.9, 0, 0.25);
      break;
    case "idle":
    default:
      armL.rotation.z = 0.08 + Math.sin(timeSec * 1.6) * 0.03;
      armR.rotation.z = -0.08 - Math.sin(timeSec * 1.6) * 0.03;
      break;
  }
}
