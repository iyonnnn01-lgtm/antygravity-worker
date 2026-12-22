import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Modular cel-shaded human rig covering all adult & baby archetypes across the 15 reference Shorts.
 * Arms & legs are mounted on embedded shoulder/hip pivot groups with cap spheres so limbs never float!
 * Outfits: 'tee', 'flannel', 'hoodie', 'prisoner', 'vet', 'guard', 'robber'.
 */

const OUTFIT_COLORS = {
  tee:      { shirt: 0x4579b8, pants: 0x445364, hat: null },
  flannel:  { shirt: 0xc25447, pants: 0x435161, hat: 0xa45430 },
  hoodie:   { shirt: 0xd9863d, pants: 0x404c5a, hat: null },
  prisoner: { shirt: 0xdcded8, pants: 0x333b44, hat: null },
  vet:      { shirt: 0x3c987b, pants: 0x2f6b64, hat: null },
  guard:    { shirt: 0x304978, pants: 0x2f3a48, hat: 0x273552 },
  robber:   { shirt: 0x454f5b, pants: 0x303740, hat: 0x232830 },
};

function part(geo, color, thickness = 0.032) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness, castShadow: true });
}

export function createHumanRig({
  variant = "adult",
  outfit = "tee",
  shirtColor = null,
  pantsColor = null,
  skinTone = 0xe9bfa0,
  hairColor = 0x563b2a,
} = {}) {
  const cfg = OUTFIT_COLORS[outfit] || OUTFIT_COLORS.tee;
  const sCol = shirtColor ?? cfg.shirt;
  const pCol = pantsColor ?? cfg.pants;
  const isBaby = variant === "baby";

  const root = new THREE.Group();
  const bodyScale = isBaby ? 0.56 : 1.0;

  const torsoR = isBaby ? 0.32 : 0.27;
  const torsoLen = isBaby ? 0.32 : 0.66;
  const torsoY = isBaby ? 0.54 : 1.18;

  // Torso
  const torso = part(new THREE.CapsuleGeometry(torsoR, torsoLen, 6, 14), sCol, 0.028);
  torso.position.y = torsoY;
  root.add(torso);

  // Subtle belt / hem transition
  const belt = part(new THREE.CylinderGeometry(torsoR * 1.01, torsoR * 1.01, 0.1, 14), pCol, 0.026);
  belt.position.y = torsoY - torsoLen * 0.45;
  root.add(belt);

  // Head + neck bridge
  const neck = part(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 10), skinTone, 0.028);
  neck.position.y = isBaby ? 0.84 : 1.66;
  root.add(neck);

  const headR = isBaby ? 0.29 : 0.25;
  const head = part(new THREE.SphereGeometry(headR, 20, 16), skinTone, 0.028);
  head.position.y = isBaby ? 1.02 : 1.88;
  root.add(head);

  // Hair cap / hat
  const hair = part(new THREE.SphereGeometry(headR * 1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), cfg.hat ?? hairColor, 0.026);
  hair.position.y = head.position.y + 0.03;
  root.add(hair);

  // Simple expressive eyes
  const eyeGeo = new THREE.SphereGeometry(0.03, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a221c });
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(side * 0.088, head.position.y + 0.02, headR * 0.9);
    root.add(e);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.022, 0.02), eyeMat);
  mouth.position.set(0, head.position.y - 0.075, headR * 0.93);
  root.add(mouth);

  // Welded Shoulder Pivot Arms (embedded inside torso radius so arms NEVER detach!)
  const arms = [];
  const shoulderY = torsoY + torsoLen * 0.34;
  const armLen = isBaby ? 0.24 : 0.46;
  const armGeo = new THREE.CapsuleGeometry(0.082, armLen, 6, 12);
  const handGeo = new THREE.SphereGeometry(0.076, 10, 8);

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (torsoR * 0.92), shoulderY, 0);

    const shoulderCap = part(new THREE.SphereGeometry(0.105, 12, 10), sCol, 0.03);
    pivot.add(shoulderCap);

    const arm = part(armGeo, sCol, 0.03);
    arm.position.set(side * 0.035, -(armLen * 0.5 + 0.06), 0);
    pivot.add(arm);

    const hand = part(handGeo, skinTone, 0.034);
    hand.position.set(side * 0.035, -(armLen + 0.14), 0);
    pivot.add(hand);

    root.add(pivot);
    arms.push(pivot);
  }

  // Welded Hip Pivot Legs
  const legs = [];
  const hipY = torsoY - torsoLen * 0.48;
  const legLen = isBaby ? 0.2 : 0.52;
  const legGeo = new THREE.CapsuleGeometry(0.095, legLen, 6, 12);
  const shoeGeo = new THREE.BoxGeometry(0.16, 0.1, 0.25);

  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (torsoR * 0.48), hipY, 0);

    const leg = part(legGeo, pCol, 0.03);
    leg.position.set(0, -(legLen * 0.5 + 0.05), 0);
    pivot.add(leg);

    const shoe = part(shoeGeo, 0x3b302a, 0.035);
    shoe.position.set(0, -(legLen + 0.15), 0.045);
    pivot.add(shoe);

    root.add(pivot);
    legs.push(pivot);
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

  armL.rotation.set(0, 0, -0.06);
  armR.rotation.set(0, 0, 0.06);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);
  torso.rotation.x = 0;

  switch (pose) {
    case "walk": {
      const s = Math.sin(timeSec * 6.5);
      armL.rotation.x = s * 0.52;
      armR.rotation.x = -s * 0.52;
      legL.rotation.x = -s * 0.48;
      legR.rotation.x = s * 0.48;
      break;
    }
    case "panic_hands_on_head":
      armL.rotation.set(-2.45, 0, -0.45);
      armR.rotation.set(-2.45, 0, 0.45);
      head.position.x = Math.sin(timeSec * 14) * 0.02;
      break;
    case "point":
      armR.rotation.set(-1.3, 0, 0.12);
      break;
    case "sit":
      legL.rotation.x = -1.42;
      legR.rotation.x = -1.42;
      break;
    case "kneel":
      torso.rotation.x = 0.26;
      legL.rotation.x = -1.05;
      legR.rotation.x = -1.05;
      break;
    case "weld":
    case "spray":
      armR.rotation.set(-1.1 + Math.sin(timeSec * 4) * 0.1, 0, 0.16);
      armL.rotation.set(-0.9, 0, -0.18);
      break;
    case "idle":
    default:
      armL.rotation.z = -0.06 - Math.sin(timeSec * 1.6) * 0.03;
      armR.rotation.z = 0.06 + Math.sin(timeSec * 1.6) * 0.03;
      break;
  }
}
