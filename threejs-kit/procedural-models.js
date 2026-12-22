import * as THREE from "three";

/**
 * Tier-2 Procedural Fallback Examples (used when no external .glb is available).
 * Demonstrates how Claude should build recognizable, stylized, grounded animals/props
 * instead of shipping abstract placeholders like TorusKnotGeometry.
 *
 * Every builder returns a THREE.Group whose origin is centered and grounded cleanly
 * after scene.js runs Box3 auto-grounding.
 */

function createToonGrad() {
  const data = new Uint8Array([
    135, 135, 135, 255,
    208, 208, 208, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const grad = createToonGrad();

function toonPart(geo, colorHex, inkScale = 1.055) {
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshToonMaterial({ color: colorHex, gradientMap: grad })
  );
  // Crisp back-face ink hull matching codebruh-toon
  const hull = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.BackSide })
  );
  hull.name = "__ink_hull";
  hull.scale.setScalar(inkScale);
  mesh.add(hull);
  return mesh;
}

export function buildProceduralPlatypus() {
  const g = new THREE.Group();
  const fur = 0x5d4030;
  const bellyColor = 0xa68970;
  const billColor = 0x4b5563;
  const footColor = 0x374151;

  // Streamlined body torso
  const body = toonPart(new THREE.SphereGeometry(0.72, 24, 18), fur, 1.045);
  body.scale.set(0.95, 0.62, 1.48);
  body.position.set(0, 0.48, 0);
  g.add(body);

  // Warm lighter belly
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 20, 14),
    new THREE.MeshToonMaterial({ color: bellyColor, gradientMap: grad })
  );
  belly.scale.set(0.84, 0.36, 1.28);
  belly.position.set(0, 0.28, 0.04);
  g.add(belly);

  // Head seamlessly joined at front
  const head = toonPart(new THREE.SphereGeometry(0.46, 22, 16), fur, 1.055);
  head.scale.set(1.0, 0.72, 1.1);
  head.position.set(0, 0.56, 0.92);
  g.add(head);

  // Signature flat duck bill
  const bill = toonPart(new THREE.CylinderGeometry(0.28, 0.36, 0.14, 20), billColor, 1.06);
  bill.scale.set(1.05, 0.9, 1.55);
  bill.position.set(0, 0.44, 1.55);
  bill.rotation.x = 0.08;
  g.add(bill);

  // Nostril dots
  const dotGeo = new THREE.SphereGeometry(0.032, 10, 10);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(dotGeo, dotMat);
    n.position.set(side * 0.09, 0.51, 1.66);
    g.add(n);
  }

  // Expressive eyes + eyelids (can blink via scale/position in animation!)
  const eyes = [];
  const lids = [];
  const eyeGeo = new THREE.SphereGeometry(0.068, 12, 12);
  const pupilGeo = new THREE.SphereGeometry(0.034, 10, 10);
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidGeo = new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const lidMat = new THREE.MeshToonMaterial({ color: fur, gradientMap: grad, side: THREE.DoubleSide });

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    const ball = new THREE.Mesh(eyeGeo, dotMat);
    const glint = new THREE.Mesh(pupilGeo, whiteMat);
    glint.position.set(side * 0.015, 0.028, 0.048);
    eye.add(ball, glint);
    eye.position.set(side * 0.31, 0.69, 1.15);
    g.add(eye);
    eyes.push(eye);

    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.position.copy(eye.position);
    lid.rotation.x = -0.9; // open by default
    g.add(lid);
    lids.push(lid);
  }

  // Signature wide flat beaver paddle tail
  const tail = toonPart(new THREE.SphereGeometry(0.46, 20, 14), fur, 1.055);
  tail.scale.set(0.95, 0.24, 1.62);
  tail.position.set(0, 0.34, -1.25);
  tail.rotation.x = -0.06;
  g.add(tail);

  // 4 splayed webbed feet resting cleanly on ground (y ~ 0)
  const legGeo = new THREE.BoxGeometry(0.28, 0.22, 0.34);
  const webGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.07, 12);
  const footCoords = [
    [-0.58, 0.14, 0.52, -0.35],
    [0.58, 0.14, 0.52, 0.35],
    [-0.56, 0.14, -0.46, -0.5],
    [0.56, 0.14, -0.46, 0.5],
  ];
  for (const [fx, fy, fz, yaw] of footCoords) {
    const leg = toonPart(legGeo, fur, 1.07);
    leg.position.set(fx * 0.88, fy + 0.08, fz);
    leg.rotation.y = yaw;
    g.add(leg);

    const web = toonPart(webGeo, footColor, 1.07);
    web.scale.set(1.05, 1, 1.35);
    web.position.set(fx * 1.12, 0.04, fz + 0.16);
    web.rotation.y = yaw;
    g.add(web);
  }

  // Rotate slightly angled toward camera for strong 3/4 silhouette on Frame 0
  g.rotation.y = -0.58;
  g.userData.lids = lids;
  g.userData.tail = tail;
  return g;
}
