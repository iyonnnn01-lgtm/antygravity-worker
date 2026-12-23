import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import { createPlaidFlannelTexture } from "../shaders/procedural-textures.js";

/**
 * codebruh-accurate semi-realistic cartoon human rig (canonized 5'9" = 1.75 units, 1:6.9 head-to-body ratio).
 * Features:
 * - Sculpted oval egg head (LatheGeometry) with tapered chin, wedge nose & side ears
 * - Signature tiny solid black dot eyes (ZERO white sclera, NO eyebrows) + minimal mouth dash
 * - Swept side-part male hair with front quiff (optional baseball cap for guard/hat outfits)
 * - Slim tapered anatomical torso (NOT a chunky capsule!), pointed collar flaps & cuffs
 * - Authentic plaid flannel CanvasTexture for outfit='flannel'
 * - Articulated upper/lower arms with elbows + 5-fingered hands (palm + 4 fingers + thumb)
 * - Slim fitted denim legs + low-top sneakers with crisp white rubber soles
 * Outfits: 'tee', 'flannel', 'hoodie', 'prisoner', 'vet', 'guard', 'robber'.
 */

const INK = 0x1a1918;

const OUTFIT_COLORS = {
  tee:      { shirt: 0xd9452b, pants: 0x355485, shoe: 0xeaecef, sole: 0x35383e, hat: null, plaid: false },
  flannel:  { shirt: 0xb84a32, pants: 0x355485, shoe: 0xc75933, sole: 0xeaecef, hat: null, plaid: true },
  hoodie:   { shirt: 0xd99b26, pants: 0x3b414d, shoe: 0xeaecef, sole: 0x35383e, hat: null, plaid: false },
  prisoner: { shirt: 0xe8eaef, pants: 0x3b414d, shoe: 0x35383e, sole: 0x232529, hat: null, plaid: false },
  vet:      { shirt: 0x24939e, pants: 0x2f6b64, shoe: 0xeaecef, sole: 0x35383e, hat: null, plaid: false },
  guard:    { shirt: 0x2f6bc7, pants: 0x24344d, shoe: 0x232529, sole: 0x18191c, hat: 0x24467a, plaid: false },
  robber:   { shirt: 0x3b414d, pants: 0x232529, shoe: 0x232529, sole: 0x18191c, hat: 0x4c6b52, plaid: false },
};

function part(geo, color, { thickness = 0.036, map = null, bands = 2, castShadow = true } = {}) {
  const m = new THREE.Mesh(
    geo,
    createToonMaterial({ color: map ? 0xffffff : color, map, bands })
  );
  return addInkOutline(m, { hull: true, thickness, color: INK, castShadow });
}

function makeHeadGeometry() {
  // Oval egg profile (height ~0.25, centered around y=0)
  const pts = [
    new THREE.Vector2(0.0, -0.125),
    new THREE.Vector2(0.044, -0.118),
    new THREE.Vector2(0.072, -0.092),
    new THREE.Vector2(0.088, -0.048),
    new THREE.Vector2(0.096, 0.008),
    new THREE.Vector2(0.099, 0.056),
    new THREE.Vector2(0.088, 0.096),
    new THREE.Vector2(0.058, 0.12),
    new THREE.Vector2(0.0, 0.128),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(0.95, 1.0, 1.02);
  geo.computeVertexNormals();
  return geo;
}

function makeTorsoGeometry() {
  // Slim tapered anatomical torso (y: -0.265 to +0.265, total height = 0.53)
  const pts = [
    new THREE.Vector2(0.0, -0.265),
    new THREE.Vector2(0.138, -0.262), // pelvis base
    new THREE.Vector2(0.145, -0.19),  // hip
    new THREE.Vector2(0.128, -0.05),  // tapered waist
    new THREE.Vector2(0.156, 0.11),   // ribcage / chest
    new THREE.Vector2(0.172, 0.215),  // shoulders
    new THREE.Vector2(0.095, 0.262),  // collar slope
    new THREE.Vector2(0.0, 0.265),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.scale(1.06, 1.0, 0.62);
  geo.computeVertexNormals();
  return geo;
}

function makeShoe(shoeColor, soleColor) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.042, 0.0);
  shape.lineTo(0.115, 0.0);
  shape.quadraticCurveTo(0.145, 0.008, 0.138, 0.036);
  shape.quadraticCurveTo(0.09, 0.052, 0.038, 0.068);
  shape.lineTo(-0.042, 0.064);
  shape.closePath();

  const upperGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  upperGeo.translate(0, 0, -0.034);
  upperGeo.rotateY(-Math.PI / 2); // Toe points +Z!
  const upper = part(upperGeo, shoeColor, { thickness: 0.045 });
  g.add(upper);

  const sole = part(new THREE.BoxGeometry(0.088, 0.018, 0.195), soleColor, { thickness: 0.035 });
  sole.position.set(0, -0.004, 0.048);
  g.add(sole);
  return g;
}

function makeArticulatedHand(skinTone) {
  const hand = new THREE.Group();
  const palm = part(new THREE.BoxGeometry(0.056, 0.062, 0.02), skinTone, { thickness: 0.06 });
  palm.position.set(0, -0.031, 0);
  hand.add(palm);

  // 4 slender fingers
  const fingerLens = [0.036, 0.043, 0.04, 0.03];
  for (let i = 0; i < 4; i++) {
    const f = part(new THREE.CapsuleGeometry(0.0065, fingerLens[i], 3, 6), skinTone, { thickness: 0.08, castShadow: false });
    f.position.set(-0.02 + i * 0.0135, -0.062 - fingerLens[i] * 0.46, 0);
    hand.add(f);
  }
  // Opposable thumb
  const thumb = part(new THREE.CapsuleGeometry(0.0072, 0.028, 3, 6), skinTone, { thickness: 0.08, castShadow: false });
  thumb.position.set(0.033, -0.032, 0.01);
  thumb.rotation.z = -0.62;
  hand.add(thumb);
  return hand;
}

function makeFlannelCollars(shirtMap) {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const flapShape = new THREE.Shape();
    flapShape.moveTo(0, 0);
    flapShape.lineTo(0.058, 0.018);
    flapShape.lineTo(0.036, -0.048);
    flapShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(flapShape, { depth: 0.01, bevelEnabled: false });
    const flap = part(fGeo, 0xffffff, { map: shirtMap, thickness: 0.05, castShadow: false });
    flap.position.set(side * 0.008, 0.25, 0.062);
    flap.rotation.y = side === -1 ? Math.PI : 0;
    flap.rotation.z = side * -0.14;
    g.add(flap);
  }
  // Center shirt placket + tiny dark buttons
  const placket = part(new THREE.BoxGeometry(0.026, 0.46, 0.014), 0x8f3422, { thickness: 0.04, castShadow: false });
  placket.position.set(0, 0.01, 0.104);
  g.add(placket);
  const btnMat = new THREE.MeshBasicMaterial({ color: INK });
  for (let i = 0; i < 4; i++) {
    const btn = new THREE.Mesh(new THREE.CircleGeometry(0.006, 8), btnMat);
    btn.position.set(0, 0.15 - i * 0.095, 0.112);
    g.add(btn);
  }
  return g;
}

export function createHumanRig({
  variant = "adult",
  outfit = "flannel",
  shirtColor = null,
  pantsColor = null,
  skinTone = 0xe5ba96,
  hairColor = 0x6b442d,
  hasCap = false,
} = {}) {
  const cfg = OUTFIT_COLORS[outfit] || OUTFIT_COLORS.flannel;
  const sCol = shirtColor ?? cfg.shirt;
  const pCol = pantsColor ?? cfg.pants;
  const isBaby = variant === "baby";
  const shirtMap = cfg.plaid ? createPlaidFlannelTexture({ base: "#b84a32" }) : null;

  const root = new THREE.Group();

  // Pelvis / waist block connecting torso smoothly into trousers
  const pelvis = part(new THREE.CylinderGeometry(0.142, 0.138, 0.11, 18), pCol, { thickness: 0.028 });
  pelvis.scale.set(1.06, 1.0, 0.64);
  pelvis.position.y = 0.895;
  root.add(pelvis);

  // Slim tapered anatomical torso (y: 0.90 → 1.43)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.165;
  const torso = part(makeTorsoGeometry(), sCol, { map: shirtMap, thickness: 0.024 });
  torsoGroup.add(torso);

  if (cfg.plaid) {
    torsoGroup.add(makeFlannelCollars(shirtMap));
  } else {
    const collar = part(new THREE.TorusGeometry(0.068, 0.011, 8, 20), sCol, { thickness: 0.04, castShadow: false });
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.252, 0.01);
    torsoGroup.add(collar);
  }
  root.add(torsoGroup);

  // Slender neck
  const neck = part(new THREE.CylinderGeometry(0.042, 0.05, 0.095, 12), skinTone, { thickness: 0.04 });
  neck.position.y = 1.465;
  root.add(neck);

  // Head (y: 1.50 → 1.75)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.615;
  const head = part(makeHeadGeometry(), skinTone, { thickness: 0.026 });
  headGroup.add(head);

  // Subtle sculpted wedge nose
  const nose = part(new THREE.ConeGeometry(0.014, 0.036, 4), skinTone, { thickness: 0.05, castShadow: false });
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.008, 0.106);
  headGroup.add(nose);

  // C-shaped side ears
  for (const side of [-1, 1]) {
    const ear = part(new THREE.SphereGeometry(0.021, 8, 8), skinTone, { thickness: 0.05, castShadow: false });
    ear.scale.set(0.45, 1.15, 0.72);
    ear.position.set(side * 0.092, -0.006, 0.0);
    headGroup.add(ear);
  }

  // Signature codebruh tiny SOLID BLACK DOT eyes (NO white sclera, NO eyebrows!)
  const dotMat = new THREE.MeshBasicMaterial({ color: INK });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), dotMat);
    eye.scale.set(0.9, 1.0, 0.5);
    eye.position.set(side * 0.033, 0.018, 0.096);
    headGroup.add(eye);
  }
  // Minimal neutral ink mouth dash
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0055, 0.005), dotMat);
  mouth.position.set(0, -0.054, 0.088);
  headGroup.add(mouth);

  // Hair cap with swept side-part quiff OR baseball cap
  const showCap = hasCap || cfg.hat !== null;
  if (showCap) {
    const capCol = cfg.hat ?? 0xcc3e2b;
    const dome = part(new THREE.SphereGeometry(0.104, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), capCol, { thickness: 0.028 });
    dome.scale.set(0.98, 1.02, 1.05);
    dome.position.set(0, 0.028, 0.0);
    const visor = part(new THREE.BoxGeometry(0.142, 0.014, 0.105), capCol, { thickness: 0.035 });
    visor.position.set(0, 0.042, 0.11);
    visor.rotation.x = 0.12;
    headGroup.add(dome, visor);
  } else {
    const hair = part(new THREE.SphereGeometry(0.103, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairColor, { thickness: 0.028 });
    hair.scale.set(0.98, 1.04, 1.05);
    hair.position.set(0, 0.028, -0.008);
    // Modest front swept side-part tuft
    const quiff = part(new THREE.SphereGeometry(0.046, 12, 10), hairColor, { thickness: 0.04, castShadow: false });
    quiff.scale.set(1.45, 0.62, 0.92);
    quiff.position.set(-0.022, 0.095, 0.068);
    quiff.rotation.z = -0.22;
    headGroup.add(hair, quiff);
  }
  root.add(headGroup);

  // Articulated Shoulder -> Upper Arm -> Elbow -> Forearm -> 5-Finger Hand
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.175, 1.385, 0);

    // Sleeve cap
    const sleeveCap = part(new THREE.SphereGeometry(0.056, 10, 8), sCol, { map: shirtMap, thickness: 0.04 });
    shoulderPivot.add(sleeveCap);

    // Upper arm (long sleeve for flannel/guard/robber, short sleeve for tee)
    const longSleeve = cfg.plaid || outfit === "hoodie" || outfit === "vet" || outfit === "guard" || outfit === "robber";
    if (longSleeve) {
      const upper = part(new THREE.CylinderGeometry(0.05, 0.042, 0.27, 12), sCol, { map: shirtMap, thickness: 0.036 });
      upper.position.y = -0.135;
      shoulderPivot.add(upper);
    } else {
      const sleeve = part(new THREE.CylinderGeometry(0.054, 0.052, 0.13, 12), sCol, { thickness: 0.038 });
      sleeve.position.y = -0.065;
      const bareUpper = part(new THREE.CylinderGeometry(0.039, 0.035, 0.16, 10), skinTone, { thickness: 0.04 });
      bareUpper.position.y = -0.19;
      shoulderPivot.add(sleeve, bareUpper);
    }

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.265;
    const elbowCap = part(new THREE.SphereGeometry(0.038, 8, 8), longSleeve ? sCol : skinTone, { map: longSleeve ? shirtMap : null, thickness: 0.04 });
    elbowPivot.add(elbowCap);

    const forearm = part(
      new THREE.CylinderGeometry(longSleeve ? 0.041 : 0.035, longSleeve ? 0.032 : 0.025, 0.245, 10),
      longSleeve ? sCol : skinTone,
      { map: longSleeve ? shirtMap : null, thickness: 0.04 }
    );
    forearm.position.y = -0.122;
    elbowPivot.add(forearm);

    const hand = makeArticulatedHand(skinTone);
    hand.position.y = -0.245;
    elbowPivot.add(hand);

    shoulderPivot.add(elbowPivot);
    shoulderPivot.userData.elbow = elbowPivot;
    shoulderPivot.userData.hand = hand;
    root.add(shoulderPivot);
    arms.push(shoulderPivot);
  }

  // Slim fitted denim legs + low-top sneakers with crisp white soles
  const legs = [];
  for (const side of [-1, 1]) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.088, 0.885, 0);

    const thigh = part(new THREE.CylinderGeometry(0.072, 0.054, 0.42, 12), pCol, { thickness: 0.03 });
    thigh.position.y = -0.21;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.415;
    const shin = part(new THREE.CylinderGeometry(0.052, 0.038, 0.4, 12), pCol, { thickness: 0.032 });
    shin.position.y = -0.2;
    kneePivot.add(shin);

    const shoe = makeShoe(cfg.shoe, cfg.sole);
    shoe.position.set(0, -0.455, 0);
    kneePivot.add(shoe);

    hipPivot.add(kneePivot);
    hipPivot.userData.knee = kneePivot;
    root.add(hipPivot);
    legs.push(hipPivot);
  }

  if (isBaby) root.scale.setScalar(0.55);
  root.userData = {
    torso: torsoGroup,
    head: headGroup,
    arms,
    legs,
    mouth,
    leftHand: arms[0]?.userData?.hand || null,
    rightHand: arms[1]?.userData?.hand || null,
  };
  return root;
}

export function setHumanPose(rig, pose = "idle", timeSec = 0) {
  const { arms, legs, torso, head } = rig.userData || {};
  if (!arms || !legs) return;
  const [armL, armR] = arms;
  const [legL, legR] = legs;

  // Reset shoulders, elbows, hips, knees
  armL.rotation.set(0, 0, -0.07);
  armR.rotation.set(0, 0, 0.07);
  if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.12, 0, 0);
  if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.12, 0, 0);
  legL.rotation.set(0, 0, 0);
  legR.rotation.set(0, 0, 0);
  if (legL.userData.knee) legL.userData.knee.rotation.set(0, 0, 0);
  if (legR.userData.knee) legR.userData.knee.rotation.set(0, 0, 0);
  torso.rotation.x = 0;

  switch (pose) {
    case "walk": {
      const s = Math.sin(timeSec * 6.5);
      armL.rotation.x = s * 0.45;
      armR.rotation.x = -s * 0.45;
      legL.rotation.x = -s * 0.42;
      legR.rotation.x = s * 0.42;
      if (legL.userData.knee) legL.userData.knee.rotation.x = Math.max(0, s * 0.35);
      if (legR.userData.knee) legR.userData.knee.rotation.x = Math.max(0, -s * 0.35);
      break;
    }
    case "panic_hands_on_head":
      armL.rotation.set(-2.35, 0, -0.35);
      armR.rotation.set(-2.35, 0, 0.35);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.9, 0, 0);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.9, 0, 0);
      head.position.x = Math.sin(timeSec * 14) * 0.015;
      break;
    case "point":
      armR.rotation.set(-1.12, -0.2, 0.16);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.22, 0, 0);
      armL.rotation.set(0.06, 0, -0.09);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.28, 0, 0);
      break;
    case "sit":
      legL.rotation.x = -1.45;
      legR.rotation.x = -1.45;
      if (legL.userData.knee) legL.userData.knee.rotation.x = 1.45;
      if (legR.userData.knee) legR.userData.knee.rotation.x = 1.45;
      break;
    case "kneel":
      torso.rotation.x = 0.28;
      legL.rotation.x = -1.05;
      legR.rotation.x = -1.05;
      if (legL.userData.knee) legL.userData.knee.rotation.x = 1.5;
      if (legR.userData.knee) legR.userData.knee.rotation.x = 1.5;
      break;
    case "weld":
    case "spray":
    case "drill":
      torso.rotation.x = 0.08;
      armR.rotation.set(-1.18 + Math.sin(timeSec * 5.2) * 0.09, -0.08, 0.14);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.22, 0, 0);
      armL.rotation.set(-0.78, 0.12, -0.18);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.35, 0, 0);
      break;
    case "hold_lid":
      armL.rotation.set(-1.75 + Math.sin(timeSec * 3.5) * 0.08, 0, -0.12);
      armR.rotation.set(-1.75 + Math.sin(timeSec * 3.5 + 0.5) * 0.08, 0, 0.12);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.32, 0, 0);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.32, 0, 0);
      break;
    case "throw": {
      const th = Math.sin(timeSec * 5.0);
      torso.rotation.x = th * 0.18;
      armR.rotation.set(-1.3 - th * 0.9, 0, 0.22);
      armL.rotation.set(0.25, 0, -0.22);
      break;
    }
    case "reach_burn": {
      // Shakes hand back quickly after touching hot steel
      const flinch = Math.sin(timeSec * 18.0) * 0.24;
      torso.rotation.x = -0.12;
      armR.rotation.set(-1.35 + flinch, 0, 0.35 + flinch * 0.5);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.85, 0, 0);
      armL.rotation.set(-0.45, 0, -0.25);
      head.position.x = Math.sin(timeSec * 16) * 0.015;
      break;
    }
    case "carry_plate":
      armL.rotation.set(-0.92, 0.15, -0.18);
      armR.rotation.set(-0.92, -0.15, 0.18);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.95, 0, 0);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.95, 0, 0);
      break;
    case "push_heavy": {
      const s = Math.sin(timeSec * 5.5);
      torso.rotation.x = 0.26;
      armL.rotation.set(-1.45, 0, -0.08);
      armR.rotation.set(-1.45, 0, 0.08);
      legL.rotation.x = -s * 0.38;
      legR.rotation.x = s * 0.38;
      break;
    }
    case "wave_panic": {
      const w = Math.sin(timeSec * 12.0);
      armL.rotation.set(-2.35, 0, -0.35 + w * 0.32);
      armR.rotation.set(-2.35, 0, 0.35 - w * 0.32);
      if (armL.userData.elbow) armL.userData.elbow.rotation.set(-0.45, 0, 0);
      if (armR.userData.elbow) armR.userData.elbow.rotation.set(-0.45, 0, 0);
      head.position.x = Math.sin(timeSec * 15) * 0.018;
      break;
    }
    case "idle":
    default:
      head.position.x = 0;
      armL.rotation.z = -0.07 - Math.sin(timeSec * 1.6) * 0.02;
      armR.rotation.z = 0.07 + Math.sin(timeSec * 1.6) * 0.02;
      break;
  }
}
