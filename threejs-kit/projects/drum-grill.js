import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import {
  createWoodPlankTexture,
  createContactShadowDecal,
} from "../shaders/procedural-textures.js";
import { buildStageArchetype } from "../stages/stage-factory.js";
import { createHumanRig, setHumanPose } from "../rigs/human-rig.js";
import {
  createSprayCanProp,
  createWeldingTorchProp,
  createDrillProp,
  createSardineCanBanner,
  createPlateWithSteakProp,
  createFlameCluster,
  createCartoonSmokePlume,
} from "../rigs/prop-tools.js";
import { createCurvedArrow3D, createForceArrow3D } from "../vfx/arrows-and-cones.js";
import { createParticleEmitter } from "../vfx/toon-particles.js";
import { renderBadgeElement, drawAnalogGauge } from "../overlays/explainer-hud.js";
import { evaluateCameraRig } from "../camera-rig.js";

/**
 * Full LIVING, HIGH-MOTION 11-Beat Indonesian Drum Grill explainer ("drum_pemanggang.wav", 103.81s)
 * modeled directly after codebruh's "Your grill needs these 2 Vents" (sheet 15) + optical-flow camera DNA!
 *
 * Upgrades:
 * - Active character blocking & hand-attached props (spray can, welding torch, power drill, plate)
 * - Sequential spring/slide-in assembly animations (legs, hinges, handle, ash bucket, grate bars, wheels, shelf)
 * - Real physics storytelling (thrown steak bounce, lid literally falling onto grass, falling ash, burning flames)
 * - Multi-keyframe pose-to-pose in-out-quint camera choreography across EVERY beat (0% dead static shots!)
 * - Cohesive cartoon smoke plumes, swaying string lights, drifting clouds, 3 friend silhouettes
 * - Fixed Indonesian script captions + crisp front-facing "KIMIA RACUN" hazard label
 */

const bootstrap = window.__KIT_BOOTSTRAP || {};
const spec = bootstrap.spec || { width: 540, height: 960, fps: 30, fps_str: "30", duration: 103.81 };
const duration = Number(spec.duration) || 103.81;
const captionCues = Array.isArray(bootstrap.captions) ? bootstrap.captions : [];

const calloutEl = document.getElementById("callout");
const badgeEl = document.getElementById("badge");
const captionsEl = document.getElementById("captions");
const gaugeCanvas = document.getElementById("gauge");
const gaugeCtx = gaugeCanvas.getContext("2d");

const INK = 0x1a1918;

const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById("scene"),
  antialias: true,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(spec.width, spec.height, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(40, spec.width / spec.height, 0.1, 180);

// Easing helpers for juicy codebruh assembly animations!
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function easeOutBack(x) {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeOutCubic(x) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}
function lerp(a, b, t) { return a + (b - a) * t; }

// =========================================================
// Warm Sunlit Backyard Scene + Living Atmosphere
// =========================================================
const st = buildStageArchetype("backyard", { timeOfDay: "day" });
const scene = new THREE.Scene();
scene.background = new THREE.Color(st.skyHex);
scene.add(st.group);

scene.add(new THREE.HemisphereLight(0xeef6ff, 0xa89274, 1.35));
const sun = new THREE.DirectionalLight(0xfff5e0, 2.05);
sun.position.set(6.5, 12.0, 8.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 38;
sun.shadow.camera.left = -9.5;
sun.shadow.camera.right = 9.5;
sun.shadow.camera.top = 9.5;
sun.shadow.camera.bottom = -9.5;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xd6ebff, 0.45);
fill.position.set(-6, 4, 5);
scene.add(fill);

const GY = st.groundY;

function toonMesh(geo, color, { thickness = 0.026, map = null, bands = 2, castShadow = true, hull = true, creases = false } = {}) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color: map ? 0xffffff : color, map, bands }));
  m.receiveShadow = true;
  return addInkOutline(m, { hull, creases, thickness, color: INK, castShadow });
}

function alignToY(obj, targetY) {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  if (isFinite(b.min.y)) obj.position.y += targetY - b.min.y;
}

// String lights draped across fence posts (iconic sheet 15 detail!)
const lightsGroup = new THREE.Group();
const cablePts = [];
for (let i = 0; i <= 12; i++) {
  const x = -7.5 + i * 1.25;
  const sag = Math.sin((i % 4) / 4 * Math.PI) * 0.42;
  cablePts.push(new THREE.Vector3(x, GY + 4.35 - sag, -4.4));
}
const cableCurve = new THREE.CatmullRomCurve3(cablePts);
const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 36, 0.025, 6, false), new THREE.MeshBasicMaterial({ color: 0x262422 }));
lightsGroup.add(cable);
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
for (let i = 1; i < 12; i++) {
  const pt = cableCurve.getPoint(i / 12);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), bulbMat);
  bulb.position.copy(pt).add(new THREE.Vector3(0, -0.1, 0));
  lightsGroup.add(bulb);
}
scene.add(lightsGroup);

// Gentle drifting cartoon clouds in sky
const clouds = [];
for (const [cx, cy, cz, sc] of [[-4.5, 6.2, -14, 1.15], [3.5, 6.8, -15, 0.95]]) {
  const cl = new THREE.Group();
  for (const [ox, oy, r] of [[-0.8, 0, 0.65], [0, 0.2, 0.85], [0.85, -0.05, 0.62]]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    puff.scale.set(1.2, 0.72, 0.8);
    puff.position.set(ox, oy, 0);
    cl.add(puff);
  }
  cl.position.set(cx, cy, cz);
  cl.scale.setScalar(sc);
  scene.add(cl);
  clouds.push({ cl, baseX: cx });
}

// =========================================================
// Exact Indonesian Transcript Normalization & Hard-Locked Beat Timeline
// =========================================================
const WORD_FIXES = {
  orang: "arang",
  melahnya: "membelahnya",
  sardin: "sarden",
  terduh: "teduh",
  rodah: "roda",
};

const ALL_WORDS = [];
for (const cue of captionCues) {
  if (Array.isArray(cue.words) && cue.words.length && typeof cue.words[0] === "object") {
    for (const w of cue.words) {
      let txt = String(w.word || w.text || "").trim();
      const key = txt.toLowerCase().replace(/[^a-z]/g, "");
      if (WORD_FIXES[key] && !(key === "orang" && Number(w.start) < 18.0)) {
        txt = txt.replace(new RegExp(key, "i"), WORD_FIXES[key]);
      }
      ALL_WORDS.push({ text: txt, start: Number(w.start ?? cue.start), end: Number(w.end ?? cue.end) });
    }
  } else {
    const toks = String(cue.text || "").split(/\s+/).filter(Boolean);
    const dt = (Number(cue.end) - Number(cue.start)) / Math.max(1, toks.length);
    toks.forEach((tk, i) => ALL_WORDS.push({ text: tk, start: cue.start + i * dt, end: cue.start + (i + 1) * dt }));
  }
}

// Real verified Whisper boundaries from subtitles.srt!
const T_OPEN   = 0.0;
const T_HINGE  = 9.95;
const T_LEGS   = 18.75;
const T_HANDLE = 25.28;
const T_ASH    = 34.0;
const T_VENT   = 43.9;
const T_GRATE  = 54.1;
const T_WHEEL  = 63.7;
const T_SHELF  = 73.95;
const T_THERM  = 80.2;
const T_WARN   = 93.8;

const BEATS = [
  { id: "cut",    t0: T_OPEN,   t1: T_HINGE,  callout: "DRUM JADI\nPEMANGGANG!" },
  { id: "hinge",  t0: T_HINGE,  t1: T_LEGS,   callout: "ENGSEL\nBELAKANG" },
  { id: "legs",   t0: T_LEGS,   t1: T_HANDLE, callout: "4 KAKI\nPIPA BAJA" },
  { id: "handle", t0: T_HANDLE, t1: T_ASH,    callout: "PEGANGAN\nKAYU" },
  { id: "ash",    t0: T_ASH,    t1: T_VENT,   callout: "PENAMPUNG\nABU" },
  { id: "vent",   t0: T_VENT,   t1: T_GRATE,  callout: "2 LUBANG\nVENTILASI" },
  { id: "grate",  t0: T_GRATE,  t1: T_WHEEL,  callout: "JERUJI\nPEMANGGANG" },
  { id: "wheel",  t0: T_WHEEL,  t1: T_SHELF,  callout: "POROS &\nRODA" },
  { id: "shelf",  t0: T_SHELF,  t1: T_THERM,  callout: "RAK KAYU\nDEPAN" },
  { id: "therm",  t0: T_THERM,  t1: T_WARN,   callout: "TERMOMETER\nBIMETAL" },
  { id: "warn",   t0: T_WARN,   t1: duration, callout: "BAHAYA!\nDRUM KIMIA" },
];

// Clean 1–2 word codebruh caption chunks
const CAP_CHUNKS = [];
for (let i = 0; i < ALL_WORDS.length; i += 2) {
  const a = ALL_WORDS[i];
  const b = ALL_WORDS[i + 1];
  const text = (b ? `${a.text} ${b.text}` : a.text).replace(/[,.;:]+$/g, "").trim();
  if (!text) continue;
  CAP_CHUNKS.push({ start: a.start, end: b ? b.end : a.end, text });
}

// =========================================================
// Backyard Storytelling Props
// =========================================================
const woodTex = createWoodPlankTexture({ base: "#c89d70", seam: "#5c4331", planks: 3, repeatX: 2, repeatY: 1, seed: 15 });
const picnic = new THREE.Group();
const pTop = toonMesh(new THREE.BoxGeometry(3.2, 0.16, 1.5), 0xffffff, { map: woodTex, thickness: 0.018 });
pTop.position.set(0, 1.12, 0);
const pBench = toonMesh(new THREE.BoxGeometry(3.2, 0.12, 0.45), 0xffffff, { map: woodTex, thickness: 0.018 });
pBench.position.set(0, 0.62, 0.96);
for (const lx of [-1.15, 1.15]) {
  const leg = toonMesh(new THREE.BoxGeometry(0.18, 1.15, 0.18), 0x9b7049, { thickness: 0.025 });
  leg.position.set(lx, 0.56, 0);
  picnic.add(leg);
}
picnic.add(pTop, pBench);
picnic.position.set(-4.35, GY, -2.85);
picnic.rotation.y = 0.4;
scene.add(picnic);

// Iconic "SARDEN" banner sign pops in behind fence during Beat 1!
const sardenBanner = createSardineCanBanner();
sardenBanner.position.set(0.35, GY + 3.4, -3.95);
sardenBanner.visible = false;
scene.add(sardenBanner);

// Blue cooler box behind grill
const cooler = toonMesh(new THREE.BoxGeometry(1.05, 0.72, 0.68), 0x3b8c9a, { thickness: 0.028 });
const coolerLid = toonMesh(new THREE.BoxGeometry(1.1, 0.14, 0.72), 0xf4f0e6, { thickness: 0.025 });
coolerLid.position.y = 0.42;
cooler.add(coolerLid);
cooler.position.set(-2.45, GY + 0.36, -3.55);
scene.add(cooler);

// Scorched brown grass patch under drum
const scorch = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 22),
  createToonMaterial({ color: 0x6b4b2f, bands: 2, doubleSide: true })
);
scorch.rotation.x = -Math.PI / 2;
scorch.scale.set(1.3, 0.85, 1);
scorch.position.set(0.35, GY + 0.014, 0.0);
scorch.visible = false;
scene.add(scorch);

// Grass flames (Beat 3 before legs weld on!)
const grassFlames = createFlameCluster({ count: 5, spreadX: 0.95, height: 0.85 });
grassFlames.position.set(0.35, GY + 0.02, 0.25);
grassFlames.visible = false;
scene.add(grassFlames);

// =========================================================
// Human Hero + Hand-Attached Tool Props + 3 Friend Silhouettes!
// =========================================================
const human = createHumanRig({ variant: "adult", outfit: "tee", shirtColor: 0xd9452b });
human.scale.setScalar(1.24);
alignToY(human, GY);
scene.add(human);

const humanShadow = createContactShadowDecal({ radiusX: 0.52, radiusZ: 0.4, opacity: 0.34, y: GY + 0.016 });
scene.add(humanShadow);

const sprayCan = createSprayCanProp(0x2c333b);
const torch = createWeldingTorchProp();
const drill = createDrillProp();
const handPlate = createPlateWithSteakProp();

if (human.userData.rightHand) {
  sprayCan.position.set(0, -0.05, 0.04);
  sprayCan.rotation.x = Math.PI * 0.42;
  human.userData.rightHand.add(sprayCan);

  torch.position.set(0, -0.04, 0.06);
  torch.rotation.x = Math.PI * 0.48;
  human.userData.rightHand.add(torch);

  drill.position.set(0, -0.02, 0.06);
  drill.rotation.x = Math.PI * 0.5;
  human.userData.rightHand.add(drill);

  handPlate.position.set(-0.08, -0.05, 0.14);
  handPlate.rotation.x = Math.PI * 0.52;
  handPlate.scale.setScalar(0.88);
  human.userData.rightHand.add(handPlate);
}

// 3 translucent friend silhouettes for Beat 8 ("butuh 3 teman"!)
const friendsGroup = new THREE.Group();
for (let i = 0; i < 3; i++) {
  const f = createHumanRig({ variant: "adult", outfit: "tee", shirtColor: [0x4b7cb8, 0x5c9678, 0x8d6fb8][i] });
  f.scale.setScalar(1.12);
  f.position.set(-0.9 - i * 0.68, 0, -0.35 + (i % 2) * 0.55);
  f.rotation.y = 1.25;
  alignToY(f, GY);
  friendsGroup.add(f);
}
friendsGroup.visible = false;
scene.add(friendsGroup);

// =========================================================
// Progressive 55-Gallon Drum Grill Assembly
// =========================================================
const grillRoot = new THREE.Group();
grillRoot.position.set(0.55, GY, 0.0);
scene.add(grillRoot);

const grillShadow = createContactShadowDecal({ radiusX: 1.55, radiusZ: 0.85, opacity: 0.34, y: 0.018 });
grillRoot.add(grillShadow);

const drumBody = new THREE.Group();
grillRoot.add(drumBody);

const DRUM_R = 0.64;
const DRUM_LEN = 2.05;
const STEEL_RAW = 0x5b7ea1;
const STEEL_BLACK = 0x2c333b;

// Bottom half drum (theta [π, 2π] rotated Z +90° → opens UPWARD!)
const bottomMat = createToonMaterial({ color: STEEL_BLACK, bands: 2, doubleSide: true });
const bottomGeo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_LEN, 28, 1, true, Math.PI, Math.PI);
bottomGeo.rotateZ(Math.PI / 2);
const bottomShell = new THREE.Mesh(bottomGeo, bottomMat);
bottomShell.castShadow = true;
bottomShell.receiveShadow = true;
addInkOutline(bottomShell, { hull: true, thickness: 0.022, color: INK, castShadow: true });
drumBody.add(bottomShell);

for (const side of [-1, 1]) {
  const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24, Math.PI, Math.PI), bottomMat);
  cap.position.x = side * (DRUM_LEN / 2);
  cap.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
  drumBody.add(cap);
}

const ribMat = createToonMaterial({ color: 0x3b434d, bands: 2 });
for (const rx of [-0.52, 0.0, 0.52]) {
  const ribGeo = new THREE.TorusGeometry(DRUM_R + 0.015, 0.028, 8, 28, Math.PI);
  ribGeo.rotateY(Math.PI / 2);
  ribGeo.rotateX(Math.PI);
  const rib = new THREE.Mesh(ribGeo, ribMat);
  rib.position.x = rx;
  drumBody.add(rib);
}

// Top half drum LID (detached during Beat 2 fall animation!)
const lidPivot = new THREE.Group();
lidPivot.position.set(0, 0, -DRUM_R);
drumBody.add(lidPivot);

const lidMat = createToonMaterial({ color: STEEL_BLACK, bands: 2, doubleSide: true });
const lidGeo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_LEN, 28, 1, true, 0, Math.PI);
lidGeo.rotateZ(Math.PI / 2);
const lidShell = new THREE.Mesh(lidGeo, lidMat);
lidShell.position.set(0, 0, DRUM_R);
lidShell.castShadow = true;
addInkOutline(lidShell, { hull: true, thickness: 0.022, color: INK, castShadow: true });
lidPivot.add(lidShell);

for (const side of [-1, 1]) {
  const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24, 0, Math.PI), lidMat);
  cap.position.set(side * (DRUM_LEN / 2), 0, DRUM_R);
  cap.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
  lidPivot.add(cap);
}

// Wooden Handle (Beat 4)
const handleGroup = new THREE.Group();
const hBar = toonMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 12), 0xc89968, { thickness: 0.04 });
hBar.rotation.z = Math.PI / 2;
hBar.position.set(0, 0.14, 0.16);
for (const bx of [-0.34, 0.34]) {
  const br = toonMesh(new THREE.BoxGeometry(0.06, 0.16, 0.18), 0x8e99a6, { thickness: 0.04 });
  br.position.set(bx, 0.07, 0.08);
  handleGroup.add(br);
}
handleGroup.add(hBar);
handleGroup.position.set(0, 0.02, DRUM_R * 2 - 0.02);
handleGroup.visible = false;
lidPivot.add(handleGroup);

// Twin rear Hinge Plates (Beat 2)
const hingesGroup = new THREE.Group();
const hingeEls = [];
for (const hx of [-0.58, 0.58]) {
  const hp = toonMesh(new THREE.BoxGeometry(0.22, 0.28, 0.1), 0xb8c3cf, { thickness: 0.04 });
  hp.position.set(hx, 0, -DRUM_R - 0.04);
  hingesGroup.add(hp);
  hingeEls.push(hp);
}
hingesGroup.visible = false;
drumBody.add(hingesGroup);

// 4 Tubular Steel Legs (Beat 3 — animate sequentially!)
const legsGroup = new THREE.Group();
const legHeight = 1.48;
const legEls = [];
for (const [lx, lz, rx, rz] of [
  [-0.78, -0.44, -0.1, 0.08],
  [0.78, -0.44, -0.1, -0.08],
  [-0.78, 0.44, 0.1, 0.08],
  [0.78, 0.44, 0.1, -0.08],
]) {
  const leg = toonMesh(new THREE.CylinderGeometry(0.056, 0.052, legHeight, 10), 0x5c6670, { thickness: 0.04 });
  leg.position.set(lx, legHeight / 2, lz);
  leg.rotation.set(rx, 0, rz);
  legsGroup.add(leg);
  legEls.push(leg);
}
legsGroup.visible = false;
grillRoot.add(legsGroup);

// Glowing Charcoal Bed + Animated Flames inside drum!
const coalsGroup = new THREE.Group();
const coalEls = [];
for (let i = 0; i < 24; i++) {
  const cx = -0.78 + (i % 8) * 0.22;
  const cz = -0.26 + Math.floor(i / 8) * 0.24;
  const cMat = createToonMaterial({ color: i % 3 === 0 ? 0xf27d1a : 0xd94b1e, bands: 2 });
  const c = addInkOutline(new THREE.Mesh(new THREE.DodecahedronGeometry(0.095 + (i % 3) * 0.018, 0), cMat), { hull: true, thickness: 0.032, color: INK, castShadow: false });
  c.position.set(cx, -0.22 + (i % 2) * 0.04, cz);
  coalsGroup.add(c);
  coalEls.push({ c, baseCol: i % 3 === 0 ? 0xf27d1a : 0xd94b1e });
}
coalsGroup.visible = false;
drumBody.add(coalsGroup);

const grillFlames = createFlameCluster({ count: 6, spreadX: 0.72, height: 0.72 });
grillFlames.position.set(0, -0.14, 0);
grillFlames.visible = false;
drumBody.add(grillFlames);

// Ash Catcher Can + Falling Ash Particles (Beat 5)
const ashBucket = new THREE.Group();
const can = toonMesh(new THREE.CylinderGeometry(0.28, 0.22, 0.48, 14), 0xaeb6bf, { thickness: 0.032 });
ashBucket.add(can);
for (const bx of [-0.26, 0.26]) {
  const strap = toonMesh(new THREE.BoxGeometry(0.042, 0.36, 0.042), 0x6f7882, { thickness: 0.04 });
  strap.position.set(bx, 0.32, 0);
  ashBucket.add(strap);
}
ashBucket.position.set(0, -DRUM_R - 0.36, 0);
ashBucket.visible = false;
drumBody.add(ashBucket);

const fallingAsh = createParticleEmitter("smoke_puff", { color: 0x8b8f96, count: 14, size: 0.06, rise: -0.6, spread: 0.14, lifetime: 0.9, outline: false });
fallingAsh.position.set(0, -DRUM_R + 0.06, 0);
fallingAsh.visible = false;
drumBody.add(fallingAsh);

// Dual Rotating Damper Vents (Beat 6 — angled cleanly toward camera!)
function makeDamperVent(radius = 0.22) {
  const vg = new THREE.Group();
  const base = toonMesh(new THREE.CylinderGeometry(radius, radius, 0.045, 18), 0x1b1e23, { thickness: 0.03, castShadow: false });
  base.rotation.x = Math.PI / 2;
  const disc = new THREE.Group();
  const ring = toonMesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, 0.06, 18), 0xc4ccd6, { thickness: 0.03, castShadow: false });
  ring.rotation.x = Math.PI / 2;
  disc.add(ring);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.44, radius * 0.16, 0.085), new THREE.MeshBasicMaterial({ color: 0x1b1e23 }));
    slot.position.set(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0.01);
    slot.rotation.z = a;
    disc.add(slot);
  }
  vg.add(base, disc);
  vg.userData.disc = disc;
  return vg;
}
const bottomVent = makeDamperVent(0.2);
bottomVent.position.set(DRUM_LEN / 2 + 0.03, -0.2, 0.14);
bottomVent.rotation.y = Math.PI / 2;
bottomVent.visible = false;
drumBody.add(bottomVent);

const topVent = makeDamperVent(0.2);
topVent.position.set(0.56, 0.56, DRUM_R + 0.24);
topVent.rotation.x = -0.65;
topVent.visible = false;
lidPivot.add(topVent);

const airInArrow = createForceArrow3D({ from: [2.15, 0.95, 0.14], to: [1.18, 1.35, 0.14], color: 0x4ba0d4, shaftRadius: 0.06 });
const airOutArrow = createCurvedArrow3D({ radius: 0.52, arcAngle: Math.PI * 1.1, direction: "ccw", color: 0xe87b35, tube: 0.048 });
airOutArrow.position.set(0.56, 2.52, -0.1);
airInArrow.visible = false;
airOutArrow.visible = false;
grillRoot.add(airInArrow, airOutArrow);

// Cooking Grate Bars (Beat 7 — slide in sequentially!)
const grateGroup = new THREE.Group();
const rodEls = [];
for (let i = -5; i <= 5; i++) {
  const rod = toonMesh(new THREE.CylinderGeometry(0.019, 0.019, DRUM_LEN - 0.12, 8), 0xd5dce4, { thickness: 0.05, castShadow: false });
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 0.04, i * 0.1);
  grateGroup.add(rod);
  rodEls.push(rod);
}
grateGroup.visible = false;
drumBody.add(grateGroup);

// Steaks
function makeSteak(color = 0xa84234) {
  const s = new THREE.Group();
  const mat = createToonMaterial({ color, bands: 2 });
  const meat = addInkOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 12), mat), { hull: true, thickness: 0.035, color: INK });
  meat.scale.set(1.25, 1, 0.78);
  const bone = toonMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8), 0xf4eee2, { thickness: 0.04, castShadow: false });
  bone.position.set(-0.08, 0.01, 0);
  s.add(meat, bone);
  s.userData.meatMat = mat;
  return s;
}
const heroSteak = makeSteak(0xa84234);
heroSteak.visible = false;
scene.add(heroSteak);

const grateSteaks = new THREE.Group();
for (const [sx, sz] of [[-0.45, 0.05], [0.18, -0.04], [0.62, 0.08]]) {
  const sk = makeSteak(0x7d3a24);
  sk.scale.setScalar(0.84);
  sk.position.set(sx, 0.11, sz);
  grateSteaks.add(sk);
}
grateSteaks.visible = false;
drumBody.add(grateSteaks);

// Wheels + Axle (Beat 8)
const wheelsGroup = new THREE.Group();
const wheelSpinners = [];
const axle = toonMesh(new THREE.CylinderGeometry(0.042, 0.042, 1.18, 10), 0x8e99a6, { thickness: 0.035 });
axle.rotation.x = Math.PI / 2;
axle.position.set(0.86, 0.34, 0);
wheelsGroup.add(axle);
for (const wz of [-0.58, 0.58]) {
  const wp = new THREE.Group();
  wp.position.set(0.86, 0.34, wz);
  const tire = toonMesh(new THREE.TorusGeometry(0.28, 0.085, 10, 22), 0x262a2e, { thickness: 0.03 });
  const hub = toonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 14), 0xcc3e2b, { thickness: 0.03 });
  hub.rotation.x = Math.PI / 2;
  const spoke = toonMesh(new THREE.BoxGeometry(0.26, 0.04, 0.1), 0x262a2e, { thickness: 0.03, castShadow: false });
  wp.add(tire, hub, spoke);
  wheelsGroup.add(wp);
  wheelSpinners.push(wp);
}
wheelsGroup.visible = false;
grillRoot.add(wheelsGroup);

// Front Wooden Shelf + Plate (Beat 9 — hinges up smoothly!)
const shelfPivot = new THREE.Group();
shelfPivot.position.set(0, -0.04, DRUM_R);
const shelfBoard = toonMesh(new THREE.BoxGeometry(1.75, 0.09, 0.65), 0xffffff, { map: woodTex, thickness: 0.025 });
shelfBoard.position.set(0, 0, 0.35);
const shelfPlate = createPlateWithSteakProp();
shelfPlate.position.set(-0.32, 0.07, 0.36);
shelfPlate.visible = false;
shelfPivot.add(shelfBoard, shelfPlate);
shelfPivot.visible = false;
drumBody.add(shelfPivot);

// Lid Thermometer Dial (Beat 10 — white face + red needle!)
const thermProbe = new THREE.Group();
const bezel = toonMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 20), 0xd8dee6, { thickness: 0.035 });
bezel.rotation.x = Math.PI / 2;
const face = new THREE.Mesh(new THREE.CircleGeometry(0.18, 18), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
face.position.z = 0.045;
const needle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.01), new THREE.MeshBasicMaterial({ color: 0xd93829 }));
needle.position.set(0, 0.04, 0.05);
thermProbe.add(bezel, face, needle);
thermProbe.position.set(-0.18, 0.5, DRUM_R + 0.44);
thermProbe.rotation.x = -0.58;
thermProbe.visible = false;
lidPivot.add(thermProbe);

// Crisp Front-Facing Toxic Chemical Hazard Drum (Beat 11!)
const hazardGroup = new THREE.Group();
const hDrum = toonMesh(new THREE.CylinderGeometry(0.62, 0.62, 1.56, 22), 0xe2b62a, { thickness: 0.028 });
hDrum.position.y = 0.78;
hazardGroup.add(hDrum);
for (const ry of [0.32, 0.78, 1.26]) {
  const hr = new THREE.Mesh(new THREE.TorusGeometry(0.635, 0.028, 8, 24), createToonMaterial({ color: 0xb8901e, bands: 2 }));
  hr.rotation.x = Math.PI / 2;
  hr.position.y = ry;
  hazardGroup.add(hr);
}
// Flat front-facing sticker plate so "KIMIA RACUN" is razor-sharp & NEVER warped!
const hLabelCv = document.createElement("canvas");
hLabelCv.width = 512;
hLabelCv.height = 384;
const hCtx = hLabelCv.getContext("2d");
hCtx.fillStyle = "#facc15";
hCtx.fillRect(0, 0, 512, 384);
hCtx.strokeStyle = "#1a1918";
hCtx.lineWidth = 22;
hCtx.strokeRect(18, 18, 476, 348);
hCtx.fillStyle = "#dc2626";
hCtx.font = "800 96px Inter, sans-serif";
hCtx.textAlign = "center";
hCtx.fillText("⚠", 256, 128);
hCtx.fillStyle = "#1a1918";
hCtx.font = "800 72px Inter, sans-serif";
hCtx.fillText("KIMIA", 256, 232);
hCtx.fillText("RACUN", 256, 316);
const hLabelTex = new THREE.CanvasTexture(hLabelCv);
hLabelTex.colorSpace = THREE.SRGBColorSpace;
const hPlate = new THREE.Mesh(
  new THREE.PlaneGeometry(0.92, 0.68),
  new THREE.MeshBasicMaterial({ map: hLabelTex })
);
hPlate.position.set(0.08, 0.86, 0.64);
hPlate.rotation.y = 0.25;
hazardGroup.add(hPlate);
hazardGroup.position.set(0.55, GY, 0.05);
hazardGroup.visible = false;
scene.add(hazardGroup);

// Dense cohesive cartoon smoke plumes + weld sparks!
const smokePlume = createCartoonSmokePlume({ color: 0xd4d8de, count: 9, seed: 11, scale: 0.92 });
smokePlume.position.set(0.55, GY + 2.0, 0.0);
smokePlume.visible = false;
scene.add(smokePlume);

const darkSmokePlume = createCartoonSmokePlume({ color: 0x5c6268, count: 8, seed: 22, scale: 0.85 });
darkSmokePlume.position.set(-0.25, GY + 2.0, 0.1);
darkSmokePlume.visible = false;
scene.add(darkSmokePlume);

const toxicPlume = createCartoonSmokePlume({ color: 0x6ba84a, count: 10, seed: 77, scale: 1.0 });
toxicPlume.position.set(0.55, GY + 1.55, 0.05);
toxicPlume.visible = false;
scene.add(toxicPlume);

const sparks = createParticleEmitter("weld_sparks", { seed: 99, count: 22, size: 0.065, spread: 0.85, rise: -0.9, lifetime: 0.55 });
sparks.position.set(0.55, GY + 1.4, 0.25);
sparks.visible = false;
scene.add(sparks);

// =========================================================
// HUD & Thermometer Close-Up Overlay
// =========================================================
function popCallout(text, ageSec) {
  if (!text) { calloutEl.style.display = "none"; return; }
  const sp = clamp01(ageSec / 0.24);
  const sc = sp < 0.6 ? (sp / 0.6) * 1.14 : 1.14 - ((sp - 0.6) / 0.4) * 0.14;
  calloutEl.textContent = text;
  calloutEl.style.transform = `translateX(-50%) rotate(-3deg) scale(${sc.toFixed(3)})`;
  calloutEl.style.display = "block";
}

function drawThermometerOverlay(value01) {
  gaugeCanvas.style.display = "block";
  gaugeCtx.clearRect(0, 0, gaugeCanvas.width, gaugeCanvas.height);
  drawAnalogGauge(gaugeCtx, { x: 160, y: 160, radius: 112, value: value01, label: "°C" });

  // Animated coiled bimetal spring at center (just like sheet 15!)
  gaugeCtx.save();
  gaugeCtx.translate(160, 160);
  gaugeCtx.strokeStyle = "#d95b2b";
  gaugeCtx.lineWidth = 6;
  gaugeCtx.beginPath();
  const twist = (value01 - 0.5) * 1.3;
  for (let i = 0; i <= 48; i++) {
    const a = i * 0.34 + twist;
    const r = 6 + i * 0.82;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) gaugeCtx.moveTo(px, py);
    else gaugeCtx.lineTo(px, py);
  }
  gaugeCtx.stroke();
  gaugeCtx.restore();
}

function applyCam(cs) {
  camera.fov = cs.fov;
  camera.updateProjectionMatrix();
  camera.position.copy(cs.camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(cs.target);
}

function setActiveTool(name) {
  sprayCan.visible = name === "spray";
  torch.visible = name === "torch";
  drill.visible = name === "drill";
  handPlate.visible = name === "plate";
}

// =========================================================
// Master Deterministic Render Frame Function (0% Static!)
// =========================================================
window.__renderAt = function (timeSec) {
  const t = Math.max(0, Math.min(duration, timeSec));

  // Animate ambient world (clouds drift & string lights twinkle subtly)
  for (const c of clouds) c.cl.position.x = c.baseX + Math.sin(t * 0.08) * 1.4;

  const beatIdx = Math.max(0, BEATS.findIndex((b) => t >= b.t0 && t < b.t1));
  const beat = BEATS[beatIdx] || BEATS[BEATS.length - 1];
  const bt = t - beat.t0;
  const bdur = Math.max(0.5, beat.t1 - beat.t0);
  const u = clamp01(bt / bdur);

  // Active 1-2 word fixed Indonesian caption
  const cue = CAP_CHUNKS.find((c) => t >= c.start && t <= c.end);
  captionsEl.textContent = cue ? cue.text : "";

  // Reset per-frame transient states
  gaugeCanvas.style.display = "none";
  badgeEl.style.display = "none";
  setActiveTool("");
  heroSteak.visible = false;
  heroSteak.userData.meatMat.color.setHex(0xa84234);
  sardenBanner.visible = false;
  grassFlames.visible = false;
  grillFlames.visible = false;
  fallingAsh.visible = false;
  smokePlume.visible = false;
  darkSmokePlume.visible = false;
  toxicPlume.visible = false;
  sparks.visible = false;
  airInArrow.visible = false;
  airOutArrow.visible = false;
  friendsGroup.visible = false;
  hazardGroup.visible = false;
  grillRoot.visible = true;
  grillRoot.position.x = 0.55;
  lidPivot.position.set(0, 0, -DRUM_R);
  lidPivot.rotation.set(0, 0, 0);

  // Reset ALL assembly scales & rotations so parallel shards jumping to arbitrary timestamps are 100% deterministic!
  hingeEls.forEach((h) => h.scale.setScalar(1));
  legEls.forEach((l) => l.scale.set(1, 1, 1));
  handleGroup.scale.setScalar(1);
  ashBucket.scale.setScalar(1);
  bottomVent.scale.setScalar(1);
  topVent.scale.setScalar(1);
  rodEls.forEach((r) => r.scale.set(1, 1, 1));
  wheelsGroup.scale.setScalar(1);
  shelfPivot.rotation.x = 0;
  shelfPlate.scale.setScalar(1);

  // Progressive assembly visibility
  hingesGroup.visible = t >= T_HINGE + 4.4;
  legsGroup.visible = t >= T_LEGS + 2.4;
  handleGroup.visible = t >= T_HANDLE + 4.4;
  ashBucket.visible = t >= T_ASH + 4.8;
  bottomVent.visible = t >= T_VENT + 3.6;
  topVent.visible = t >= T_VENT + 3.6;
  grateGroup.visible = t >= T_GRATE + 3.2;
  grateSteaks.visible = t >= T_GRATE + 6.2;
  wheelsGroup.visible = t >= T_WHEEL + 4.2;
  shelfPivot.visible = t >= T_SHELF + 2.2;
  shelfPlate.visible = t >= T_SHELF + 4.4;
  thermProbe.visible = t >= T_THERM + 7.2;
  coalsGroup.visible = t >= T_LEGS;
  scorch.visible = t >= T_LEGS + 1.0;

  // Lift drum smoothly onto legs once legs drop in!
  const legLift = t >= T_LEGS + 2.4 ? easeOutBack(clamp01((t - (T_LEGS + 2.4)) / 0.9)) : 0;
  drumBody.position.y = DRUM_R + legLift * legHeight;

  // Paint drum matte black during Beat 1 spray action
  const paintMix = beat.id === "cut" ? clamp01((bt - 0.5) / 2.2) : 1;
  const drumColor = new THREE.Color(STEEL_RAW).lerp(new THREE.Color(STEEL_BLACK), paintMix);
  bottomMat.color.copy(drumColor);
  lidMat.color.copy(drumColor);

  // Restore coal ember glow (dimmed during ash choke & closed-lid choke!)
  for (const ce of coalEls) ce.c.material.color.setHex(ce.baseCol);

  // Defaults for human blocking & camera
  let humanX = -1.45;
  let humanZ = 0.05;
  let humanYaw = 0.92;
  let lidAngle = -1.6;
  let camKeyframes = [
    { t: 0.0, pos: [4.0, 4.4, 11.4], lookAt: [-0.15, GY + 1.5, 0], fov: 40, ease: "linear" },
    { t: 1.0, pos: [2.8, 3.8, 10.6], lookAt: [0.0, GY + 1.4, 0], fov: 39, ease: "in-out-quint" },
  ];

  switch (beat.id) {
    case "cut": {
      if (bt < 3.0) {
        // Walk in spraying black paint!
        humanX = lerp(-2.35, -1.3, clamp01(bt / 2.4));
        setHumanPose(human, "spray", t);
        setActiveTool("spray");
        lidAngle = 0;
      } else if (bt < 6.6) {
        // Throw steak from hand -> bounces off closed drum!
        humanX = -1.3;
        setHumanPose(human, bt < 4.5 ? "throw" : "idle", t);
        const bu = clamp01((bt - 4.5) / 2.0);
        if (bu > 0) {
          heroSteak.visible = true;
          const arcX = lerp(-0.8, 1.35, bu);
          const bounceY = Math.abs(Math.sin(bu * Math.PI * 2.5)) * (1.25 - bu * 0.45);
          heroSteak.position.set(arcX, GY + DRUM_R * 2 + 0.1 + bounceY, 0.25);
          heroSteak.rotation.z = bu * 7.2;
          renderBadgeElement(badgeEl, "red_x", { xPercent: 58, yPercent: 34, ageSec: bt - 4.5 });
        }
        lidAngle = 0;
      } else {
        // Sardine-can slice reveal!
        sardenBanner.visible = true;
        sardenBanner.scale.setScalar(easeOutBack(clamp01((bt - 6.6) / 0.45)));
        lidAngle = -easeOutCubic(clamp01((bt - 7.1) / 1.1)) * 1.55;
        setHumanPose(human, "point", t);
        humanX = -1.35;
      }
      camKeyframes = [
        { t: 0.0, pos: [4.2, 4.4, 11.4], lookAt: [-0.25, GY + 1.15, 0], fov: 40, ease: "linear" },
        { t: 0.42, pos: [2.5, 3.8, 10.2], lookAt: [0.0, GY + 1.3, 0], fov: 40, ease: "in-out-quint" },
        { t: 0.78, pos: [3.8, 4.2, 11.2], lookAt: [-0.1, GY + 1.55, -0.4], fov: 40, ease: "in-out-quint" },
        { t: 1.0, pos: [3.1, 3.9, 10.4], lookAt: [0.0, GY + 1.45, -0.2], fov: 39, ease: "smooth" },
      ];
      break;
    }

    case "hinge": {
      if (bt < 4.4) {
        // Struggling to hold lid -> lid TIPS & FALLS onto grass!
        humanX = -1.15;
        humanZ = -0.35;
        humanYaw = 1.1;
        setHumanPose(human, bt < 3.0 ? "hold_lid" : "wave_panic", t);
        const fall = clamp01((bt - 2.6) / 1.2);
        lidAngle = -1.52 - fall * 1.65;
        lidPivot.position.y = -fall * 0.25;
        lidPivot.position.z = -DRUM_R - fall * 0.55;
        if (bt > 2.8) renderBadgeElement(badgeEl, "alert", { xPercent: 58, yPercent: 34, ageSec: bt - 2.8 });
      } else {
        // Twin folding hinge plates fly & snap onto rear seam!
        const hp = easeOutBack(clamp01((bt - 4.4) / 0.6));
        hingeEls.forEach((h, i) => h.scale.setScalar(hp * (i === 0 ? 1 : 1)));
        lidAngle = lerp(-2.2, -1.6, easeOutBack(clamp01((bt - 4.8) / 0.8)));
        humanX = -1.45;
        setHumanPose(human, "point", t);
      }
      // Dramatic rear-right swoop to showcase the hinges!
      camKeyframes = [
        { t: 0.0, pos: [4.2, 4.0, 10.6], lookAt: [-0.05, GY + 1.15, -0.2], fov: 40, ease: "linear" },
        { t: 0.52, pos: [5.6, 3.6, 7.2], lookAt: [0.35, GY + 1.0, -0.55], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [4.4, 3.3, 8.8], lookAt: [0.25, GY + 1.1, -0.35], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "legs": {
      grassFlames.visible = bt > 0.6 && bt < 3.6;
      grassFlames.userData.update(t, 1.0);
      grillFlames.visible = bt > 0.3;
      grillFlames.userData.update(t, 0.85);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.6);

      if (bt < 2.4) {
        humanX = lerp(-1.35, -1.8, clamp01((bt - 0.8) / 1.0));
        setHumanPose(human, "wave_panic", t);
      } else {
        // Sequential drop-in weld of all 4 legs!
        humanX = -1.25;
        setHumanPose(human, "weld", t);
        setActiveTool("torch");
        sparks.visible = true;
        sparks.userData.update(bt);
        legEls.forEach((leg, i) => {
          const lp = easeOutBack(clamp01((bt - (2.4 + i * 0.45)) / 0.45));
          leg.scale.set(1, Math.max(0.01, lp), 1);
        });
      }
      camKeyframes = [
        { t: 0.0, pos: [4.0, 3.8, 10.8], lookAt: [0.1, GY + 1.0, 0], fov: 40, ease: "linear" },
        { t: 0.45, pos: [4.8, 2.8, 10.4], lookAt: [0.25, GY + 1.25, 0], fov: 40, ease: "in-out-quint" },
        { t: 1.0, pos: [3.6, 4.1, 11.2], lookAt: [0.1, GY + 1.65, 0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "handle": {
      const heatPulse = bt < 4.4 ? 0.55 + 0.45 * Math.sin(bt * 10) : 0;
      lidMat.color.lerp(new THREE.Color(0xc93b24), heatPulse * 0.72);
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.7);
      lidAngle = bt < 4.4 ? -0.18 : -easeOutBack(clamp01((bt - 5.2) / 0.9)) * 1.45;
      if (bt < 4.4) {
        humanX = -1.0;
        humanZ = 0.25;
        setHumanPose(human, "reach_burn", t);
        renderBadgeElement(badgeEl, "alert", { xPercent: 56, yPercent: 34, ageSec: bt });
      } else {
        handleGroup.scale.setScalar(easeOutBack(clamp01((bt - 4.4) / 0.55)));
        humanX = -1.35;
        setHumanPose(human, "point", t);
      }
      camKeyframes = [
        { t: 0.0, pos: [3.4, 3.9, 10.2], lookAt: [0.1, GY + 1.85, 0.25], fov: 40, ease: "linear" },
        { t: 0.48, pos: [1.8, 3.5, 8.2], lookAt: [0.3, GY + 2.05, 0.4], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [3.6, 4.1, 10.2], lookAt: [0.1, GY + 1.9, 0.2], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "ash": {
      // Coals choke grey -> LOW DIVE UNDER DRUM for hanging ash bucket (sheet 15 42.5s shot!)
      const choke = bt < 4.8 ? clamp01(bt / 3.0) : clamp01(1 - (bt - 4.8) / 2.0);
      for (const ce of coalEls) ce.c.material.color.lerp(new THREE.Color(0x767a80), choke * 0.85);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.35);
      if (bt >= 4.8) {
        ashBucket.scale.setScalar(easeOutBack(clamp01((bt - 4.8) / 0.55)));
        fallingAsh.visible = true;
        fallingAsh.userData.update(t);
      }
      humanX = -1.55;
      setHumanPose(human, "point", t);
      camKeyframes = [
        { t: 0.0, pos: [3.6, 4.4, 10.4], lookAt: [0.35, GY + 1.9, 0], fov: 40, ease: "linear" },
        { t: 0.5, pos: [3.8, 1.45, 7.6], lookAt: [0.45, GY + 1.0, 0], fov: 40, ease: "in-out-quint" },
        { t: 1.0, pos: [2.6, 1.85, 8.2], lookAt: [0.45, GY + 1.15, 0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "vent": {
      lidAngle = -0.02; // closed lid!
      const openFactor = bt < 3.6 ? 0 : easeOutCubic(clamp01((bt - 3.6) / 1.5));
      grillFlames.visible = openFactor > 0.1;
      grillFlames.userData.update(t, openFactor * 0.9);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.4 + openFactor * 0.4);
      if (bt >= 3.6) {
        const sc = easeOutBack(clamp01((bt - 3.6) / 0.5));
        bottomVent.scale.setScalar(sc);
        topVent.scale.setScalar(sc);
        bottomVent.userData.disc.rotation.z = bt * 1.6;
        topVent.userData.disc.rotation.z = -bt * 1.6;
        airInArrow.visible = true;
        airOutArrow.visible = true;
        airOutArrow.userData.update(t, 1.8);
      }
      humanX = -1.5;
      setHumanPose(human, "point", t);
      camKeyframes = [
        { t: 0.0, pos: [4.2, 4.0, 10.6], lookAt: [0.2, GY + 1.85, 0], fov: 40, ease: "linear" },
        { t: 0.5, pos: [5.4, 3.3, 8.8], lookAt: [0.6, GY + 1.85, 0.05], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [4.0, 4.4, 10.2], lookAt: [0.4, GY + 2.05, 0.0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "grate": {
      lidAngle = -1.68;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.95);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.6);

      if (bt < 3.2) {
        // Steak drops onto coals and CHARS black!
        heroSteak.visible = true;
        const drop = clamp01(bt / 1.2);
        heroSteak.position.set(0.55, lerp(GY + 3.4, GY + legHeight + 0.52, easeOutCubic(drop)), 0.05);
        heroSteak.userData.meatMat.color.lerp(new THREE.Color(0x1f1d1c), clamp01((bt - 1.2) / 1.0));
        if (bt > 1.5) renderBadgeElement(badgeEl, "red_x", { xPercent: 56, yPercent: 38, ageSec: bt - 1.5 });
        humanX = -1.45;
        setHumanPose(human, "wave_panic", t);
      } else {
        // Weld brackets + steel grate rods slide across one by one!
        humanX = -1.18;
        setHumanPose(human, "weld", t);
        setActiveTool("torch");
        sparks.visible = bt < 6.2;
        sparks.userData.update(bt);
        rodEls.forEach((rod, i) => {
          const rp = easeOutBack(clamp01((bt - (3.2 + i * 0.22)) / 0.35));
          rod.scale.set(Math.max(0.01, rp), 1, 1);
        });
      }
      // Top-down crane matching sheet 15 59.5s shot!
      camKeyframes = [
        { t: 0.0, pos: [3.4, 5.4, 9.6], lookAt: [0.3, GY + 1.85, 0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [2.4, 6.2, 7.6], lookAt: [0.45, GY + 2.05, 0], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [3.6, 5.0, 9.6], lookAt: [0.35, GY + 2.0, 0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "wheel": {
      lidAngle = -1.45;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.75);
      if (bt < 4.2) {
        // 3 friend silhouettes push heavy wobbling drum!
        friendsGroup.visible = true;
        grillRoot.position.x = 0.55 + Math.sin(bt * 18) * 0.04;
        humanX = -1.2;
        setHumanPose(human, "push_heavy", t);
        renderBadgeElement(badgeEl, "counter", { label: "×3", xPercent: 72, yPercent: 28, ageSec: bt });
      } else {
        // Wheels mount & roll grill smoothly to the right!
        const wu = clamp01((bt - 4.8) / 4.5);
        const shift = Math.sin(wu * Math.PI) * 1.15;
        wheelsGroup.scale.setScalar(easeOutBack(clamp01((bt - 4.2) / 0.5)));
        grillRoot.position.x = 0.55 + shift;
        for (const wp of wheelSpinners) wp.rotation.z = -shift * 2.8;
        humanX = -1.15 + shift;
        setHumanPose(human, "push_heavy", t);
      }
      camKeyframes = [
        { t: 0.0, pos: [4.0, 3.6, 11.4], lookAt: [-0.25, GY + 1.35, 0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [4.8, 3.0, 10.6], lookAt: [0.65, GY + 1.25, 0], fov: 40, ease: "in-out-quint" },
        { t: 1.0, pos: [4.2, 3.5, 11.0], lookAt: [0.55, GY + 1.3, 0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "shelf": {
      lidAngle = -1.62;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.85);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.6);

      if (bt < 2.2) {
        humanX = -1.3;
        setHumanPose(human, "carry_plate", t);
        setActiveTool("plate");
      } else {
        const fold = easeOutBack(clamp01((bt - 2.2) / 0.7));
        shelfPivot.rotation.x = (1 - fold) * 1.45;
        if (bt < 4.4) {
          humanX = lerp(-1.3, -0.95, clamp01((bt - 2.2) / 1.8));
          setHumanPose(human, "carry_plate", t);
          setActiveTool("plate");
        } else {
          humanX = -1.35;
          setHumanPose(human, "point", t);
          shelfPlate.scale.setScalar(easeOutBack(clamp01((bt - 4.4) / 0.45)));
        }
      }
      camKeyframes = [
        { t: 0.0, pos: [3.2, 4.1, 10.6], lookAt: [0.05, GY + 1.75, 0.2], fov: 40, ease: "linear" },
        { t: 0.55, pos: [2.2, 3.8, 9.2], lookAt: [0.25, GY + 1.8, 0.4], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [3.4, 4.0, 10.2], lookAt: [0.2, GY + 1.85, 0.3], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "therm": {
      lidAngle = -0.02; // closed lid roasting ribs!
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.9);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.65);
      darkSmokePlume.visible = bt > 6.5;
      darkSmokePlume.userData.update(t, 0.5);

      if (bt < 5.5) {
        humanX = -1.4;
        setHumanPose(human, "idle", t);
        renderBadgeElement(badgeEl, "question", { xPercent: 54, yPercent: 32, ageSec: bt });
      } else if (bt < 7.8) {
        // Power drill spins right into the closed lid!
        humanX = -0.92;
        humanZ = 0.28;
        setHumanPose(human, "drill", t);
        setActiveTool("drill");
        if (drill.userData.bit) drill.userData.bit.rotation.y = bt * 30;
        sparks.visible = true;
        sparks.userData.update(bt);
      } else {
        // Analog thermometer dial & spinning bimetal coil + waving human behind grill (sheet 15 93.5s!)
        humanX = 0.25;
        humanZ = -0.95;
        humanYaw = 0.1;
        setHumanPose(human, "wave_panic", t);
        const tempVal = 0.2 + 0.72 * (0.5 + 0.5 * Math.sin((bt - 7.8) * 1.4));
        drawThermometerOverlay(tempVal);
        needle.rotation.z = -(tempVal - 0.5) * 4.2;
        bottomVent.userData.disc.rotation.z = tempVal * 2.2;
        airInArrow.visible = true;
      }
      camKeyframes = [
        { t: 0.0, pos: [3.8, 4.4, 10.8], lookAt: [0.15, GY + 1.9, 0], fov: 40, ease: "linear" },
        { t: 0.48, pos: [2.2, 4.2, 8.6], lookAt: [0.3, GY + 2.2, 0.2], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [0.65, 4.3, 8.4], lookAt: [0.35, GY + 2.35, 0.0], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    case "warn": {
      grillRoot.visible = false;
      hazardGroup.visible = true;
      hazardGroup.position.y = GY + (1 - easeOutBack(clamp01(bt / 0.65))) * 3.0;
      toxicPlume.visible = true;
      toxicPlume.userData.update(t, 0.7);
      humanX = lerp(-1.25, -1.65, clamp01(bt / 1.2));
      setHumanPose(human, "wave_panic", t);
      renderBadgeElement(badgeEl, "red_x", { xPercent: 56, yPercent: 34, ageSec: bt });
      camKeyframes = [
        { t: 0.0, pos: [3.2, 3.8, 10.6], lookAt: [-0.05, GY + 1.15, 0], fov: 40, ease: "linear" },
        { t: 0.6, pos: [1.8, 3.3, 9.2], lookAt: [0.05, GY + 1.25, 0], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [2.6, 3.6, 9.8], lookAt: [0.0, GY + 1.25, 0], fov: 39, ease: "smooth" },
      ];
      break;
    }
  }

  // Commit human position + shadow cleanly
  human.position.set(humanX, 0, humanZ);
  human.rotation.y = humanYaw;
  alignToY(human, GY);
  humanShadow.position.set(humanX, GY + 0.016, humanZ);
  lidPivot.rotation.x = lidAngle;

  // Evaluate pose-to-pose in-out-quint camera choreography across this beat!
  const camState = evaluateCameraRig(
    { keyframes: camKeyframes.map((k) => ({ ...k, t: k.t * bdur })) },
    bt,
    bdur,
    { dist: 10, centerY: 1.5, baseFov: 40 }
  );
  applyCam(camState);
  popCallout(beat.callout, bt);
  renderer.render(scene, camera);
};

window.__renderAt(0);
window.__kitReady = true;
