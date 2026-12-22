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
  const dotGeo = new THREE.SphereGeometry(0.028, 10, 10);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(dotGeo, dotMat);
    n.position.set(side * 0.085, 0.51, 1.62);
    g.add(n);
  }

  // High-contrast cartoon eyes (white sclera + dark pupil + tiny glint) so open vs closed reads instantly on mobile!
  const lids = [];
  const scleraGeo = new THREE.SphereGeometry(0.11, 14, 14);
  const pupilGeo = new THREE.SphereGeometry(0.068, 12, 12);
  const glintGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const closedLineMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    const sclera = addInkHull(new THREE.Mesh(scleraGeo, whiteMat), 1.12);
    const pupil = new THREE.Mesh(pupilGeo, dotMat);
    pupil.position.set(side * 0.025, 0.005, 0.062);
    const glint = new THREE.Mesh(glintGeo, whiteMat);
    glint.position.set(side * 0.042, 0.032, 0.112);
    eye.add(sclera, pupil, glint);
    eye.position.set(side * 0.34, 0.72, 1.11);
    g.add(eye);

    // Closed-eye sleeping arc bar (scales in cleanly when blink=1)
    const closedArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.022, 8, 16, Math.PI),
      closedLineMat
    );
    closedArc.position.set(side * 0.38, 0.71, 1.16);
    closedArc.rotation.y = side * 0.55;
    closedArc.rotation.z = Math.PI; // curved smile/sleeping lid
    closedArc.visible = false;
    g.add(closedArc);

    lids.push({ eye, closedArc });
  }

  // Slight helper for crisp ink hull on sclera
  function addInkHull(m, s) {
    const h = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.BackSide }));
    h.scale.setScalar(s);
    m.add(h);
    return m;
  }

  // Signature wide flat beaver paddle tail
  const tail = toonPart(new THREE.SphereGeometry(0.5, 22, 14), fur, 1.055);
  tail.scale.set(0.92, 0.22, 1.75);
  tail.position.set(0, 0.34, -1.38);
  tail.rotation.x = -0.05;
  g.add(tail);

  // 4 smooth rounded legs + splayed webbed feet resting cleanly on ground (y ~ 0)
  const legGeo = new THREE.CapsuleGeometry(0.13, 0.16, 6, 12);
  const webGeo = new THREE.CylinderGeometry(0.17, 0.23, 0.065, 12);
  const footCoords = [
    [-0.56, 0.16, 0.52, -0.35],
    [0.56, 0.16, 0.52, 0.35],
    [-0.54, 0.16, -0.46, -0.5],
    [0.54, 0.16, -0.46, 0.5],
  ];
  for (const [fx, fy, fz, yaw] of footCoords) {
    const leg = toonPart(legGeo, fur, 1.07);
    leg.position.set(fx * 0.9, fy + 0.04, fz);
    leg.rotation.z = fx < 0 ? 0.28 : -0.28;
    g.add(leg);

    const web = toonPart(webGeo, footColor, 1.07);
    web.scale.set(1.05, 1, 1.38);
    web.position.set(fx * 1.12, 0.035, fz + 0.14);
    web.rotation.y = yaw;
    g.add(web);
  }

  // Natural diagonal 3/4 profile (head toward camera-right, beaver tail visible back-left!)
  g.rotation.y = 0.78;
  g.userData.lids = lids;
  g.userData.tail = tail;
  g.userData.head = head;
  g.userData.bill = bill;
  return g;
}
