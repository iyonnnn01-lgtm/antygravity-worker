import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "./shaders/toon-outline.js";

function makeTorsoGeometry() {
  const pts = [
    [0.001, -0.58],
    [0.16, -0.55],
    [0.3, -0.44],
    [0.38, -0.26],
    [0.39, -0.06],
    [0.35, 0.16],
    [0.32, 0.36],
    [0.24, 0.49],
    [0.001, 0.54],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const billUpturn = (t) => 0.042 * t * t - 0.012 * t;

function makeBillGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.155, -0.03);
  s.bezierCurveTo(-0.15, 0.09, -0.215, 0.2, -0.195, 0.31);
  s.bezierCurveTo(-0.175, 0.39, -0.09, 0.42, 0, 0.42);
  s.bezierCurveTo(0.09, 0.42, 0.175, 0.39, 0.195, 0.31);
  s.bezierCurveTo(0.215, 0.2, 0.15, 0.09, 0.155, -0.03);
  s.quadraticCurveTo(0, -0.06, -0.155, -0.03);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 5,
    curveSegments: 20,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.0275, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((z + 0.04) / 0.46, 0, 1);
    const y = pos.getY(i) * (1 - 0.25 * t) + billUpturn(t);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

const tailDroop = (t) => -0.18 * t * (0.4 + 0.6 * t);
const tailTopY = (z) => {
  const t = THREE.MathUtils.clamp(-z / 0.86, 0, 1);
  return 0.0585 * (1.18 - 0.48 * t) + tailDroop(t);
};

function makeTailGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.13, -0.02);
  s.bezierCurveTo(-0.18, 0.18, -0.26, 0.42, -0.23, 0.65);
  s.bezierCurveTo(-0.2, 0.78, -0.1, 0.84, 0, 0.84);
  s.bezierCurveTo(0.1, 0.84, 0.2, 0.78, 0.23, 0.65);
  s.bezierCurveTo(0.26, 0.42, 0.18, 0.18, 0.13, -0.02);
  s.quadraticCurveTo(0, -0.06, -0.13, -0.02);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.0325, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(-z / 0.86, 0, 1);
    const y = pos.getY(i) * (1.18 - 0.48 * t) + tailDroop(t);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeWebbedFootGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.052, -0.02);
  s.quadraticCurveTo(-0.095, 0.07, -0.125, 0.185);
  s.quadraticCurveTo(-0.115, 0.205, -0.095, 0.19);
  s.quadraticCurveTo(-0.062, 0.145, -0.025, 0.215);
  s.quadraticCurveTo(0, 0.24, 0.025, 0.215);
  s.quadraticCurveTo(0.062, 0.145, 0.095, 0.19);
  s.quadraticCurveTo(0.115, 0.205, 0.125, 0.185);
  s.quadraticCurveTo(0.095, 0.07, 0.052, -0.02);
  s.quadraticCurveTo(0, -0.045, -0.052, -0.02);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.031, 0);
  geo.computeVertexNormals();
  return geo;
}

export function buildProceduralPlatypus() {
  const g = new THREE.Group();
  g.name = "ProceduralPlatypus";

  const furMat = createToonMaterial({ color: 0x6b4530, bands: 3 });
  const furDarkMat = createToonMaterial({ color: 0x543524, bands: 3 });
  const bellyMat = createToonMaterial({ color: 0xe4c99e, bands: 3 });
  const billMat = createToonMaterial({ color: 0x4c5666, bands: 3 });
  const billRimMat = createToonMaterial({ color: 0x313844, bands: 2 });
  const tailMat = createToonMaterial({ color: 0x523627, bands: 3 });
  const tailHatchMat = createToonMaterial({ color: 0x321f17, bands: 2 });
  const footMat = createToonMaterial({ color: 0x4b5563, bands: 3 });
  const scleraMat = createToonMaterial({ color: 0xfbf8f2, bands: 2 });
  const inkMat = createToonMaterial({ color: CODEBRUH_INK_COLOR, bands: 2 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const ink = (mesh, extrude = 0.018, hull = true, castShadow = true) =>
    addInkOutline(mesh, { extrude, hull, color: CODEBRUH_INK_COLOR, castShadow });

  // 1. Streamlined otter-like torso + warm cream-tan ventral belly patch
  const torso = ink(new THREE.Mesh(makeTorsoGeometry(), furMat), 0.018, true, true);
  torso.scale.set(1.08, 0.84, 1.0);
  torso.position.set(0, 0.39, -0.02);
  g.add(torso);

  const belly = ink(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), bellyMat), 0.01, false, false);
  belly.scale.set(0.28, 0.16, 0.45);
  belly.position.set(0, 0.215, 0.01);
  g.add(belly);

  // 2. Rounded low head + signature upturned rubbery duck bill
  const head = new THREE.Group();
  head.position.set(0, 0.43, 0.42);
  g.add(head);

  const neckJoin = ink(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), furMat), 0.014, false, true);
  neckJoin.scale.set(1.06, 0.84, 0.95);
  neckJoin.position.set(0, -0.02, -0.04);
  head.add(neckJoin);

  const cranium = ink(new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), furMat), 0.018, true, true);
  cranium.scale.set(1.12, 0.84, 1.1);
  cranium.position.set(0, 0.03, 0.12);
  head.add(cranium);

  for (const side of [-1, 1]) {
    const cheek = ink(new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), furMat), 0.012, false, false);
    cheek.scale.set(1.0, 0.78, 1.1);
    cheek.position.set(side * 0.19, -0.03, 0.15);
    head.add(cheek);
  }

  const bill = new THREE.Group();
  bill.position.set(0, -0.015, 0.31);
  head.add(bill);

  const billMesh = ink(new THREE.Mesh(makeBillGeometry(), billMat), 0.015, true, true);
  bill.add(billMesh);

  const billShield = ink(new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), billMat), 0.01, false, false);
  billShield.scale.set(1.12, 0.48, 0.45);
  billShield.position.set(0, 0.032, -0.02);
  bill.add(billShield);

  const lowerBill = ink(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), billRimMat), 0.01, false, true);
  lowerBill.scale.set(0.95, 0.22, 1.45);
  lowerBill.position.set(0, -0.034, 0.16);
  bill.add(lowerBill);

  const rimPts = [
    [-0.172, 0.01],
    [-0.188, 0.14],
    [-0.218, 0.27],
    [-0.175, 0.375],
    [-0.085, 0.432],
    [0, 0.442],
    [0.085, 0.432],
    [0.175, 0.375],
    [0.218, 0.27],
    [0.188, 0.14],
    [0.172, 0.01],
  ].map(([x, z]) => {
    const t = THREE.MathUtils.clamp((z + 0.04) / 0.46, 0, 1);
    return new THREE.Vector3(x, billUpturn(t) - 0.004, z);
  });
  const rimCurve = new THREE.CatmullRomCurve3(rimPts);
  const rimGroove = ink(new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 32, 0.0085, 6, false), billRimMat), 0.005, false, false);
  bill.add(rimGroove);

  const nostrilGeo = new THREE.SphereGeometry(0.018, 10, 8);
  for (const side of [-1, 1]) {
    const nostril = ink(new THREE.Mesh(nostrilGeo, billRimMat), 0.004, false, false);
    nostril.scale.set(0.85, 0.52, 1.35);
    nostril.position.set(side * 0.038, 0.052, 0.22);
    nostril.rotation.set(-0.08, side * 0.22, 0);
    bill.add(nostril);
  }

  // 3. Crisp cartoon eyes + sleeping/blinking closedArc lid bar
  const lids = [];
  const scleraGeo = new THREE.SphereGeometry(0.068, 16, 12);
  const pupilGeo = new THREE.SphereGeometry(0.042, 14, 10);
  const glintGeo = new THREE.SphereGeometry(0.015, 10, 8);
  const microGlintGeo = new THREE.SphereGeometry(0.007, 8, 6);
  const lidArcGeo = new THREE.TorusGeometry(0.056, 0.012, 8, 18, Math.PI * 0.78);

  for (const side of [-1, 1]) {
    const eyeAnchor = new THREE.Group();
    eyeAnchor.position.set(side * 0.165, 0.105, 0.265);
    eyeAnchor.rotation.set(-0.08, side * 0.52, 0);
    head.add(eyeAnchor);

    const eye = new THREE.Group();
    eyeAnchor.add(eye);

    const sclera = ink(new THREE.Mesh(scleraGeo, scleraMat), 0.009, true, false);
    sclera.scale.set(1.0, 1.08, 0.62);
    eye.add(sclera);

    const pupil = ink(new THREE.Mesh(pupilGeo, inkMat), 0.004, false, false);
    pupil.scale.set(1.0, 1.12, 0.45);
    pupil.position.set(side * -0.006, 0.002, 0.032);
    eye.add(pupil);

    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * 0.014, 0.022, 0.048);
    eye.add(glint);

    const microGlint = new THREE.Mesh(microGlintGeo, glintMat);
    microGlint.position.set(side * -0.014, -0.015, 0.046);
    eye.add(microGlint);

    const closedArc = ink(new THREE.Mesh(lidArcGeo, inkMat), 0.004, false, false);
    closedArc.rotation.z = -Math.PI * 0.89;
    closedArc.position.set(0, 0.038, 0.04);
    closedArc.visible = false;
    eyeAnchor.add(closedArc);

    lids.push({ eye, closedArc });
  }

  function setBlink(amount01) {
    const b = THREE.MathUtils.clamp(Number(amount01) || 0, 0, 1);
    const closed = b >= 0.72;
    const openScaleY = Math.max(0.06, 1 - b * 1.25);
    for (const { eye, closedArc } of lids) {
      eye.visible = !closed;
      eye.scale.y = openScaleY;
      closedArc.visible = closed;
    }
  }

  // 4. Wide flat cross-hatched beaver paddle tail pivoted at rear base
  const tail = new THREE.Group();
  tail.position.set(0, 0.33, -0.54);
  g.add(tail);

  const tailJoin = ink(new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), furMat), 0.012, false, true);
  tailJoin.scale.set(1.15, 0.75, 0.9);
  tailJoin.position.set(0, 0, 0.03);
  tail.add(tailJoin);

  const tailPaddle = ink(new THREE.Mesh(makeTailGeometry(), tailMat), 0.018, true, true);
  tail.add(tailPaddle);

  const hatchCenters = [
    [-0.22, 0.11, 0.07],
    [-0.36, 0.145, 0.08],
    [-0.5, 0.15, 0.08],
    [-0.64, 0.115, 0.07],
  ];
  for (const [zc, dx, dz] of hatchCenters) {
    for (const dir of [-1, 1]) {
      const z0 = zc - dz;
      const z1 = zc + dz;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-dir * dx, tailTopY(z0) + 0.002, z0),
        new THREE.Vector3(0, tailTopY(zc) + 0.003, zc),
        new THREE.Vector3(dir * dx, tailTopY(z1) + 0.002, z1),
      ]);
      const rib = ink(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.0065, 5, false), tailHatchMat), 0.003, false, false);
      tail.add(rib);
    }
  }

  // 5. Four short splayed aquatic legs + 3-toed fanned webbed feet grounded at y = 0
  const legs = [];
  const capGeo = new THREE.SphereGeometry(0.115, 14, 10);
  const limbGeo = new THREE.CapsuleGeometry(0.072, 0.11, 6, 12);
  const ankleGeo = new THREE.SphereGeometry(0.056, 12, 8);
  const webGeo = makeWebbedFootGeometry();
  const toeRidgeGeo = new THREE.CapsuleGeometry(0.015, 0.115, 5, 8);
  const clawGeo = new THREE.ConeGeometry(0.013, 0.032, 6);

  const legSpecs = [
    { name: "frontLeft", side: 1, front: true, x: 0.27, z: 0.26 },
    { name: "frontRight", side: -1, front: true, x: -0.27, z: 0.26 },
    { name: "backLeft", side: 1, front: false, x: 0.3, z: -0.26 },
    { name: "backRight", side: -1, front: false, x: -0.3, z: -0.26 },
  ];

  for (const { name, side, front, x, z } of legSpecs) {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(x, 0.24, z);
    g.add(leg);

    const shoulderCap = ink(new THREE.Mesh(capGeo, furMat), 0.014, false, true);
    shoulderCap.scale.set(0.95, 0.9, 1.05);
    shoulderCap.position.set(0, 0.01, 0);
    leg.add(shoulderCap);

    const limb = ink(new THREE.Mesh(limbGeo, furDarkMat), 0.014, true, true);
    limb.position.set(side * 0.075, -0.1, front ? 0.025 : -0.02);
    limb.rotation.set(front ? 0.14 : -0.12, 0, side * 0.42);
    leg.add(limb);

    const ankle = ink(new THREE.Mesh(ankleGeo, footMat), 0.008, false, false);
    ankle.position.set(side * 0.125, -0.195, front ? 0.045 : -0.032);
    leg.add(ankle);

    const foot = new THREE.Group();
    foot.position.set(side * 0.125, -0.24, front ? 0.05 : -0.03);
    foot.rotation.y = side * (front ? 0.42 : 0.62);
    leg.add(foot);

    const web = ink(new THREE.Mesh(webGeo, footMat), 0.011, true, true);
    foot.add(web);

    for (const [angle, lenScale] of [
      [-0.48, 0.94],
      [0, 1.08],
      [0.48, 0.94],
    ]) {
      const toePivot = new THREE.Group();
      toePivot.position.set(0, 0.034, 0.02);
      toePivot.rotation.y = angle;
      foot.add(toePivot);

      const ridge = ink(new THREE.Mesh(toeRidgeGeo, footMat), 0.005, false, false);
      ridge.rotation.x = Math.PI / 2;
      ridge.scale.set(1, lenScale, 0.72);
      ridge.position.set(0, 0, 0.085 * lenScale);
      toePivot.add(ridge);

      const claw = ink(new THREE.Mesh(clawGeo, billRimMat), 0.004, false, false);
      claw.rotation.x = Math.PI / 2 + 0.12;
      claw.position.set(0, -0.006, 0.175 * lenScale);
      toePivot.add(claw);
    }

    legs.push(leg);
  }

  // 6. Diagonal 3/4 showcase stance
  g.rotation.y = 0.78;
  g.userData = { lids, tail, head, bill, legs, setBlink };
  return g;
}
