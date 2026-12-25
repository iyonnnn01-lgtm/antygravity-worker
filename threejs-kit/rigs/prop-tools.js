import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";

let toonUsesOptionsObject = null;

function detectToonSignature() {
  if (toonUsesOptionsObject !== null) return toonUsesOptionsObject;
  const probeColor = 0x2a5c8a;
  try {
    const mat = createToonMaterial(probeColor);
    const hex =
      mat?.color?.getHex?.() ??
      mat?.uniforms?.uColor?.value?.getHex?.() ??
      mat?.uniforms?.color?.value?.getHex?.();
    mat?.dispose?.();
    if (hex === probeColor) {
      toonUsesOptionsObject = false;
      return false;
    }
  } catch {
    // Fall back to options-object signature
  }
  toonUsesOptionsObject = true;
  return true;
}

function makeToon(color, options = {}) {
  const mat = detectToonSignature()
    ? createToonMaterial({ color, ...options })
    : createToonMaterial(color, options);
  if (mat && options) {
    if (options.map !== undefined && "map" in mat && mat.map !== options.map) {
      mat.map = options.map;
      mat.needsUpdate = true;
    }
    if (options.emissive !== undefined && mat.emissive?.set) {
      mat.emissive.set(options.emissive);
    }
    if (options.emissiveIntensity !== undefined && "emissiveIntensity" in mat) {
      mat.emissiveIntensity = options.emissiveIntensity;
    }
    if (options.transparent !== undefined) {
      mat.transparent = options.transparent;
    }
    if (options.opacity !== undefined && "opacity" in mat) {
      mat.opacity = options.opacity;
    }
    if (options.side !== undefined) {
      mat.side = options.side;
    }
    if (options.depthWrite !== undefined) {
      mat.depthWrite = options.depthWrite;
    }
  }
  return mat;
}

function makeMesh(geometry, material, outlineThickness = 0.01, castShadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  if (outlineThickness > 0) {
    addInkOutline(mesh, { extrude: outlineThickness, color: CODEBRUH_INK_COLOR, castShadow });
  }
  return mesh;
}

function createMulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas2D(width, height) {
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

function createSprayLabelTexture(baseHex) {
  const canvas = createCanvas2D(512, 256);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const baseColor = new THREE.Color(baseHex);
  const accentColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.18);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = "#f2efe6";
  ctx.fillRect(0, 44, 512, 168);

  ctx.fillStyle = "#19191b";
  ctx.fillRect(0, 40, 512, 6);
  ctx.fillRect(0, 210, 512, 6);

  ctx.fillStyle = "#d92b2b";
  ctx.fillRect(0, 52, 512, 18);

  ctx.fillStyle = `#${accentColor.getHexString()}`;
  ctx.beginPath();
  ctx.roundRect(166, 86, 180, 74, 12);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#19191b";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("HIGH HEAT", 256, 123);

  ctx.fillStyle = "#22262b";
  ctx.font = "800 22px sans-serif";
  ctx.fillText("GRILL COAT", 256, 184);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createSardineBannerTexture() {
  const canvas = createCanvas2D(1024, 512);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const w = 1024;
  const h = 512;

  ctx.fillStyle = "#c92a22";
  ctx.fillRect(0, 0, w, h);

  // Outer gold frame
  ctx.strokeStyle = "#f2c144";
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.roundRect(26, 26, w - 52, h - 52, 120);
  ctx.stroke();

  // Inner ink trim
  ctx.strokeStyle = "#1a1412";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(44, 44, w - 88, h - 88, 102);
  ctx.stroke();

  // Subtle cream/gold center band
  ctx.fillStyle = "#f6d160";
  ctx.beginPath();
  ctx.roundRect(78, 166, w - 156, 178, 66);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#1a1412";
  ctx.stroke();

  // Top "SARDEN" title
  ctx.font = "900 94px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 14;
  ctx.strokeStyle = "#1a1412";
  ctx.strokeText("SARDEN", w * 0.5, 112);
  ctx.fillStyle = "#ffd659";
  ctx.fillText("SARDEN", w * 0.5, 112);

  // Fish silhouette centered in gold band
  ctx.save();
  ctx.translate(w * 0.5, 255);

  // Tail fin
  ctx.beginPath();
  ctx.moveTo(155, 0);
  ctx.lineTo(252, -52);
  ctx.quadraticCurveTo(222, 0, 252, 52);
  ctx.closePath();
  ctx.fillStyle = "#b8221c";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#1a1412";
  ctx.stroke();

  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-40, -40);
  ctx.quadraticCurveTo(22, -82, 82, -32);
  ctx.closePath();
  ctx.fillStyle = "#b8221c";
  ctx.fill();
  ctx.stroke();

  // Ventral fin
  ctx.beginPath();
  ctx.moveTo(20, 38);
  ctx.quadraticCurveTo(60, 68, 92, 30);
  ctx.closePath();
  ctx.fillStyle = "#b8221c";
  ctx.fill();
  ctx.stroke();

  // Main streamlined sardine body
  ctx.beginPath();
  ctx.moveTo(-245, 2);
  ctx.bezierCurveTo(-185, -62, 65, -62, 175, -6);
  ctx.lineTo(175, 6);
  ctx.bezierCurveTo(65, 62, -185, 62, -245, 2);
  ctx.closePath();
  ctx.fillStyle = "#c92a22";
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#1a1412";
  ctx.stroke();

  // Highlight belly stripe
  ctx.beginPath();
  ctx.moveTo(-195, 14);
  ctx.bezierCurveTo(-90, 42, 45, 38, 142, 8);
  ctx.strokeStyle = "#f7cf60";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.stroke();

  // Gill arc
  ctx.beginPath();
  ctx.arc(-132, 0, 34, -0.78, 0.78);
  ctx.strokeStyle = "#1a1412";
  ctx.lineWidth = 8;
  ctx.stroke();

  // Eye
  ctx.beginPath();
  ctx.arc(-186, -8, 13, 0, Math.PI * 2);
  ctx.fillStyle = "#fff4cf";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#1a1412";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-190, -8, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#1a1412";
  ctx.fill();

  // Side accent waves
  ctx.strokeStyle = "#b8221c";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  for (const xSign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(xSign * 290, -18);
    ctx.lineTo(xSign * 345, -18);
    ctx.moveTo(xSign * 282, 18);
    ctx.lineTo(xSign * 336, 18);
    ctx.stroke();
  }

  ctx.restore();

  // Bottom "SARDEN" text
  ctx.font = "900 72px sans-serif";
  ctx.lineWidth = 12;
  ctx.strokeStyle = "#1a1412";
  ctx.strokeText("SARDEN", w * 0.5, 412);
  ctx.fillStyle = "#fff1c2";
  ctx.fillText("SARDEN", w * 0.5, 412);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createCurvedFlameGeometry(radius, height, bendX, bendZ, radialSegments = 9, heightSegments = 6) {
  const geom = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments, false);
  geom.translate(0, height * 0.5, 0);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / Math.max(height, 1e-4), 0, 1);
    const bulge = 1 + Math.sin(t * Math.PI) * 0.28 - t * t * 0.22;
    const sway = Math.pow(t, 1.75);
    const ripple = Math.sin(t * Math.PI * 2.1) * radius * 0.14 * t;
    pos.setXYZ(
      i,
      x * bulge + bendX * sway + ripple,
      y,
      z * bulge + bendZ * sway
    );
  }
  geom.computeVertexNormals();
  return geom;
}

export function createSprayCanProp(color = 0x2c333b) {
  const group = new THREE.Group();
  group.name = "SprayCanProp";

  const bodyColor = new THREE.Color(color);
  const labelTex = createSprayLabelTexture(color);

  const bodyMat = makeToon(labelTex ? 0xffffff : color, labelTex ? { map: labelTex } : {});
  const capTintMat = makeToon(color);
  const steelMat = makeToon(0xc8cfd6);
  const redNozzleMat = makeToon(0xd92828);
  const whiteMat = makeToon(0xf4f4f2);

  // Main aerosol can body centered around grip origin (0, 0, 0)
  const canBody = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 0.175, 20), bodyMat, 0.008);
  canBody.position.set(0, -0.005, 0);
  canBody.rotation.y = Math.PI * 0.5;
  group.add(canBody);

  // Bottom rolled chime rim
  const bottomRim = makeMesh(new THREE.TorusGeometry(0.0335, 0.004, 10, 20), steelMat, 0.005);
  bottomRim.rotation.x = Math.PI * 0.5;
  bottomRim.position.set(0, -0.092, 0);
  group.add(bottomRim);

  // Domed metallic shoulder
  const shoulder = makeMesh(new THREE.CylinderGeometry(0.017, 0.034, 0.028, 20), steelMat, 0.007);
  shoulder.position.set(0, 0.096, 0);
  group.add(shoulder);

  // Color-coded collar ring
  const collarRing = makeMesh(new THREE.TorusGeometry(0.033, 0.0038, 10, 20), capTintMat, 0.005);
  collarRing.rotation.x = Math.PI * 0.5;
  collarRing.position.set(0, 0.082, 0);
  group.add(collarRing);

  // Valve crimp cup & stem
  const crimpCup = makeMesh(new THREE.CylinderGeometry(0.015, 0.017, 0.008, 16), steelMat, 0.005);
  crimpCup.position.set(0, 0.112, 0);
  group.add(crimpCup);

  const stem = makeMesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.012, 10), whiteMat, 0.003);
  stem.position.set(0, 0.12, 0);
  group.add(stem);

  // Visible red spray nozzle button
  const nozzleHead = makeMesh(new THREE.CylinderGeometry(0.0115, 0.0122, 0.018, 16), redNozzleMat, 0.006);
  nozzleHead.position.set(0, 0.132, 0);
  group.add(nozzleHead);

  // Slanted finger depression pad on top of red nozzle
  const fingerPad = makeMesh(new THREE.CylinderGeometry(0.0085, 0.0095, 0.004, 14), redNozzleMat, 0.003);
  fingerPad.position.set(0, 0.142, -0.001);
  fingerPad.rotation.x = -0.18;
  group.add(fingerPad);

  // White orifice dot facing +Z
  const orifice = makeMesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.004, 10), whiteMat, 0.002, false);
  orifice.rotation.x = Math.PI * 0.5;
  orifice.position.set(0, 0.132, 0.0115);
  group.add(orifice);

  // Spray mist cone projecting forward (+Z) from nozzle orifice
  const mistGroup = new THREE.Group();
  mistGroup.name = "SprayMistCone";
  mistGroup.position.set(0, 0.132, 0.015);

  const mistTint = bodyColor.clone().lerp(new THREE.Color(0xeef3f8), 0.62);
  const outerMistMat = makeToon(mistTint.getHex(), {
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const innerMistMat = makeToon(mistTint.clone().lerp(new THREE.Color(0xffffff), 0.35).getHex(), {
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const outerConeGeom = new THREE.ConeGeometry(0.068, 0.24, 16, 1, true);
  outerConeGeom.translate(0, -0.12, 0);
  outerConeGeom.rotateX(-Math.PI * 0.5);
  const outerMist = makeMesh(outerConeGeom, outerMistMat, 0, false);
  mistGroup.add(outerMist);

  const innerConeGeom = new THREE.ConeGeometry(0.036, 0.19, 14, 1, true);
  innerConeGeom.translate(0, -0.095, 0);
  innerConeGeom.rotateX(-Math.PI * 0.5);
  const innerMist = makeMesh(innerConeGeom, innerMistMat, 0, false);
  mistGroup.add(innerMist);

  const dropletMat = makeToon(mistTint.getHex(), {
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const dropletOffsets = [
    [0.018, 0.014, 0.12, 0.0065],
    [-0.022, -0.012, 0.15, 0.0075],
    [0.028, -0.018, 0.20, 0.0085],
    [-0.016, 0.024, 0.19, 0.007],
    [0.004, 0.006, 0.23, 0.009]
  ];
  for (const [dx, dy, dz, r] of dropletOffsets) {
    const drop = makeMesh(new THREE.IcosahedronGeometry(r, 1), dropletMat, 0, false);
    drop.position.set(dx, dy, dz);
    mistGroup.add(drop);
  }

  group.add(mistGroup);
  group.userData.mist = mistGroup;
  group.userData.setSpraying = (active, strength = 1) => {
    const s = Math.max(0, strength);
    mistGroup.visible = Boolean(active) && s > 0.01;
    mistGroup.scale.set(0.85 + 0.15 * s, 0.85 + 0.15 * s, Math.max(0.25, s));
  };

  return group;
}

export function createWeldingTorchProp() {
  const group = new THREE.Group();
  group.name = "WeldingTorchProp";

  const gripMat = makeToon(0x282d33);
  const hoseMat = makeToon(0x1f2328);
  const orangeCollarMat = makeToon(0xeb6a1e);
  const metalMat = makeToon(0xb8c2cc);
  const brassMat = makeToon(0xd7a54a);
  const copperTipMat = makeToon(0xd47a42);
  const glowTipMat = makeToon(0xffa938, {
    emissive: 0xff7b1a,
    emissiveIntensity: 1.5
  });
  const arcOuterMat = makeToon(0xffb833, {
    emissive: 0xff8c1a,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const arcInnerMat = makeToon(0xe6f8ff, {
    emissive: 0x7fdcff,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  });

  // Curved ergonomic handle grip centered at origin (0, 0, 0)
  const gripCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.095, -0.028),
    new THREE.Vector3(0, -0.042, -0.008),
    new THREE.Vector3(0, 0.0, 0.0),
    new THREE.Vector3(0, 0.048, 0.012),
    new THREE.Vector3(0, 0.088, 0.032)
  ]);
  const gripMesh = makeMesh(new THREE.TubeGeometry(gripCurve, 18, 0.02, 14, false), gripMat, 0.008);
  group.add(gripMesh);

  // Tactile rubber grip ribs around origin
  for (let i = -2; i <= 2; i++) {
    const t = 0.5 + i * 0.11;
    const pt = gripCurve.getPoint(t);
    const tangent = gripCurve.getTangent(t);
    const rib = makeMesh(new THREE.TorusGeometry(0.0205, 0.0028, 8, 16), hoseMat, 0.003);
    rib.position.copy(pt);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    group.add(rib);
  }

  // Trigger lever on front (+Z) of grip
  const trigger = makeMesh(new THREE.BoxGeometry(0.012, 0.044, 0.018), orangeCollarMat, 0.004);
  trigger.position.set(0, 0.024, 0.026);
  trigger.rotation.x = -0.22;
  group.add(trigger);

  // Flexible gas/power hose tail exiting bottom of grip
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.095, -0.028),
    new THREE.Vector3(0, -0.145, -0.056),
    new THREE.Vector3(0, -0.175, -0.105)
  ]);
  const hoseBoot = makeMesh(new THREE.TubeGeometry(hoseCurve, 12, 0.011, 10, false), hoseMat, 0.006);
  group.add(hoseBoot);

  // Prominent orange collar connecting grip to swan-neck metal nozzle
  const collarGroup = new THREE.Group();
  collarGroup.position.set(0, 0.092, 0.036);
  collarGroup.rotation.x = 0.52;

  const collarMain = makeMesh(new THREE.CylinderGeometry(0.022, 0.025, 0.044, 16), orangeCollarMat, 0.008);
  collarGroup.add(collarMain);

  const collarFlange = makeMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16), orangeCollarMat, 0.006);
  collarFlange.position.y = 0.014;
  collarGroup.add(collarFlange);

  const valveKnob = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 12), brassMat, 0.004);
  valveKnob.rotation.z = Math.PI * 0.5;
  valveKnob.position.set(0.026, -0.002, 0);
  collarGroup.add(valveKnob);

  group.add(collarGroup);

  // Curved brushed steel swan-neck nozzle tube pointing forward (+Z)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.108, 0.048),
    new THREE.Vector3(0, 0.144, 0.105),
    new THREE.Vector3(0, 0.148, 0.175),
    new THREE.Vector3(0, 0.132, 0.228)
  ]);
  const neckTube = makeMesh(new THREE.TubeGeometry(neckCurve, 18, 0.0095, 12, false), metalMat, 0.006);
  group.add(neckTube);

  // Gas shroud & glowing contact tip assembly aligned with end of neck
  const tipPos = neckCurve.getPoint(1);
  const tipDir = neckCurve.getTangent(1).normalize();
  const tipGroup = new THREE.Group();
  tipGroup.position.copy(tipPos);
  tipGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);

  const shroud = makeMesh(new THREE.CylinderGeometry(0.012, 0.016, 0.038, 16), metalMat, 0.006);
  shroud.position.y = 0.014;
  tipGroup.add(shroud);

  const copperNozzle = makeMesh(new THREE.CylinderGeometry(0.0065, 0.0095, 0.02, 12), copperTipMat, 0.004);
  copperNozzle.position.y = 0.036;
  tipGroup.add(copperNozzle);

  // Glowing hot tip bead
  const glowTip = makeMesh(new THREE.SphereGeometry(0.0095, 12, 10), glowTipMat, 0.003, false);
  glowTip.position.y = 0.048;
  tipGroup.add(glowTip);

  // Layered welding flame/arc cones
  const arcGroup = new THREE.Group();
  arcGroup.position.y = 0.05;

  const outerArcGeom = new THREE.ConeGeometry(0.017, 0.055, 12);
  outerArcGeom.translate(0, 0.0275, 0);
  const outerArc = makeMesh(outerArcGeom, arcOuterMat, 0, false);
  arcGroup.add(outerArc);

  const innerArcGeom = new THREE.ConeGeometry(0.009, 0.032, 10);
  innerArcGeom.translate(0, 0.016, 0);
  const innerArc = makeMesh(innerArcGeom, arcInnerMat, 0, false);
  arcGroup.add(innerArc);

  tipGroup.add(arcGroup);
  group.add(tipGroup);

  group.userData.glowTip = glowTip;
  group.userData.arc = arcGroup;
  group.userData.update = (timeSec = 0, active = 1) => {
    const clamped = Math.max(0, active);
    arcGroup.visible = clamped > 0.01;
    const pulse = 0.86 + 0.24 * Math.sin(timeSec * 38.0) * Math.cos(timeSec * 19.0);
    arcGroup.scale.set(
      (0.85 + 0.2 * pulse) * clamped,
      (0.75 + 0.35 * pulse) * clamped,
      (0.85 + 0.2 * pulse) * clamped
    );
    glowTip.scale.setScalar(0.8 + 0.28 * pulse * Math.min(1.2, clamped + 0.35));
  };

  return group;
}

export function createDrillProp() {
  const group = new THREE.Group();
  group.name = "DrillProp";

  const yellowMat = makeToon(0xf2be22);
  const blackMat = makeToon(0x252a30);
  const darkGreyMat = makeToon(0x3f464f);
  const steelMat = makeToon(0xc7cfd8);
  const redAccentMat = makeToon(0xd93526);

  // Ergonomic pistol handle grip centered at origin (0, 0, 0)
  const handleGroup = new THREE.Group();
  handleGroup.rotation.x = -0.18;

  const gripCore = makeMesh(new THREE.BoxGeometry(0.036, 0.135, 0.048), yellowMat, 0.008);
  handleGroup.add(gripCore);

  const gripRubberFront = makeMesh(new THREE.BoxGeometry(0.039, 0.095, 0.016), blackMat, 0.005);
  gripRubberFront.position.set(0, -0.008, 0.019);
  handleGroup.add(gripRubberFront);

  const gripRubberBack = makeMesh(new THREE.BoxGeometry(0.039, 0.105, 0.018), blackMat, 0.005);
  gripRubberBack.position.set(0, -0.004, -0.018);
  handleGroup.add(gripRubberBack);

  // Trigger near index finger
  const trigger = makeMesh(new THREE.BoxGeometry(0.016, 0.032, 0.024), blackMat, 0.004);
  trigger.position.set(0, 0.044, 0.032);
  trigger.rotation.x = 0.22;
  handleGroup.add(trigger);

  // Forward/reverse selector button above trigger
  const selector = makeMesh(new THREE.BoxGeometry(0.048, 0.011, 0.014), redAccentMat, 0.003);
  selector.position.set(0, 0.064, 0.022);
  handleGroup.add(selector);

  group.add(handleGroup);

  // Chunky cordless battery pack at base of grip
  const batteryBase = makeMesh(new THREE.BoxGeometry(0.066, 0.042, 0.102), blackMat, 0.008);
  batteryBase.position.set(0, -0.086, -0.004);
  group.add(batteryBase);

  const batteryStripe = makeMesh(new THREE.BoxGeometry(0.068, 0.014, 0.088), yellowMat, 0.005);
  batteryStripe.position.set(0, -0.072, -0.002);
  group.add(batteryStripe);

  // Upper motor body housing (aligned along +Z)
  const motorY = 0.092;
  const motorBarrel = makeMesh(new THREE.CylinderGeometry(0.038, 0.04, 0.165, 16), yellowMat, 0.009);
  motorBarrel.rotation.x = Math.PI * 0.5;
  motorBarrel.position.set(0, motorY, 0.005);
  group.add(motorBarrel);

  // Top speed selector ridge
  const topSwitch = makeMesh(new THREE.BoxGeometry(0.026, 0.012, 0.056), blackMat, 0.004);
  topSwitch.position.set(0, motorY + 0.038, 0.014);
  group.add(topSwitch);

  // Rear black motor end cap
  const rearCap = makeMesh(new THREE.CylinderGeometry(0.036, 0.039, 0.028, 16), blackMat, 0.007);
  rearCap.rotation.x = Math.PI * 0.5;
  rearCap.position.set(0, motorY, -0.088);
  group.add(rearCap);

  // Side cooling louver vents
  for (const xSign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const vent = makeMesh(new THREE.BoxGeometry(0.005, 0.024, 0.008), blackMat, 0.002);
      vent.position.set(xSign * 0.038, motorY + 0.002, -0.052 + i * 0.014);
      group.add(vent);
    }
  }

  // Front torque clutch collar
  const clutchCollar = makeMesh(new THREE.CylinderGeometry(0.032, 0.036, 0.03, 16), darkGreyMat, 0.007);
  clutchCollar.rotation.x = Math.PI * 0.5;
  clutchCollar.position.set(0, motorY, 0.098);
  group.add(clutchCollar);

  // Spinning chuck + twist drill bit group exposed on userData.bit
  const bitGroup = new THREE.Group();
  bitGroup.name = "DrillSpinningChuck";
  bitGroup.position.set(0, motorY, 0.114);

  const chuckSleeve = makeMesh(new THREE.CylinderGeometry(0.02, 0.028, 0.046, 14), blackMat, 0.007);
  chuckSleeve.rotation.x = Math.PI * 0.5;
  chuckSleeve.position.z = 0.022;
  bitGroup.add(chuckSleeve);

  // Chuck grip ridges so rotation is visibly clear
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const ridge = makeMesh(new THREE.BoxGeometry(0.0045, 0.0045, 0.032), darkGreyMat, 0.002);
    ridge.position.set(Math.cos(angle) * 0.024, Math.sin(angle) * 0.024, 0.02);
    ridge.rotation.z = angle;
    bitGroup.add(ridge);
  }

  // 3 metallic chuck jaws
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const jaw = makeMesh(new THREE.BoxGeometry(0.006, 0.006, 0.016), steelMat, 0.002);
    jaw.position.set(Math.cos(angle) * 0.009, Math.sin(angle) * 0.009, 0.048);
    bitGroup.add(jaw);
  }

  // Steel drill bit shaft
  const bitShaft = makeMesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.102, 10), steelMat, 0.004);
  bitShaft.rotation.x = Math.PI * 0.5;
  bitShaft.position.z = 0.098;
  bitGroup.add(bitShaft);

  // Helical twist flutes around bit shaft
  const flutePoints = [];
  const turns = 3.5;
  const samples = 28;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const angle = t * Math.PI * 2 * turns;
    flutePoints.push(
      new THREE.Vector3(Math.cos(angle) * 0.0056, Math.sin(angle) * 0.0056, 0.056 + t * 0.088)
    );
  }
  const fluteCurve = new THREE.CatmullRomCurve3(flutePoints);
  const fluteMesh = makeMesh(new THREE.TubeGeometry(fluteCurve, 28, 0.0018, 6, false), darkGreyMat, 0.0015);
  bitGroup.add(fluteMesh);

  // Conical drill tip
  const bitTip = makeMesh(new THREE.ConeGeometry(0.0052, 0.015, 10), steelMat, 0.003);
  bitTip.rotation.x = Math.PI * 0.5;
  bitTip.position.z = 0.156;
  bitGroup.add(bitTip);

  group.add(bitGroup);
  group.userData.bit = bitGroup;

  return group;
}

export function createTongsProp() {
  const group = new THREE.Group();
  group.name = "TongsProp";

  const steelMat = makeToon(0xd0d7df);
  const steelShadeMat = makeToon(0x9ca5b0);
  const gripPadMat = makeToon(0x2c3238);
  const springMat = makeToon(0x7d8792);

  const pivotZ = -0.155;

  // Rear pivot hinge barrel
  const pivotPin = makeMesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.032, 14), steelShadeMat, 0.004);
  pivotPin.position.set(0, 0, pivotZ);
  group.add(pivotPin);

  // Pull-lock hanging ring at the rear (-Z)
  const lockRing = makeMesh(new THREE.TorusGeometry(0.017, 0.0032, 8, 16), steelMat, 0.003);
  lockRing.rotation.x = Math.PI * 0.5;
  lockRing.position.set(0, 0, pivotZ - 0.02);
  group.add(lockRing);

  // Coiled torsion pivot spring wrapped around the hinge axis
  const springPts = [];
  const coilTurns = 3.2;
  const coilSamples = 32;
  for (let i = 0; i <= coilSamples; i++) {
    const t = i / coilSamples;
    const angle = t * Math.PI * 2 * coilTurns;
    springPts.push(
      new THREE.Vector3(
        Math.cos(angle) * 0.0125,
        -0.011 + t * 0.022,
        pivotZ + Math.sin(angle) * 0.0125
      )
    );
  }
  const springCoil = makeMesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 32, 0.0022, 6, false),
    springMat,
    0.002
  );
  group.add(springCoil);

  // Helper to build each brushed-steel scalloped serrated tong arm
  function buildTongArm(sideSign) {
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0, pivotZ);

    // Main stamped U-channel stainless arm extending forward (+Z)
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.0),
      new THREE.Vector3(sideSign * 0.014, 0, 0.07),
      new THREE.Vector3(sideSign * 0.02, 0, 0.155),
      new THREE.Vector3(sideSign * 0.024, 0, 0.255),
      new THREE.Vector3(sideSign * 0.018, 0, 0.305)
    ]);
    const armTube = makeMesh(new THREE.TubeGeometry(armCurve, 20, 0.0068, 8, false), steelMat, 0.005);
    armTube.scale.set(0.65, 1.55, 1.0);
    armPivot.add(armTube);

    // Contoured dark-rubberized side grip strip aligned with hand origin (z ~ 0.155 from pivot)
    const gripStrip = makeMesh(new THREE.BoxGeometry(0.008, 0.022, 0.112), gripPadMat, 0.004);
    gripStrip.position.set(sideSign * 0.022, 0, 0.155);
    gripStrip.rotation.y = sideSign * 0.03;
    armPivot.add(gripStrip);

    // Scalloped serrated BBQ paddle tip
    const tipShape = new THREE.Shape();
    tipShape.moveTo(0, -0.011);
    tipShape.lineTo(0.056, -0.024);
    tipShape.quadraticCurveTo(0.072, -0.016, 0.074, 0);
    tipShape.quadraticCurveTo(0.072, 0.016, 0.056, 0.024);
    tipShape.lineTo(0, 0.011);
    tipShape.closePath();

    const tipGeom = new THREE.ExtrudeGeometry(tipShape, {
      depth: 0.0045,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0012,
      bevelSegments: 2
    });
    tipGeom.center();

    const paddle = makeMesh(tipGeom, steelMat, 0.0045);
    paddle.rotation.y = Math.PI * 0.5 - sideSign * 0.24;
    paddle.position.set(sideSign * 0.015, 0, 0.338);
    armPivot.add(paddle);

    // Serrated gripping teeth facing inward along the paddle edge
    for (let i = -2; i <= 2; i++) {
      const tooth = makeMesh(new THREE.ConeGeometry(0.0042, 0.0085, 4), steelShadeMat, 0.002);
      tooth.rotation.z = sideSign * Math.PI * 0.5;
      tooth.position.set(
        sideSign * (0.008 - Math.abs(i) * 0.0007),
        i * 0.0082,
        0.352 - Math.abs(i) * 0.003
      );
      armPivot.add(tooth);
    }

    return armPivot;
  }

  const leftArm = buildTongArm(-1);
  const rightArm = buildTongArm(1);

  const setOpen = (openRatio = 1) => {
    const clamped = THREE.MathUtils.clamp(openRatio, 0, 1.4);
    const angle = 0.02 + clamped * 0.095;
    leftArm.rotation.y = -angle;
    rightArm.rotation.y = angle;
  };
  setOpen(0.85);

  group.add(leftArm);
  group.add(rightArm);

  group.userData.leftArm = leftArm;
  group.userData.rightArm = rightArm;
  group.userData.setOpen = setOpen;

  return group;
}

export function createSardineCanBanner() {
  const group = new THREE.Group();
  group.name = "SardineCanBanner";

  const width = 0.78;
  const height = 0.42;
  const depth = 0.068;
  const cornerRadius = 0.11;

  const redTinMat = makeToon(0xc92a22);
  const goldRimMat = makeToon(0xf2c144);
  const bannerTex = createSardineBannerTexture();
  const faceMat = makeToon(bannerTex ? 0xffffff : 0xc92a22, bannerTex ? { map: bannerTex } : {});

  // Stadium/rounded-rectangle sardine can silhouette
  const canShape = new THREE.Shape();
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = cornerRadius;

  canShape.moveTo(-hw + r, -hh);
  canShape.lineTo(hw - r, -hh);
  canShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  canShape.lineTo(hw, hh - r);
  canShape.quadraticCurveTo(hw, hh, hw - r, hh);
  canShape.lineTo(-hw + r, hh);
  canShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  canShape.lineTo(-hw, -hh + r);
  canShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  // Main red extruded tin body
  const bodyGeom = new THREE.ExtrudeGeometry(canShape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3
  });
  bodyGeom.center();
  const tinBody = makeMesh(bodyGeom, redTinMat, 0.014);
  group.add(tinBody);

  // Gold rolled bezel rim around the front perimeter
  const rimShape = new THREE.Shape();
  const rw = hw + 0.016;
  const rh = hh + 0.016;
  const rr = r + 0.014;
  rimShape.moveTo(-rw + rr, -rh);
  rimShape.lineTo(rw - rr, -rh);
  rimShape.quadraticCurveTo(rw, -rh, rw, -rh + rr);
  rimShape.lineTo(rw, rh - rr);
  rimShape.quadraticCurveTo(rw, rh, rw - rr, rh);
  rimShape.lineTo(-rw + rr, rh);
  rimShape.quadraticCurveTo(-rw, rh, -rw, rh - rr);
  rimShape.lineTo(-rw, -rh + rr);
  rimShape.quadraticCurveTo(-rw, -rh, -rw + rr, -rh);

  const rimHole = new THREE.Path();
  const ihw = hw - 0.022;
  const ihh = hh - 0.022;
  const ir = Math.max(0.02, r - 0.018);
  rimHole.moveTo(-ihw + ir, -ihh);
  rimHole.lineTo(ihw - ir, -ihh);
  rimHole.quadraticCurveTo(ihw, -ihh, ihw, -ihh + ir);
  rimHole.lineTo(ihw, ihh - ir);
  rimHole.quadraticCurveTo(ihw, ihh, ihw - ir, ihh);
  rimHole.lineTo(-ihw + ir, ihh);
  rimHole.quadraticCurveTo(-ihw, ihh, -ihw, ihh - ir);
  rimHole.lineTo(-ihw, -ihh + ir);
  rimHole.quadraticCurveTo(-ihw, -ihh, -ihw + ir, -ihh);
  rimShape.holes.push(rimHole);

  const rimGeom = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2
  });
  rimGeom.center();
  const goldRim = makeMesh(rimGeom, goldRimMat, 0.011);
  goldRim.position.z = depth * 0.5 + 0.008;
  group.add(goldRim);

  // Crisp printed front sign plate with UV mapping normalized [0..1]
  const frontPlateGeom = new THREE.ShapeGeometry(canShape, 18);
  frontPlateGeom.computeBoundingBox();
  const bb = frontPlateGeom.boundingBox;
  const uvPos = frontPlateGeom.attributes.position;
  const uvs = new Float32Array(uvPos.count * 2);
  const spanX = Math.max(bb.max.x - bb.min.x, 1e-4);
  const spanY = Math.max(bb.max.y - bb.min.y, 1e-4);
  for (let i = 0; i < uvPos.count; i++) {
    uvs[i * 2] = (uvPos.getX(i) - bb.min.x) / spanX;
    uvs[i * 2 + 1] = (uvPos.getY(i) - bb.min.y) / spanY;
  }
  frontPlateGeom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

  const frontFace = makeMesh(frontPlateGeom, faceMat, 0, false);
  frontFace.position.z = depth * 0.5 + 0.013;
  group.add(frontFace);

  // Decorative gold rolled sardine-can key tab on upper-right corner
  const keyRoll = makeMesh(new THREE.CylinderGeometry(0.017, 0.017, 0.095, 12), goldRimMat, 0.007);
  keyRoll.rotation.z = -0.35;
  keyRoll.position.set(hw + 0.012, hh - 0.065, 0.018);
  group.add(keyRoll);

  const keyLoop = makeMesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14), goldRimMat, 0.005);
  keyLoop.position.set(hw + 0.042, hh - 0.032, 0.018);
  group.add(keyLoop);

  return group;
}

export function createPlateWithSteakProp() {
  const group = new THREE.Group();
  group.name = "PlateWithSteakProp";

  const plateBlueMat = makeToon(0x2e78cc);
  const plateRimAccentMat = makeToon(0x1b4e8f);
  const steakTopMat = makeToon(0x8a4b28);
  const steakCrustMat = makeToon(0x5c2e17);
  const boneMat = makeToon(0xf2e6ce);
  const searMat = makeToon(0x26150d);

  // Blue rimmed ceramic plate profile resting flush on y = 0
  const plateProfile = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.088, 0.004),
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.106, 0.0),
    new THREE.Vector2(0.118, 0.012),
    new THREE.Vector2(0.155, 0.025),
    new THREE.Vector2(0.153, 0.029),
    new THREE.Vector2(0.112, 0.017),
    new THREE.Vector2(0.092, 0.012),
    new THREE.Vector2(0.0, 0.012)
  ];
  const plateGeom = new THREE.LatheGeometry(plateProfile, 28);
  const plateMesh = makeMesh(plateGeom, plateBlueMat, 0.01);
  group.add(plateMesh);

  // Darker blue inner rim pinstripe
  const rimStripe = makeMesh(new THREE.TorusGeometry(0.128, 0.0032, 8, 28), plateRimAccentMat, 0, false);
  rimStripe.rotation.x = Math.PI * 0.5;
  rimStripe.position.y = 0.022;
  group.add(rimStripe);

  // Sculpted seared T-bone / rib steak centered neatly on the plate
  const steakGroup = new THREE.Group();
  steakGroup.position.set(0, 0.013, 0);

  const steakShape = new THREE.Shape();
  steakShape.moveTo(-0.082, -0.026);
  steakShape.bezierCurveTo(-0.096, 0.018, -0.068, 0.056, -0.018, 0.058);
  steakShape.bezierCurveTo(0.028, 0.06, 0.072, 0.044, 0.088, 0.016);
  steakShape.bezierCurveTo(0.098, -0.008, 0.084, -0.046, 0.046, -0.054);
  steakShape.bezierCurveTo(0.008, -0.062, -0.018, -0.036, -0.048, -0.046);
  steakShape.bezierCurveTo(-0.068, -0.052, -0.076, -0.044, -0.082, -0.026);

  const steakGeom = new THREE.ExtrudeGeometry(steakShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3
  });
  steakGeom.rotateX(-Math.PI * 0.5);

  const steakMesh = makeMesh(steakGeom, [steakTopMat, steakCrustMat], 0.009);
  steakMesh.position.y = 0.005;
  steakGroup.add(steakMesh);

  // T-shaped bone inlay embedded cleanly on top of the steak
  const boneSpine = makeMesh(new THREE.CapsuleGeometry(0.0052, 0.074, 4, 8), boneMat, 0.003);
  boneSpine.rotation.z = Math.PI * 0.5;
  boneSpine.rotation.y = 0.14;
  boneSpine.position.set(-0.004, 0.031, -0.018);
  steakGroup.add(boneSpine);

  const boneStem = makeMesh(new THREE.CapsuleGeometry(0.005, 0.046, 4, 8), boneMat, 0.003);
  boneStem.rotation.x = Math.PI * 0.5;
  boneStem.rotation.z = -0.14;
  boneStem.position.set(-0.008, 0.031, 0.012);
  steakGroup.add(boneStem);

  // Subtle cream fat-cap trim along outer curved rib edge
  const fatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.055, 0.029, -0.042),
    new THREE.Vector3(0.002, 0.03, -0.052),
    new THREE.Vector3(0.058, 0.028, -0.04)
  ]);
  const fatTrim = makeMesh(new THREE.TubeGeometry(fatCurve, 12, 0.0045, 6, false), boneMat, 0.0025);
  steakGroup.add(fatTrim);

  // Crisp dark grill sear stripes across the steak surface
  const searLines = [
    [-0.046, 0.014, 0.052, 0.62],
    [-0.014, 0.022, 0.068, 0.62],
    [0.024, 0.012, 0.076, 0.62],
    [0.052, -0.006, 0.058, 0.62]
  ];
  for (const [sx, sz, len, rotY] of searLines) {
    const stripe = makeMesh(new THREE.BoxGeometry(0.0065, 0.0032, len), searMat, 0, false);
    stripe.position.set(sx, 0.0335, sz);
    stripe.rotation.y = rotY;
    steakGroup.add(stripe);
  }

  group.add(steakGroup);
  return group;
}

export function createFlameCluster({ count = 6, spreadX = 0.72, height = 0.85 } = {}) {
  const group = new THREE.Group();
  group.name = "FlameCluster";

  const flameCount = Math.max(1, Math.round(count));
  const rand = createMulberry32(1337 + flameCount * 31);

  const outerRedOrangeMat = makeToon(0xff5214, {
    emissive: 0xff3c00,
    emissiveIntensity: 0.72
  });
  const outerOrangeMat = makeToon(0xff7d1a, {
    emissive: 0xff6200,
    emissiveIntensity: 0.78
  });
  const innerYellowMat = makeToon(0xffd936, {
    emissive: 0xffc400,
    emissiveIntensity: 0.9
  });
  const coreHotMat = makeToon(0xfff4a8, {
    emissive: 0xffe46b,
    emissiveIntensity: 1.0
  });

  const tongues = [];

  for (let i = 0; i < flameCount; i++) {
    const u = flameCount === 1 ? 0.5 : i / (flameCount - 1);
    const centered = (u - 0.5) * 2; // [-1, 1]
    const archFactor = 1.0 - centered * centered * 0.38;

    const x = centered * (spreadX * 0.5) + (rand() - 0.5) * (spreadX / (flameCount + 1)) * 0.35;
    const z = (rand() - 0.5) * Math.min(0.24, spreadX * 0.32);

    const flameH = height * archFactor * (0.76 + rand() * 0.32);
    const flameR = Math.max(0.06, Math.min(0.18, (spreadX / Math.max(flameCount, 3)) * 0.72)) * (0.85 + rand() * 0.35);

    const bendX = (rand() - 0.5) * flameR * 1.1;
    const bendZ = (rand() - 0.5) * flameR * 0.8;

    const tongueGroup = new THREE.Group();
    tongueGroup.position.set(x, 0, z);

    const outerGeom = createCurvedFlameGeometry(flameR, flameH, bendX, bendZ);
    const outerMat = i % 2 === 0 ? outerRedOrangeMat : outerOrangeMat;
    const outerMesh = makeMesh(outerGeom, outerMat, 0.012, false);
    tongueGroup.add(outerMesh);

    const innerGeom = createCurvedFlameGeometry(
      flameR * 0.62,
      flameH * 0.68,
      -bendX * 0.55,
      bendZ * 0.5
    );
    const innerMesh = makeMesh(innerGeom, innerYellowMat, 0.006, false);
    innerMesh.position.set(0, flameH * 0.02, flameR * 0.16);
    tongueGroup.add(innerMesh);

    let coreMesh = null;
    if (archFactor > 0.72) {
      const coreGeom = createCurvedFlameGeometry(flameR * 0.34, flameH * 0.36, bendX * 0.2, 0);
      coreMesh = makeMesh(coreGeom, coreHotMat, 0, false);
      coreMesh.position.set(0, flameH * 0.03, flameR * 0.28);
      tongueGroup.add(coreMesh);
    }

    group.add(tongueGroup);
    tongues.push({
      root: tongueGroup,
      outer: outerMesh,
      inner: innerMesh,
      core: coreMesh,
      phase: rand() * Math.PI * 2,
      speed: 7.5 + rand() * 4.5,
      swayAmp: 0.09 + rand() * 0.08,
      baseRotY: (rand() - 0.5) * 0.9
    });
  }

  group.userData.tongues = tongues;
  group.userData.update = (timeSec = 0, intensity = 1) => {
    const level = Math.max(0, intensity);
    group.visible = level > 0.001;
    if (!group.visible) return;

    const clampedH = Math.min(1.6, level);
    for (let i = 0; i < tongues.length; i++) {
      const f = tongues[i];
      const t = timeSec * f.speed + f.phase;
      const flickerA = Math.sin(t);
      const flickerB = Math.sin(t * 1.73 + 1.1);
      const stretchY = (0.84 + 0.22 * flickerA + 0.11 * flickerB) * clampedH;
      const squashXZ = (0.94 + 0.1 * Math.cos(t * 1.25)) * Math.sqrt(clampedH);

      f.root.scale.set(squashXZ, Math.max(0.05, stretchY), squashXZ);
      f.root.rotation.z = Math.sin(t * 0.85) * f.swayAmp;
      f.root.rotation.x = Math.cos(t * 0.72) * f.swayAmp * 0.7;
      f.root.rotation.y = f.baseRotY + Math.sin(t * 0.6) * 0.18;

      f.inner.scale.set(
        1.0 + 0.08 * flickerB,
        0.92 + 0.18 * Math.cos(t * 1.45),
        1.0 + 0.08 * flickerB
      );
      if (f.core) {
        f.core.scale.setScalar(0.9 + 0.18 * Math.abs(flickerA));
      }
    }
  };

  group.userData.update(0, 1);
  return group;
}

export function createCartoonSmokePlume({ color = 0xd2d7dd, count = 9, seed = 42, scale = 1.0 } = {}) {
  const group = new THREE.Group();
  group.name = "CartoonSmokePlume";

  const puffCount = Math.max(1, Math.round(count));
  const rand = createMulberry32(seed);

  const baseColor = new THREE.Color(color);
  const lightColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.12);
  const shadowColor = baseColor.clone().lerp(new THREE.Color(0x1f242b), 0.1);

  const mainPuffMat = makeToon(baseColor.getHex());
  const lightPuffMat = makeToon(lightColor.getHex());
  const shadowPuffMat = makeToon(shadowColor.getHex());

  const sharedLobeGeom = new THREE.IcosahedronGeometry(1, 2);
  const puffs = [];

  for (let i = 0; i < puffCount; i++) {
    const puffGroup = new THREE.Group();

    // Primary cel-shaded cloud sphere
    const primary = makeMesh(sharedLobeGeom, mainPuffMat, 0.015, false);
    const primaryScale = 0.095 + rand() * 0.032;
    primary.scale.set(primaryScale * 1.08, primaryScale * 0.96, primaryScale);
    puffGroup.add(primary);

    // 2 to 3 overlapping secondary lobes for tight comic-book cloud silhouettes
    const lobeCount = 2 + (rand() > 0.45 ? 1 : 0);
    for (let j = 0; j < lobeCount; j++) {
      const lobeAngle = (j / lobeCount) * Math.PI * 2 + rand() * 0.9;
      const lobeR = primaryScale * (0.58 + rand() * 0.24);
      const lobeMat = j === 0 ? lightPuffMat : shadowPuffMat;
      const lobe = makeMesh(sharedLobeGeom, lobeMat, 0.012, false);
      lobe.scale.setScalar(lobeR);
      lobe.position.set(
        Math.cos(lobeAngle) * primaryScale * 0.62,
        (rand() - 0.35) * primaryScale * 0.48,
        Math.sin(lobeAngle) * primaryScale * 0.56
      );
      puffGroup.add(lobe);
    }

    group.add(puffGroup);

    puffs.push({
      node: puffGroup,
      basePhase: i / puffCount,
      swayPhase: rand() * Math.PI * 2,
      swayRadiusX: (0.045 + rand() * 0.055) * scale,
      swayRadiusZ: (0.035 + rand() * 0.045) * scale,
      driftBiasX: (rand() - 0.38) * 0.14 * scale,
      driftBiasZ: (rand() - 0.5) * 0.09 * scale,
      spinX: (rand() - 0.5) * 0.7,
      spinY: (rand() - 0.5) * 0.9,
      spinZ: (rand() - 0.5) * 0.7,
      sizeMul: (0.88 + rand() * 0.3) * scale
    });
  }

  const riseHeight = 1.18 * scale;

  group.userData.puffs = puffs;
  group.userData.update = (timeSec = 0, rate = 1) => {
    const activeRate = Math.max(0, rate);
    group.visible = activeRate > 0.001;
    if (!group.visible) return;

    const cycleSpeed = 0.26 * Math.min(2.5, Math.max(0.2, activeRate));
    const fullness = Math.min(1.35, 0.55 + 0.45 * activeRate);

    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      const life = (((p.basePhase + timeSec * cycleSpeed) % 1) + 1) % 1;

      // Cohesive vertical rise with tight S-curve drift
      const y = life * riseHeight;
      const spread = 0.18 + Math.pow(life, 0.85) * 0.95;
      const curlX = Math.sin(life * Math.PI * 2.1 + p.swayPhase) * p.swayRadiusX * spread;
      const curlZ = Math.cos(life * Math.PI * 1.85 + p.swayPhase) * p.swayRadiusZ * spread;

      p.node.position.set(
        p.driftBiasX * life + curlX,
        y,
        p.driftBiasZ * life + curlZ
      );

      // Smooth scale envelope: compact spawn -> plump cohesive column -> clean shrink fadeout
      let env;
      if (life < 0.16) {
        env = THREE.MathUtils.smoothstep(life, 0.0, 0.16) * 0.72 + 0.28;
      } else if (life < 0.76) {
        env = 1.0 + ((life - 0.16) / 0.6) * 0.48;
      } else {
        env = (1.0 - THREE.MathUtils.smoothstep(life, 0.76, 1.0)) * 1.48;
      }

      const finalScale = Math.max(0.001, env * p.sizeMul * fullness);
      p.node.scale.setScalar(finalScale);
      p.node.visible = finalScale > 0.012;

      p.node.rotation.set(
        p.swayPhase + timeSec * p.spinX,
        p.swayPhase * 0.7 + timeSec * p.spinY,
        timeSec * p.spinZ
      );
    }
  };

  group.userData.update(0, 1);
  return group;
}
