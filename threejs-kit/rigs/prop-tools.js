import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Reusable codebruh storytelling prop tools & animated cartoon effects
 * (modeled directly from sheet 15 "Your grill needs these 2 Vents" & workshop scenes).
 */

const INK = 0x1a1918;

function part(geo, color, { thickness = 0.04, map = null, bands = 2, castShadow = true } = {}) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color: map ? 0xffffff : color, map, bands }));
  return addInkOutline(m, { hull: true, thickness, color: INK, castShadow });
}

export function createSprayCanProp(color = 0x2c333b) {
  const g = new THREE.Group();
  const body = part(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 12), color);
  const cap = part(new THREE.CylinderGeometry(0.032, 0.038, 0.055, 10), 0xeaecef);
  cap.position.y = 0.135;
  const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  nozzle.position.set(0, 0.15, 0.036);
  g.add(body, cap, nozzle);
  // Spray mist cone
  const mist = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.42, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x2b3036, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
  );
  mist.rotation.x = -Math.PI / 2;
  mist.position.set(0, 0.15, 0.26);
  mist.name = "mist";
  g.add(mist);
  return g;
}

export function createWeldingTorchProp() {
  const g = new THREE.Group();
  const handle = part(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 10), 0x333940);
  handle.rotation.x = Math.PI / 2;
  const collar = part(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10), 0xe87a24);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.14;
  const nozzle = part(new THREE.CylinderGeometry(0.016, 0.026, 0.18, 8), 0xa8b3bf);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = 0.25;
  const tipGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3a0 })
  );
  tipGlow.position.z = 0.36;
  tipGlow.name = "glow";
  g.add(handle, collar, nozzle, tipGlow);
  return g;
}

export function createDrillProp() {
  const g = new THREE.Group();
  const body = part(new THREE.BoxGeometry(0.16, 0.16, 0.36), 0xe5a928);
  const grip = part(new THREE.BoxGeometry(0.11, 0.26, 0.12), 0x2c333b);
  grip.position.set(0, -0.18, -0.06);
  grip.rotation.x = 0.25;
  const battery = part(new THREE.BoxGeometry(0.14, 0.1, 0.18), 0x1f2429);
  battery.position.set(0, -0.32, -0.09);
  const chuck = part(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), 0x4b5563);
  chuck.rotation.x = Math.PI / 2;
  chuck.position.set(0, 0.01, 0.22);
  const bit = part(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 8), 0xd2d8e0, { castShadow: false });
  bit.rotation.x = Math.PI / 2;
  bit.position.set(0, 0.01, 0.38);
  g.add(body, grip, battery, chuck, bit);
  g.userData.bit = bit;
  return g;
}

export function createSardineCanBanner() {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#c9382b";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#f2c94c";
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 88px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SARDEN", 256, 106);
  // Cute stylized silver fish silhouette below
  ctx.fillStyle = "#dbe3ec";
  ctx.beginPath();
  ctx.ellipse(244, 186, 76, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(314, 186);
  ctx.lineTo(356, 160);
  ctx.lineTo(356, 212);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1a1918";
  ctx.beginPath();
  ctx.arc(198, 180, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 1.08, 0.14),
    [
      createToonMaterial({ color: 0xf2c94c }),
      createToonMaterial({ color: 0xf2c94c }),
      createToonMaterial({ color: 0xf2c94c }),
      createToonMaterial({ color: 0xf2c94c }),
      createToonMaterial({ color: 0xffffff, map: tex }),
      createToonMaterial({ color: 0xc9382b }),
    ]
  );
  addInkOutline(sign, { hull: true, thickness: 0.025, color: INK });
  g.add(sign);
  return g;
}

export function createPlateWithSteakProp() {
  const g = new THREE.Group();
  const plate = part(new THREE.CylinderGeometry(0.26, 0.21, 0.048, 18), 0x3b76b8, { thickness: 0.035, castShadow: false });
  const meat = part(new THREE.CylinderGeometry(0.15, 0.16, 0.075, 12), 0x873c26, { thickness: 0.035, castShadow: false });
  meat.scale.set(1.22, 1, 0.78);
  meat.position.y = 0.055;
  const bone = part(new THREE.CylinderGeometry(0.032, 0.032, 0.082, 8), 0xf4eee2, { thickness: 0.04, castShadow: false });
  bone.position.set(-0.06, 0.06, 0);
  g.add(plate, meat, bone);
  return g;
}

/**
 * Flickering layered cartoon 3D flame cluster (pure function of timeSec).
 */
export function createFlameCluster({ count = 6, spreadX = 0.72, height = 0.85 } = {}) {
  const g = new THREE.Group();
  const flames = [];
  for (let i = 0; i < count; i++) {
    const fg = new THREE.Group();
    const ox = -spreadX + (count === 1 ? 0 : (i / (count - 1)) * spreadX * 2);
    const oz = ((i % 2) - 0.5) * 0.26;
    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.18 + (i % 2) * 0.04, height, 8),
      new THREE.MeshBasicMaterial({ color: 0xe85a1c })
    );
    outer.position.y = height * 0.5;
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, height * 0.62, 7),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    inner.position.y = height * 0.34;
    fg.add(outer, inner);
    fg.position.set(ox, 0, oz);
    g.add(fg);
    flames.push({ fg, phase: i * 1.37 });
  }
  g.userData.update = (timeSec, intensity = 1.0) => {
    const k = Math.max(0.001, intensity);
    g.visible = intensity > 0.04;
    for (const f of flames) {
      const flick = 0.78 + Math.sin(timeSec * 14 + f.phase) * 0.22 + Math.cos(timeSec * 9.5 + f.phase * 1.7) * 0.1;
      f.fg.scale.set(0.92 + Math.sin(timeSec * 11 + f.phase) * 0.1, flick * k, 1);
      f.fg.rotation.z = Math.sin(timeSec * 8 + f.phase) * 0.12;
    }
  };
  return g;
}

/**
 * Cohesive overlapping cartoon smoke plume (tight vertical cluster matching codebruh sheet 15!).
 */
export function createCartoonSmokePlume({ color = 0xd2d7dd, count = 9, seed = 42, scale = 1.0 } = {}) {
  const g = new THREE.Group();
  const mat = createToonMaterial({ color, bands: 2 });
  const puffs = [];
  let a = seed >>> 0;
  const rng = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const geo = new THREE.IcosahedronGeometry(0.26 + (i % 3) * 0.05, 1);
    const m = addInkOutline(new THREE.Mesh(geo, mat), { hull: true, thickness: 0.04, color: INK, castShadow: false });
    g.add(m);
    puffs.push({
      m,
      phase: i / count,
      ox: (rng() - 0.5) * 0.28,
      oz: (rng() - 0.5) * 0.22,
      drift: (rng() - 0.5) * 0.48,
    });
  }
  g.userData.update = (timeSec, rate = 0.55) => {
    for (const p of puffs) {
      const u = (((timeSec * rate + p.phase) % 1) + 1) % 1;
      const sway = Math.sin(timeSec * 2.2 + p.phase * 6.28) * 0.14 * u;
      p.m.position.set(
        (p.ox + p.drift * u + sway) * scale,
        (u * 2.35) * scale,
        p.oz * scale
      );
      const sz = (0.45 + Math.sin(u * Math.PI) * 0.95) * scale;
      p.m.scale.setScalar(Math.max(0.01, sz));
    }
  };
  g.userData.update(0);
  return g;
}
