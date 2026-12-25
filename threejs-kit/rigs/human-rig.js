import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";
import { createPlaidFlannelTexture, createContactShadowDecal } from "../shaders/procedural-textures.js";

export const OUTFIT_COLORS = {
  tee: { shirt: 0xd94b3d, pants: 0x3a5880, shoe: 0x30343a, belt: 0x2a2420, collar: 0xb8382c },
  flannel: { shirt: 0xc83e37, pants: 0x364f70, shoe: 0x4b382c, belt: 0x2b1e16, collar: 0x8f2824, plaid: true },
  hoodie: { shirt: 0x466d8c, pants: 0x2f3640, shoe: 0xd8dce0, belt: 0x262a30, collar: 0x385770 },
  prisoner: { shirt: 0xe67322, pants: 0xd9681c, shoe: 0x3b3b3b, belt: 0x222222, collar: 0xc25b14 },
  vet: { shirt: 0x3b8c80, pants: 0x2d6e65, shoe: 0xe6e8eb, belt: 0x214f49, collar: 0x2a665d },
  guard: { shirt: 0x2d466b, pants: 0x1e2b3e, shoe: 0x1a1c20, belt: 0x161616, collar: 0x223654 },
  robber: { shirt: 0x282b30, pants: 0x1e2024, shoe: 0x18191c, belt: 0x121212, collar: 0x1c1e22 },
};

const VARIANT_SCALE = { adult: 1.0, tall: 1.08, teen: 0.88, child: 0.72 };
const ink = (mesh, opts = {}) => addInkOutline(mesh, opts);
const mkNode = (name, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
};
const mkMesh = (geo, mat, opts = {}) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return ink(m, opts);
};

export function createHumanRig({
  variant = "adult",
  outfit = "tee",
  shirtColor = null,
  pantsColor = null,
  skinTone = 0xe5ba96,
  hairColor = 0x6b442d,
  hasCap = false,
} = {}) {
  const pal = OUTFIT_COLORS[outfit] || OUTFIT_COLORS.tee;
  const sCol = shirtColor ?? pal.shirt;
  const pCol = pantsColor ?? pal.pants;
  const shirtMap = pal.plaid ? createPlaidFlannelTexture({ base: "#" + new THREE.Color(sCol).getHexString() }) : null;

  const skinMat = createToonMaterial({ color: skinTone });
  const hairMat = createToonMaterial({ color: hairColor });
  const shirtMat = createToonMaterial({ color: shirtMap ? 0xffffff : sCol, map: shirtMap });
  const collarMat = createToonMaterial({ color: shirtColor ? new THREE.Color(sCol).multiplyScalar(0.84) : pal.collar });
  const pantsMat = createToonMaterial({ color: pCol });
  const beltMat = createToonMaterial({ color: pal.belt });
  const shoeMat = createToonMaterial({ color: pal.shoe });
  const soleMat = createToonMaterial({ color: 0xe8e4dc });
  const inkMat = createToonMaterial({ color: CODEBRUH_INK_COLOR });

  const root = mkNode("root");
  const hips = mkNode("hips", 0, 0.92, 0);
  const spine = mkNode("spine", 0, 0.05, 0);
  const torso = mkNode("torso", 0, 0.28, 0);
  const neck = mkNode("neck", 0, 0.19, 0);
  const headGroup = mkNode("headGroup", 0, 0.13, 0);
  root.add(hips);
  hips.add(spine);
  spine.add(torso);
  torso.add(neck);
  neck.add(headGroup);

  // Pelvis base (strictly narrower than belt/hem so thighs never clip waist!) + tapered torso + clean overhanging shirt hem + waist belt
  const pelvisMesh = mkMesh(new THREE.CylinderGeometry(0.132, 0.128, 0.11, 18), pantsMat, { hull: false });
  pelvisMesh.scale.set(1.02, 1, 0.72);
  pelvisMesh.position.y = -0.025;
  hips.add(pelvisMesh);

  const beltRim = mkMesh(new THREE.CylinderGeometry(0.146, 0.146, 0.046, 20), beltMat);
  beltRim.scale.set(1.03, 1, 0.75);
  beltRim.position.y = 0.032; // attached to hips so it stays locked to pants during forward lean!
  hips.add(beltRim);

  const torsoMesh = mkMesh(new THREE.CylinderGeometry(0.195, 0.146, 0.44, 20), shirtMat);
  torsoMesh.scale.set(1, 1, 0.68);
  torsoMesh.position.y = -0.03;
  torso.add(torsoMesh);

  const shirtHem = mkMesh(new THREE.CylinderGeometry(0.15, 0.158, 0.085, 20), shirtMat);
  shirtHem.scale.set(1.04, 1, 0.76);
  shirtHem.position.y = -0.255; // ends cleanly at belt top (+0.032 in hips space) — zero thigh clipping!
  torso.add(shirtHem);

  const collarRing = mkMesh(new THREE.TorusGeometry(0.068, 0.018, 10, 20), collarMat);
  collarRing.rotation.x = Math.PI * 0.5;
  collarRing.position.set(0, 0.185, 0.006);
  torso.add(collarRing);

  const neckMesh = mkMesh(new THREE.CylinderGeometry(0.046, 0.052, 0.12, 14), skinMat);
  neckMesh.position.y = 0.05;
  neck.add(neckMesh);

  // Head + anti-clipping full hair dome + nape block + swept quiff + facial features
  const headMesh = mkMesh(new THREE.SphereGeometry(0.105, 22, 18), skinMat);
  headMesh.scale.set(0.92, 1.16, 0.98);
  headGroup.add(headMesh);

  const hairDome = mkMesh(new THREE.SphereGeometry(0.122, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairDome.scale.set(0.95, 1.12, 1.03);
  hairDome.position.set(0, 0.025, -0.01);
  headGroup.add(hairDome);

  const hairNape = mkMesh(new THREE.BoxGeometry(0.185, 0.115, 0.095), hairMat);
  hairNape.position.set(0, -0.012, -0.072);
  headGroup.add(hairNape);

  const hairQuiff = mkMesh(new THREE.SphereGeometry(0.062, 16, 12), hairMat);
  hairQuiff.scale.set(1.45, 0.62, 1.05);
  hairQuiff.position.set(0.012, 0.118, 0.062);
  hairQuiff.rotation.set(0.22, -0.18, -0.14);
  headGroup.add(hairQuiff);

  if (hasCap) {
    const capMat = createToonMaterial({ color: pal.collar });
    const capCrown = mkMesh(new THREE.SphereGeometry(0.129, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
    capCrown.scale.set(0.96, 1.02, 1.05);
    capCrown.position.set(0, 0.048, -0.005);
    const capBrim = mkMesh(new THREE.CylinderGeometry(0.102, 0.108, 0.014, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9), capMat);
    capBrim.position.set(0, 0.056, 0.075);
    capBrim.rotation.x = 0.08;
    headGroup.add(capCrown, capBrim);
  }

  for (const s of [-1, 1]) {
    const ear = mkMesh(new THREE.SphereGeometry(0.024, 12, 10), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(s * 0.098, -0.005, -0.005);
    headGroup.add(ear);
  }
  const nose = mkMesh(new THREE.SphereGeometry(0.016, 12, 10), skinMat);
  nose.scale.set(0.85, 0.95, 1.35);
  nose.position.set(0, -0.012, 0.103);
  headGroup.add(nose);

  const faceInkMat = new THREE.MeshBasicMaterial({ color: CODEBRUH_INK_COLOR });
  const eyes = [-1, 1].map((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 10, 10), faceInkMat);
    eye.scale.set(1.05, 1.25, 0.7);
    eye.position.set(s * 0.036, 0.012, 0.101);
    headGroup.add(eye);
    return eye;
  });
  const brows = [-1, 1].map((s) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.008), hairMat);
    brow.position.set(s * 0.036, 0.044, 0.102);
    headGroup.add(brow);
    return brow;
  });
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.008), faceInkMat);
  mouth.position.set(0, -0.052, 0.100);
  headGroup.add(mouth);

  // Arms + articulated 4-finger (proximal/distal) + opposable thumb hands + palm sockets
  const buildArm = (side) => {
    const s = side === "left" ? -1 : 1;
    const isLongSleeve = outfit === "flannel" || outfit === "hoodie" || outfit === "prisoner" || outfit === "robber";
    const shoulder = mkNode(`${side}Shoulder`, s * 0.215, 0.128, 0);
    const elbow = mkNode(`${side}Elbow`, 0, -0.28, 0);
    const wrist = mkNode(`${side}Wrist`, 0, -0.26, 0);
    const hand = mkNode(`${side}Hand`, 0, -0.025, 0);
    const socket = mkNode(`${side}HandSocket`, 0, -0.04, 0.022);
    torso.add(shoulder);
    shoulder.add(elbow);
    elbow.add(wrist);
    wrist.add(hand);
    hand.add(socket);

    const shCap = mkMesh(new THREE.SphereGeometry(0.056, 14, 12), shirtMat, { hull: false });
    const upperArm = mkMesh(new THREE.CylinderGeometry(0.052, 0.048, 0.28, 14), isLongSleeve ? shirtMat : skinMat);
    upperArm.position.y = -0.14;
    if (!isLongSleeve) {
      const sleeve = mkMesh(new THREE.CylinderGeometry(0.057, 0.055, 0.14, 14), shirtMat);
      sleeve.position.y = -0.065;
      shoulder.add(sleeve);
    }
    const elCap = mkMesh(new THREE.SphereGeometry(0.046, 12, 10), isLongSleeve ? shirtMat : skinMat, { hull: false });
    const forearm = mkMesh(new THREE.CylinderGeometry(0.045, 0.039, 0.26, 14), isLongSleeve ? shirtMat : skinMat);
    forearm.position.y = -0.13;
    shoulder.add(shCap, upperArm);
    elbow.add(elCap, forearm);

    const palm = mkMesh(new THREE.BoxGeometry(0.068, 0.072, 0.028), skinMat);
    palm.position.y = -0.036;
    hand.add(palm);

    const fingerLens = [0.034, 0.038, 0.035, 0.028];
    const fingers = fingerLens.map((len, i) => {
      const fx = (-0.024 + i * 0.016) * -s;
      const prox = mkNode(`${side}Finger${i}Prox`, fx, -0.072, 0.002);
      const pMesh = mkMesh(new THREE.CylinderGeometry(0.0075, 0.007, len, 8), skinMat, { hull: false });
      pMesh.position.y = -len * 0.5;
      prox.add(pMesh);
      const dist = mkNode(`${side}Finger${i}Dist`, 0, -len, 0);
      const dMesh = mkMesh(new THREE.CylinderGeometry(0.0068, 0.0055, len * 0.82, 8), skinMat, { hull: false });
      dMesh.position.y = -len * 0.41;
      dist.add(dMesh);
      prox.add(dist);
      hand.add(prox);
      return { proximal: prox, distal: dist };
    });

    const thumbProx = mkNode(`${side}ThumbProx`, -s * 0.036, -0.032, 0.012);
    thumbProx.rotation.set(0.25, -s * 0.45, -s * 0.65);
    const tpMesh = mkMesh(new THREE.CylinderGeometry(0.009, 0.008, 0.032, 8), skinMat, { hull: false });
    tpMesh.position.y = -0.016;
    thumbProx.add(tpMesh);
    const thumbDist = mkNode(`${side}ThumbDist`, 0, -0.032, 0);
    const tdMesh = mkMesh(new THREE.CylinderGeometry(0.008, 0.0065, 0.026, 8), skinMat, { hull: false });
    tdMesh.position.y = -0.013;
    thumbDist.add(tdMesh);
    thumbProx.add(thumbDist);
    hand.add(thumbProx);

    hand.userData.fingers = fingers;
    hand.userData.thumb = { proximal: thumbProx, distal: thumbDist, sideSign: s };
    return { shoulder, elbow, wrist, hand, socket };
  };

  // Legs + staggered athletic feet + per-shoe contact shadow decals
  const buildLeg = (side) => {
    const s = side === "left" ? -1 : 1;
    const hip = mkNode(`${side}Hip`, s * 0.105, -0.02, s * 0.018);
    const knee = mkNode(`${side}Knee`, 0, -0.42, 0);
    const ankle = mkNode(`${side}Ankle`, 0, -0.4, 0);
    const shoe = mkNode(`${side}Shoe`, 0, 0, 0);
    shoe.rotation.y = s * 0.08;
    hips.add(hip);
    hip.add(knee);
    knee.add(ankle);
    ankle.add(shoe);

    const hipCap = mkMesh(new THREE.SphereGeometry(0.072, 14, 12), pantsMat, { hull: false });
    const thigh = mkMesh(new THREE.CylinderGeometry(0.072, 0.06, 0.42, 14), pantsMat);
    thigh.position.y = -0.21;
    const kneeCap = mkMesh(new THREE.SphereGeometry(0.058, 12, 10), pantsMat, { hull: false });
    const shin = mkMesh(new THREE.CylinderGeometry(0.057, 0.046, 0.4, 14), pantsMat);
    shin.position.y = -0.2;
    hip.add(hipCap, thigh);
    knee.add(kneeCap, shin);

    const upper = mkMesh(new THREE.BoxGeometry(0.096, 0.058, 0.21), shoeMat);
    upper.position.set(0, -0.036, 0.048);
    const toe = mkMesh(new THREE.SphereGeometry(0.048, 12, 10), shoeMat, { hull: false });
    toe.scale.set(1.0, 0.62, 1.15);
    toe.position.set(0, -0.04, 0.145);
    const sole = mkMesh(new THREE.BoxGeometry(0.102, 0.022, 0.235), soleMat);
    sole.position.set(0, -0.069, 0.056);
    shoe.add(upper, toe, sole);

    const shadow = createContactShadowDecal({ radiusX: 0.085, radiusZ: 0.145, opacity: 0.34 });
    shadow.name = `${side}ShoeShadow`;
    root.add(shadow);
    return { hip, knee, ankle, shoe, shadow };
  };

  const leftArm = buildArm("left");
  const rightArm = buildArm("right");
  const leftLeg = buildLeg("left");
  const rightLeg = buildLeg("right");

  const sc = VARIANT_SCALE[variant] ?? 1.0;
  root.scale.setScalar(sc);

  const tmpBox = new THREE.Box3();
  const tmpVec = new THREE.Vector3();
  const shoePairs = [
    [leftLeg.shoe, leftLeg.shadow],
    [rightLeg.shoe, rightLeg.shadow],
  ];

  const updateShoeShadows = (groundY = 0) => {
    root.updateMatrixWorld(true);
    for (const [shoe, shadow] of shoePairs) {
      tmpBox.setFromObject(shoe);
      tmpBox.getCenter(tmpVec);
      const lift = Math.max(0, tmpBox.min.y - groundY);
      tmpVec.y = groundY + 0.004;
      root.worldToLocal(tmpVec);
      shadow.position.copy(tmpVec);
      const fade = THREE.MathUtils.clamp(1 - lift * 1.4, 0.18, 1);
      shadow.scale.setScalar((1 + lift * 0.35) / sc);
      if (shadow.material) shadow.material.opacity = 0.34 * fade;
    }
  };

  const alignFeetToY = (targetY = 0) => {
    root.updateMatrixWorld(true);
    let minY = Infinity;
    for (const [shoe] of shoePairs) {
      tmpBox.setFromObject(shoe);
      if (tmpBox.min.y < minY) minY = tmpBox.min.y;
    }
    if (Number.isFinite(minY)) root.position.y += targetY - minY;
    updateShoeShadows(targetY);
    return root.position.y;
  };

  root.userData = {
    variant,
    outfit,
    joints: {
      hips, spine, torso, neck, headGroup,
      leftShoulder: leftArm.shoulder, leftElbow: leftArm.elbow, leftWrist: leftArm.wrist, leftHand: leftArm.hand, leftHandSocket: leftArm.socket,
      rightShoulder: rightArm.shoulder, rightElbow: rightArm.elbow, rightWrist: rightArm.wrist, rightHand: rightArm.hand, rightHandSocket: rightArm.socket,
      leftHip: leftLeg.hip, leftKnee: leftLeg.knee, leftAnkle: leftLeg.ankle, leftShoe: leftLeg.shoe,
      rightHip: rightLeg.hip, rightKnee: rightLeg.knee, rightAnkle: rightLeg.ankle, rightShoe: rightLeg.shoe,
    },
    eyes,
    brows,
    mouth,
    hips,
    spine,
    torso,
    head: headGroup,
    arms: [leftArm.shoulder, rightArm.shoulder],
    legs: [leftLeg.hip, rightLeg.hip],
    leftHand: leftArm.socket,
    rightHand: rightArm.socket,
    leftHandSocket: leftArm.socket,
    rightHandSocket: rightArm.socket,
    leftShoe: leftLeg.shoe,
    rightShoe: rightLeg.shoe,
    shoeShadows: [leftLeg.shadow, rightLeg.shadow],
    alignFeetToY,
    updateShoeShadows,
  };

  setHandPreset(root, "left", "idleRelaxed");
  setHandPreset(root, "right", "idleRelaxed");
  setFaceExpression(root, "neutral");
  alignFeetToY(0);
  return root;
}

const HAND_PRESETS = {
  idleRelaxed: { curl: [0.22, 0.28, 0.34, 0.4], dMul: 0.85, thumb: [0.25, 0.25] },
  open: { curl: [0.04, 0.04, 0.04, 0.06], dMul: 0.5, thumb: [0.1, 0.05] },
  fist: { curl: [1.45, 1.5, 1.52, 1.55], dMul: 0.95, thumb: [0.95, 0.85] },
  grip: { curl: [1.05, 1.12, 1.16, 1.2], dMul: 0.9, thumb: [0.65, 0.55] },
  point: { curl: [0.06, 1.45, 1.5, 1.52], dMul: 0.95, thumb: [0.75, 0.65] },
  pinch: { curl: [0.85, 0.28, 0.36, 0.42], dMul: 0.85, thumb: [0.78, 0.55] },
  gripProp: { curl: [1.08, 1.15, 1.2, 1.24], dMul: 0.92, thumb: [0.68, 0.58] },
  holdPlate: { curl: [0.18, 0.2, 0.22, 0.24], dMul: 0.55, thumb: [0.35, 0.25] },
  painFlinch: { curl: [0.95, 1.05, 1.12, 1.18], dMul: 0.95, thumb: [0.72, 0.65] },
  wavePanic: { curl: [0.22, 0.26, 0.32, 0.36], dMul: 0.6, thumb: [0.22, 0.18] },
};

export function setHandPreset(rig, side = "right", preset = "idleRelaxed") {
  const hand = rig?.userData?.joints?.[`${side}Hand`];
  if (!hand) return;
  const cfg = HAND_PRESETS[preset] || HAND_PRESETS.idleRelaxed;
  hand.userData.fingers.forEach((f, i) => {
    const c = cfg.curl[i] ?? 0.3;
    f.proximal.rotation.x = -c;
    f.distal.rotation.x = -c * cfg.dMul;
  });
  const { proximal, distal, sideSign } = hand.userData.thumb;
  proximal.rotation.set(cfg.thumb[0], -sideSign * 0.45, -sideSign * (0.65 - cfg.thumb[0] * 0.45));
  distal.rotation.x = -cfg.thumb[1];
}

export function setFaceExpression(rig, expr = "neutral") {
  const { brows, mouth, eyes } = rig?.userData || {};
  if (!brows || !mouth) return;
  const [lb, rb] = brows;
  lb.position.y = rb.position.y = 0.044;
  lb.rotation.z = rb.rotation.z = 0;
  mouth.scale.set(1, 1, 1);
  mouth.rotation.z = 0;
  eyes?.forEach((e) => e.scale.set(1.05, 1.25, 0.7));

  if (expr === "happy") {
    lb.position.y = rb.position.y = 0.049;
    lb.rotation.z = 0.14;
    rb.rotation.z = -0.14;
    mouth.scale.set(1.25, 1.4, 1);
  } else if (expr === "angry") {
    lb.position.y = rb.position.y = 0.039;
    lb.rotation.z = -0.34;
    rb.rotation.z = 0.34;
    mouth.scale.set(0.9, 1.3, 1);
  } else if (expr === "surprised") {
    lb.position.y = rb.position.y = 0.054;
    mouth.scale.set(0.65, 2.6, 1);
    eyes?.forEach((e) => e.scale.set(1.22, 1.42, 0.7));
  } else if (expr === "sad") {
    lb.position.y = rb.position.y = 0.042;
    lb.rotation.z = 0.28;
    rb.rotation.z = -0.28;
    mouth.scale.set(0.82, 0.9, 1);
  } else if (expr === "worried") {
    lb.position.y = rb.position.y = 0.046;
    lb.rotation.z = 0.26;
    rb.rotation.z = -0.26;
    mouth.scale.set(0.84, 1.1, 1);
  } else if (expr === "pain") {
    lb.position.y = rb.position.y = 0.038;
    lb.rotation.z = -0.32;
    rb.rotation.z = 0.32;
    mouth.scale.set(1.15, 1.85, 1);
    eyes?.forEach((e) => e.scale.set(1.18, 0.56, 0.7));
  } else if (expr === "smirk") {
    lb.rotation.z = -0.08;
    rb.rotation.z = -0.16;
    rb.position.y = 0.049;
    mouth.rotation.z = 0.18;
  }
}

export function solveArmIK(rig, side, targetWorldPos, poleWorldPos = null) {
  const j = rig?.userData?.joints;
  const shoulder = j?.[`${side}Shoulder`];
  const elbow = j?.[`${side}Elbow`];
  const wrist = j?.[`${side}Wrist`];
  if (!shoulder || !elbow || !wrist || !shoulder.parent) return false;

  const s = side === "left" ? -1 : 1;
  shoulder.parent.updateWorldMatrix(true, false);
  const invParent = new THREE.Matrix4().copy(shoulder.parent.matrixWorld).invert();
  const targetW = Array.isArray(targetWorldPos) ? new THREE.Vector3(...targetWorldPos) : targetWorldPos.clone();
  const targetL = targetW.applyMatrix4(invParent);
  const poleL = poleWorldPos
    ? (Array.isArray(poleWorldPos) ? new THREE.Vector3(...poleWorldPos) : poleWorldPos.clone()).applyMatrix4(invParent)
    : shoulder.position.clone().add(new THREE.Vector3(s * 0.22, -0.25, -0.35));

  const u = Math.abs(elbow.position.y);
  const l = Math.abs(wrist.position.y);
  const toTarget = targetL.sub(shoulder.position);
  const rawDist = toTarget.length();
  const d = THREE.MathUtils.clamp(rawDist, Math.abs(u - l) + 0.005, u + l - 0.005);
  const dir = rawDist > 1e-5 ? toTarget.divideScalar(rawDist) : new THREE.Vector3(0, -1, 0);

  const cosA = THREE.MathUtils.clamp((u * u + d * d - l * l) / (2 * u * d), -1, 1);
  const cosB = THREE.MathUtils.clamp((u * u + l * l - d * d) / (2 * u * l), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const bend = Math.PI - Math.acos(cosB);

  const polePerp = poleL.sub(shoulder.position).addScaledVector(dir, -poleL.dot(dir));
  if (polePerp.lengthSq() < 1e-6) polePerp.set(s * 0.2, 0, -1).addScaledVector(dir, -dir.z * -1);
  polePerp.normalize();

  const upperDir = dir.clone().multiplyScalar(cosA).addScaledVector(polePerp, sinA).normalize();
  const zAxis = dir.clone().multiplyScalar(sinA).addScaledVector(polePerp, -cosA).normalize();
  const yAxis = upperDir.clone().negate();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  zAxis.crossVectors(xAxis, yAxis).normalize();

  shoulder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  elbow.rotation.set(-bend, 0, 0);
  shoulder.updateMatrixWorld(true);
  return true;
}

export function setHumanPose(rig, pose = "idle", timeSec = 0, opts = {}) {
  const j = rig?.userData?.joints;
  if (!j) return;
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  const baseY = opts.baseY ?? 0.92;
  const { sin, cos, abs, max, min, pow } = Math;
  const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const setR = (o, x = 0, y = 0, z = 0) => o?.rotation?.set(x, y, z);
  const hands = (l, r = l) => { setHandPreset(rig, "left", l); setHandPreset(rig, "right", r); };
  const face = (e) => setFaceExpression(rig, opts.expression ?? e);

  const ALL = [
    "hips", "spine", "torso", "neck", "headGroup",
    "leftShoulder", "leftElbow", "leftWrist", "leftHand", "leftHandSocket",
    "rightShoulder", "rightElbow", "rightWrist", "rightHand", "rightHandSocket",
    "leftHip", "leftKnee", "leftAnkle", "leftShoe",
    "rightHip", "rightKnee", "rightAnkle", "rightShoe",
  ];
  for (const k of ALL) setR(j[k], 0, 0, 0);

  const b = sin(t * 2.1), sw = sin(t * 0.95);
  j.hips?.position?.set(sw * 0.014, baseY - 0.018 + b * 0.005, 0);
  setR(j.hips, 0.02, -sw * 0.03, sw * 0.016);
  setR(j.spine, 0.045 + b * 0.012, sw * 0.024, -sw * 0.012);
  setR(j.torso, 0.03 + b * 0.014, 0, 0);
  setR(j.neck, -0.04 - b * 0.01, -sw * 0.02, 0);
  setR(j.headGroup, -0.02, sin(t * 0.62) * 0.045, 0);
  setR(j.leftHip, -0.08, 0.06, -0.045); setR(j.leftKnee, 0.16, 0, 0); setR(j.leftAnkle, -0.08, 0, 0.03);
  setR(j.rightHip, -0.08, -0.06, 0.045); setR(j.rightKnee, 0.16, 0, 0); setR(j.rightAnkle, -0.08, 0, -0.03);
  setR(j.leftShoulder, -0.06, -0.05, -0.14 - b * 0.012); setR(j.leftElbow, -0.28, 0, 0);
  setR(j.rightShoulder, -0.06, 0.05, 0.14 + b * 0.012); setR(j.rightElbow, -0.28, 0, 0);
  hands("idleRelaxed");
  face("neutral");

  switch (pose) {
    case "idle":
      setR(j.leftWrist, 0.04 * b, 0, -0.04); setR(j.rightWrist, -0.04 * b, 0, 0.04);
      break;

    case "walk": {
      const w = t * (opts.speed ?? 4.8), s = sin(w), c = cos(w);
      const lK = 0.14 + max(0, c) * 0.56, rK = 0.14 + max(0, -c) * 0.56;
      const lH = -0.08 - s * 0.48, rH = -0.08 + s * 0.48;
      j.hips?.position?.set(s * 0.022, baseY - 0.035 + abs(c) * 0.035, 0);
      setR(j.hips, 0.05, s * 0.11, -s * 0.045); setR(j.spine, 0.08, -s * 0.13, s * 0.03);
      setR(j.torso, 0.04, -s * 0.06, 0); setR(j.headGroup, -0.04, s * 0.05, 0);
      setR(j.leftHip, lH, 0.03, -0.03); setR(j.leftKnee, lK, 0, 0); setR(j.leftAnkle, -(lH + lK) * 0.75 + s * 0.14, 0, 0);
      setR(j.rightHip, rH, -0.03, 0.03); setR(j.rightKnee, rK, 0, 0); setR(j.rightAnkle, -(rH + rK) * 0.75 - s * 0.14, 0, 0);
      setR(j.leftShoulder, s * 0.42 - 0.06, -0.05, -0.12); setR(j.leftElbow, -0.32 - max(0, -s) * 0.38, 0, 0);
      setR(j.rightShoulder, -s * 0.42 - 0.06, 0.05, 0.12); setR(j.rightElbow, -0.32 - max(0, s) * 0.38, 0, 0);
      break;
    }

    case "run": {
      const w = t * (opts.speed ?? 9.4), s = sin(w), c = cos(w);
      const lH = -0.18 - s * 0.82, rH = -0.18 + s * 0.82;
      const lK = 0.25 + max(0, c) * 1.15, rK = 0.25 + max(0, -c) * 1.15;
      j.hips?.position?.set(s * 0.028, baseY - 0.075 + abs(c) * 0.075, 0.03);
      setR(j.hips, 0.12, s * 0.18, -s * 0.06); setR(j.spine, 0.22, -s * 0.22, s * 0.04);
      setR(j.torso, 0.1, -s * 0.1, 0); setR(j.neck, -0.16, 0, 0); setR(j.headGroup, -0.08, s * 0.08, 0);
      setR(j.leftHip, lH, 0.02, -0.02); setR(j.leftKnee, lK, 0, 0); setR(j.leftAnkle, -0.22 + s * 0.32, 0, 0);
      setR(j.rightHip, rH, -0.02, 0.02); setR(j.rightKnee, rK, 0, 0); setR(j.rightAnkle, -0.22 - s * 0.32, 0, 0);
      setR(j.leftShoulder, s * 0.88 - 0.14, -0.12, -0.18); setR(j.leftElbow, -1.42 + max(0, s) * 0.35, 0, 0);
      setR(j.rightShoulder, -s * 0.88 - 0.14, 0.12, 0.18); setR(j.rightElbow, -1.42 + max(0, -s) * 0.35, 0, 0);
      hands("fist");
      break;
    }

    case "kneel":
      j.hips?.position?.set(0, baseY - 0.37 + b * 0.005, -0.02);
      setR(j.hips, 0.06, -0.08, 0.02); setR(j.spine, 0.16 + b * 0.015, 0.08, 0); setR(j.torso, 0.08, 0, 0);
      setR(j.neck, -0.12, 0, 0); setR(j.headGroup, -0.06, 0.04, 0);
      setR(j.leftHip, -1.32, 0.08, -0.08); setR(j.leftKnee, 1.38, 0, 0); setR(j.leftAnkle, -0.06, 0, 0);
      setR(j.rightHip, 0.18, -0.04, 0.05); setR(j.rightKnee, 1.48, 0, 0); setR(j.rightAnkle, -0.28, 0, 0);
      setR(j.leftShoulder, -0.58, -0.12, -0.18); setR(j.leftElbow, -0.62, 0, 0);
      setR(j.rightShoulder, -0.42, 0.14, 0.18); setR(j.rightElbow, -0.78, 0, 0);
      break;

    case "point":
      setR(j.hips, 0.02, -0.14, 0.02); setR(j.spine, 0.05, 0.16, 0); setR(j.torso, 0.03, 0.08, 0);
      setR(j.headGroup, -0.03, -0.08, 0);
      setR(j.leftHip, -0.16, 0.08, -0.06); setR(j.leftKnee, 0.24, 0, 0); setR(j.leftAnkle, -0.08, 0, 0);
      setR(j.rightHip, 0.06, -0.1, 0.06); setR(j.rightKnee, 0.14, 0, 0); setR(j.rightAnkle, -0.2, 0, 0);
      setR(j.rightShoulder, -1.38 + b * 0.02, -0.08, 0.1); setR(j.rightElbow, -0.12, 0, 0); setR(j.rightWrist, 0.04, 0, 0);
      setR(j.leftShoulder, -0.12, -0.08, -0.22); setR(j.leftElbow, -0.48, 0, 0);
      hands("idleRelaxed", "point");
      break;

    case "spray": {
      const sweep = sin(t * 2.6) * 0.24;
      j.hips?.position?.set(0, baseY - 0.04, 0);
      setR(j.hips, 0.05, -0.14, 0); setR(j.spine, 0.14, 0.12 + sweep * 0.35, 0); setR(j.headGroup, 0.04, sweep * 0.28, 0);
      setR(j.leftHip, -0.24, 0.08, -0.06); setR(j.leftKnee, 0.36, 0, 0); setR(j.leftAnkle, -0.12, 0, 0);
      setR(j.rightHip, 0.08, -0.1, 0.06); setR(j.rightKnee, 0.22, 0, 0); setR(j.rightAnkle, -0.3, 0, 0);
      setR(j.rightShoulder, -1.12, sweep, 0.12); setR(j.rightElbow, -0.46, 0, 0); setR(j.rightWrist, -0.12, sweep * 0.4, 0);
      setR(j.leftShoulder, -0.24, -0.1, -0.24); setR(j.leftElbow, -0.68, 0, 0);
      hands("idleRelaxed", "gripProp");
      break;
    }

    case "weld": {
      const weave = sin(t * 9.5) * 0.045;
      j.hips?.position?.set(0, baseY - 0.12, 0.02);
      setR(j.hips, 0.1, -0.18, 0.02); setR(j.spine, 0.32, 0.14, 0); setR(j.torso, 0.14, 0.06, 0);
      setR(j.neck, 0.16, 0, 0); setR(j.headGroup, 0.26, -0.05, 0);
      setR(j.leftHip, -0.42, 0.1, -0.08); setR(j.leftKnee, 0.66, 0, 0); setR(j.leftAnkle, -0.24, 0, 0);
      setR(j.rightHip, -0.16, -0.1, 0.08); setR(j.rightKnee, 0.48, 0, 0); setR(j.rightAnkle, -0.32, 0, 0);
      setR(j.rightShoulder, -0.92, 0.22 + weave, 0.18); setR(j.rightElbow, -1.08, 0, 0); setR(j.rightWrist, 0.18, weave, 0);
      setR(j.leftShoulder, -0.82, -0.28, -0.18); setR(j.leftElbow, -1.24, 0, 0);
      hands("grip", "gripProp");
      break;
    }

    case "drill": {
      const vib = sin(t * 44) * 0.016;
      j.hips?.position?.set(0, baseY - 0.08, 0.03);
      setR(j.hips, 0.08, -0.22, 0); setR(j.spine, 0.24, 0.2, 0); setR(j.torso, 0.1, 0.06, 0);
      setR(j.headGroup, 0.06, -0.06, 0);
      setR(j.leftHip, -0.44, 0.08, -0.08); setR(j.leftKnee, 0.62, 0, 0); setR(j.leftAnkle, -0.18, 0, 0);
      setR(j.rightHip, 0.18, -0.12, 0.08); setR(j.rightKnee, 0.26, 0, 0); setR(j.rightAnkle, -0.44, 0, 0);
      setR(j.rightShoulder, -1.16 + vib, 0.12, 0.18); setR(j.rightElbow, -0.78 - vib, 0, 0); setR(j.rightWrist, 0.1, 0, vib);
      setR(j.leftShoulder, -1.04 - vib, -0.32, -0.18); setR(j.leftElbow, -0.96 + vib, 0, 0);
      hands("grip", "gripProp");
      break;
    }

    case "throw": {
      const p = opts.progress ?? ((t * 0.85) % 1);
      const wind = clamp(p / 0.38), snap = clamp((p - 0.38) / 0.24), fol = clamp((p - 0.62) / 0.38);
      const yaw = p < 0.38 ? lerp(0, -0.58, wind) : p < 0.62 ? lerp(-0.58, 0.56, snap) : lerp(0.56, 0.32, fol);
      const rSx = p < 0.38 ? lerp(-0.2, -2.55, wind) : p < 0.62 ? lerp(-2.55, -0.52, snap) : lerp(-0.52, -0.18, fol);
      const rEx = p < 0.38 ? lerp(-0.3, -1.32, wind) : p < 0.62 ? lerp(-1.32, -0.18, snap) : lerp(-0.18, -0.68, fol);
      j.hips?.position?.set(0, baseY - 0.09, lerp(-0.04, 0.08, clamp((p - 0.3) / 0.35)));
      setR(j.hips, 0.08, yaw * 0.45, 0); setR(j.spine, lerp(-0.08, 0.26, snap), yaw * 0.75, 0);
      setR(j.leftHip, -0.48, 0.08, -0.08); setR(j.leftKnee, 0.58, 0, 0); setR(j.leftAnkle, -0.1, 0, 0);
      setR(j.rightHip, 0.28, -0.1, 0.08); setR(j.rightKnee, 0.24, 0, 0); setR(j.rightAnkle, -0.52, 0, 0);
      setR(j.rightShoulder, rSx, yaw * 0.45, 0.34); setR(j.rightElbow, rEx, 0, 0);
      setR(j.leftShoulder, lerp(-1.12, 0.25, snap), -0.2, -0.28); setR(j.leftElbow, -0.78, 0, 0);
      hands("open", p < 0.5 ? "grip" : "open");
      break;
    }

    case "reach_burn": {
      const p = opts.progress ?? ((t % 3.2) / 3.2);
      if (p < 0.32) {
        const u = clamp(p / 0.32), e = u * u * (3 - 2 * u);
        j.hips?.position?.set(0, baseY - 0.03 - e * 0.03, e * 0.04);
        setR(j.spine, 0.06 + e * 0.18, e * 0.12, 0); setR(j.torso, 0.04 + e * 0.08, 0, 0);
        setR(j.rightShoulder, lerp(-0.1, -1.22, e), lerp(0.05, 0.16, e), 0.12);
        setR(j.rightElbow, lerp(-0.32, -0.22, e), 0, 0);
        hands("idleRelaxed", "open"); face("worried");
      } else if (p < 0.56) {
        const k = 1 - pow(1 - clamp((p - 0.32) / 0.24), 4);
        j.hips?.position?.set(0, baseY - 0.04 - k * 0.11, -k * 0.06);
        setR(j.spine, lerp(0.24, -0.24, k), lerp(0.12, -0.22, k), k * 0.06);
        setR(j.torso, lerp(0.12, -0.14, k), -k * 0.12, 0);
        setR(j.headGroup, lerp(0.06, -0.24, k), -k * 0.16, k * 0.08);
        setR(j.leftHip, -0.32 * k - 0.08, 0.08, -0.06); setR(j.leftKnee, 0.16 + 0.44 * k, 0, 0); setR(j.leftAnkle, -0.08 - 0.12 * k, 0, 0);
        setR(j.rightHip, -0.34 * k - 0.08, -0.08, 0.06); setR(j.rightKnee, 0.16 + 0.48 * k, 0, 0); setR(j.rightAnkle, -0.08 - 0.14 * k, 0, 0);
        setR(j.rightShoulder, lerp(-1.22, -0.52, k), lerp(0.16, 0.28, k), lerp(0.12, 0.38, k));
        setR(j.rightElbow, lerp(-0.22, -1.65, k), 0, 0); setR(j.rightWrist, 0.32 * k, 0, 0.22 * k);
        setR(j.leftShoulder, -0.45 * k - 0.06, -0.18, -0.32 * k - 0.14); setR(j.leftElbow, -0.28 - 0.78 * k, 0, 0);
        hands("open", "painFlinch"); face("pain");
      } else {
        const sh = sin(t * 38), sh2 = cos(t * 34);
        j.hips?.position?.set(0, baseY - 0.11 + abs(sh) * 0.012, -0.04);
        setR(j.spine, -0.12, -0.14, 0.04); setR(j.torso, -0.06, -0.08, 0);
        setR(j.headGroup, 0.14, -0.22, 0.08);
        setR(j.leftHip, -0.28, 0.08, -0.06); setR(j.leftKnee, 0.46, 0, 0); setR(j.leftAnkle, -0.18, 0, 0);
        setR(j.rightHip, -0.3, -0.08, 0.06); setR(j.rightKnee, 0.5, 0, 0); setR(j.rightAnkle, -0.2, 0, 0);
        setR(j.rightShoulder, -0.64 + sh * 0.08, 0.24, 0.34 + sh2 * 0.08);
        setR(j.rightElbow, -1.48 + sh * 0.28, 0, 0);
        setR(j.rightWrist, 0.18 + sh * 0.42, sh2 * 0.28, sh * 0.46);
        setR(j.leftShoulder, -0.42, -0.2, -0.26); setR(j.leftElbow, -0.88, 0, 0);
        hands("open", "painFlinch"); face("pain");
      }
      break;
    }

    case "hold_lid":
      j.hips?.position?.set(0, baseY - 0.04, -0.02);
      setR(j.spine, -0.06 + b * 0.015, -0.12, 0.03); setR(j.headGroup, 0.06, 0.1, -0.05);
      setR(j.leftHip, -0.18, 0.08, -0.06); setR(j.leftKnee, 0.28, 0, 0); setR(j.leftAnkle, -0.1, 0, 0);
      setR(j.rightHip, -0.12, -0.08, 0.06); setR(j.rightKnee, 0.24, 0, 0); setR(j.rightAnkle, -0.12, 0, 0);
      setR(j.rightShoulder, -1.08 + b * 0.03, 0.2, 0.2); setR(j.rightElbow, -0.86, 0, 0); setR(j.rightWrist, 0.24, -0.12, 0);
      setR(j.leftShoulder, -0.52, -0.18, -0.22); setR(j.leftElbow, -0.92, 0, 0);
      hands("open", "gripProp"); face("worried");
      break;

    case "carry_plate":
      j.hips?.position?.set(sw * 0.012, baseY - 0.022 + b * 0.005, 0);
      setR(j.spine, 0.04 + b * 0.01, -0.06, 0); setR(j.torso, 0.02, 0, 0);
      setR(j.headGroup, 0.08, 0.05, 0);
      setR(j.leftShoulder, -0.18, -0.08, -0.16);
      setR(j.leftElbow, -1.45, 0, 0);
      setR(j.leftWrist, -0.01 * b, 0, 0);
      setR(j.rightShoulder, -0.72 + b * 0.02, 0.18, 0.18);
      setR(j.rightElbow, -0.78 - b * 0.03, 0, 0);
      setR(j.rightWrist, 0.12, -0.08, 0);
      hands("holdPlate", "gripProp");
      break;

    case "push_heavy": {
      const tr = sin(t * 28) * 0.014;
      j.hips?.position?.set(0, baseY - 0.18, 0.08);
      setR(j.hips, 0.22, -0.08, 0); setR(j.spine, 0.42 + tr, 0.06, 0); setR(j.torso, 0.2, 0, 0);
      setR(j.neck, -0.22, 0, 0); setR(j.headGroup, -0.12, 0, 0);
      setR(j.leftHip, -0.72, 0.06, -0.07); setR(j.leftKnee, 0.94, 0, 0); setR(j.leftAnkle, -0.22, 0, 0);
      setR(j.rightHip, 0.46, -0.06, 0.07); setR(j.rightKnee, 0.28, 0, 0); setR(j.rightAnkle, -0.74, 0, 0);
      setR(j.leftShoulder, -1.32 + tr, -0.12, -0.14); setR(j.leftElbow, -0.34, 0, 0); setR(j.leftWrist, -0.68, 0, 0);
      setR(j.rightShoulder, -1.32 - tr, 0.12, 0.14); setR(j.rightElbow, -0.34, 0, 0); setR(j.rightWrist, -0.68, 0, 0);
      hands("open"); face("angry");
      break;
    }

    case "wave_panic": {
      const wL = sin(t * 14.2), wR = sin(t * 15.8 + 1.15), kB = abs(sin(t * 7.6));
      j.hips?.position?.set(sin(t * 6.5) * 0.032, baseY - 0.09 - kB * 0.065, 0);
      setR(j.hips, 0.06, sin(t * 7.2) * 0.1, sin(t * 6.5) * 0.05);
      setR(j.spine, -0.05 + kB * 0.06, -sin(t * 7.2) * 0.12, -sin(t * 6.5) * 0.06);
      setR(j.headGroup, -0.08, sin(t * 9.5) * 0.18, sin(t * 8.2) * 0.08);
      setR(j.leftHip, -0.24 - kB * 0.14, 0.09, -0.06); setR(j.leftKnee, 0.4 + kB * 0.24, 0, 0); setR(j.leftAnkle, -0.16 - kB * 0.1, 0, 0);
      setR(j.rightHip, -0.22 - kB * 0.14, -0.09, 0.06); setR(j.rightKnee, 0.38 + kB * 0.24, 0, 0); setR(j.rightAnkle, -0.16 - kB * 0.1, 0, 0);
      setR(j.leftShoulder, -2.18 + wL * 0.18, 0.1, -0.56 - wL * 0.22); setR(j.leftElbow, -0.68 + wL * 0.26, 0, 0); setR(j.leftWrist, 0, 0, -wL * 0.28);
      setR(j.rightShoulder, -2.30 + wR * 0.2, -0.1, 0.54 + wR * 0.22); setR(j.rightElbow, -0.78 - wR * 0.26, 0, 0); setR(j.rightWrist, 0, 0, wR * 0.28);
      hands("wavePanic"); face("worried");
      break;
    }

    case "panic_hands_on_head": {
      const tr = sin(t * 24) * 0.024;
      j.hips?.position?.set(0, baseY - 0.08 + abs(tr) * 0.2, -0.02);
      setR(j.spine, 0.1, tr * 1.4, 0); setR(j.torso, 0.06, 0, 0);
      setR(j.headGroup, -0.06, sin(t * 5.4) * 0.14, tr * 1.6);
      setR(j.leftHip, -0.22, 0.08, -0.07); setR(j.leftKnee, 0.38, 0, 0); setR(j.leftAnkle, -0.16, 0, 0);
      setR(j.rightHip, -0.22, -0.08, 0.07); setR(j.rightKnee, 0.38, 0, 0); setR(j.rightAnkle, -0.16, 0, 0);
      setR(j.leftShoulder, -2.36 + tr, 0.22, -0.62); setR(j.leftElbow, -1.78, 0, 0.28); setR(j.leftWrist, 0.18, 0, 0.15);
      setR(j.rightShoulder, -2.36 - tr, -0.22, 0.62); setR(j.rightElbow, -1.78, 0, -0.28); setR(j.rightWrist, 0.18, 0, -0.15);
      hands("open"); face("surprised");
      break;
    }

    case "sit":
      j.hips?.position?.set(0, opts.seatHeight ?? 0.48, -0.06);
      setR(j.hips, -0.04, 0, 0); setR(j.spine, 0.08 + b * 0.014, 0, 0); setR(j.torso, 0.04 + b * 0.012, 0, 0);
      setR(j.headGroup, -0.03, sin(t * 0.55) * 0.05, 0);
      setR(j.leftHip, -1.48, 0.08, -0.07); setR(j.leftKnee, 1.48, 0, 0); setR(j.leftAnkle, 0.02, 0, 0);
      setR(j.rightHip, -1.46, -0.08, 0.07); setR(j.rightKnee, 1.46, 0, 0); setR(j.rightAnkle, 0.02, 0, 0);
      setR(j.leftShoulder, -0.34, -0.12, -0.16); setR(j.leftElbow, -0.82, 0, 0);
      setR(j.rightShoulder, -0.34, 0.12, 0.16); setR(j.rightElbow, -0.82, 0, 0);
      break;
  }
}
