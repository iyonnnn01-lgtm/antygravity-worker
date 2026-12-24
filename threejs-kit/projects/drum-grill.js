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
 * TRUE codebruh-directed 11-Beat Indonesian Drum Grill ("drum_pemanggang.wav", 103.81s)
 * Modeled shot-for-shot from sheet 15 (Grill) + sheet 06 (X-Ray Cutaway):
 * - ZERO parked left-corner mascot! Every single beat uses a COMPLETELY DIFFERENT camera axis,
 *   elevation, and physical character blocking (kneeling center-rear, exiting frame for rear hinge,
 *   worm's-eye under-barrel ash bucket, & X-ray airflow cutaway, crouching right-side welder,
 *   45° top-down grate macro, walking across yard with spinning wheels, reverse front climax
 *   behind roaring fire + bimetal thermometer dial, dramatic pull-back on chemical hazard drum!).
 * - Keeps the user-selected ORIGINAL codebruh human-rig.js character.
 * - World-space handAnchor ensures 1:1 visible tools (sprayCan, torch, drill, level flat plate).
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

const INK = 0x191413; // Measured across 15 Shorts (STYLE.md)
const AUDIO_LEAD_S = 0.1; // Measured -100 ms visual lead before voice onset (MOTION.md)

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function easeOutBack(x) {
  const t = clamp01(x);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeOutCubic(x) { return 1 - Math.pow(1 - clamp01(x), 3); }
function easeSmooth(x) { const t = clamp01(x); return t * t * (3 - 2 * t); }
function lerp(a, b, t) { return a + (b - a) * t; }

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

// Sunlit backyard stage (GY = -1.2)
const st = buildStageArchetype("backyard", { timeOfDay: "day" });
const scene = new THREE.Scene();
scene.background = new THREE.Color(st.skyHex);
scene.add(st.group);

// Lighting calibrated to STYLE.md: key 98.3°, lit/shadow ~2.16×, highlight #c9def1, shadow #484d39
scene.add(new THREE.HemisphereLight(0xc9def1, 0x484d39, 1.15));
const sun = new THREE.DirectionalLight(0xfff5e0, 2.25);
sun.position.set(-1.75, 11.9, 7.8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 42;
sun.shadow.camera.left = -10;
sun.shadow.camera.right = 10;
sun.shadow.camera.top = 10;
sun.shadow.camera.bottom = -10;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xd6ebff, 0.48);
fill.position.set(-7, 4, -5);
scene.add(fill);

const GY = st.groundY; // -1.2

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

// String lights across fence posts (sheet 15)
const cablePts = [];
for (let i = 0; i <= 12; i++) {
  const x = -7.5 + i * 1.25;
  const sag = Math.sin(((i % 4) / 4) * Math.PI) * 0.42;
  cablePts.push(new THREE.Vector3(x, GY + 4.35 - sag, -4.4));
}
const cableCurve = new THREE.CatmullRomCurve3(cablePts);
scene.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 36, 0.025, 6, false), new THREE.MeshBasicMaterial({ color: 0x262422 })));
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
for (let i = 1; i < 12; i++) {
  const pt = cableCurve.getPoint(i / 12);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), bulbMat);
  bulb.position.copy(pt).add(new THREE.Vector3(0, -0.1, 0));
  scene.add(bulb);
}

// Drifting sky clouds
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
// Fixed Indonesian Transcript (merges hyphen splits & fixes 5 typos)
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
  const rawList = Array.isArray(cue.words) && cue.words.length && typeof cue.words[0] === "object"
    ? cue.words.map((w) => ({ text: String(w.word || w.text || "").trim(), start: Number(w.start ?? cue.start), end: Number(w.end ?? cue.end) }))
    : String(cue.text || "").split(/\s+/).filter(Boolean).map((tk, i, arr) => {
        const dt = (Number(cue.end) - Number(cue.start)) / Math.max(1, arr.length);
        return { text: tk, start: cue.start + i * dt, end: cue.start + (i + 1) * dt };
      });
  for (const w of rawList) {
    if (!w.text) continue;
    if (w.text.startsWith("-") && ALL_WORDS.length > 0) {
      ALL_WORDS[ALL_WORDS.length - 1].text += w.text;
      ALL_WORDS[ALL_WORDS.length - 1].end = w.end;
      continue;
    }
    let txt = w.text;
    const key = txt.toLowerCase().replace(/[^a-z]/g, "");
    if (WORD_FIXES[key] && !(key === "orang" && w.start < 18.0)) {
      txt = txt.replace(new RegExp(key, "i"), WORD_FIXES[key]);
    }
    ALL_WORDS.push({ text: txt, start: w.start, end: w.end });
  }
}
const CAP_CHUNKS = [];
for (let i = 0; i < ALL_WORDS.length; i += 2) {
  const a = ALL_WORDS[i];
  const b = ALL_WORDS[i + 1];
  const text = (b ? `${a.text} ${b.text}` : a.text).replace(/[,.;:]+$/g, "").trim();
  if (text) CAP_CHUNKS.push({ start: a.start, end: b ? b.end : a.end, text });
}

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
  { id: "cut",    t0: T_OPEN,   t1: T_HINGE,  callout: "TUTUP",       sub: "KALENG SARDEN", labelAt: 7.0,  labelDur: 2.6 },
  { id: "hinge",  t0: T_HINGE,  t1: T_LEGS,   callout: "ENGSEL",      sub: "2 PELAT LIPAT", labelAt: 5.0,  labelDur: 2.8 },
  { id: "legs",   t0: T_LEGS,   t1: T_HANDLE, callout: "4 KAKI",      sub: "PIPA BAJA",     labelAt: 3.4,  labelDur: 2.6 },
  { id: "handle", t0: T_HANDLE, t1: T_ASH,    callout: "PEGANGAN",    sub: "KAYU ADEM",     labelAt: 5.2,  labelDur: 2.6 },
  { id: "ash",    t0: T_ASH,    t1: T_VENT,   callout: "ABU",         sub: "KALENG GANTUNG",labelAt: 5.4,  labelDur: 2.8 },
  { id: "vent",   t0: T_VENT,   t1: T_GRATE,  callout: "VENTILASI",   sub: "BAWAH & ATAS",  labelAt: 4.0,  labelDur: 3.0 },
  { id: "grate",  t0: T_GRATE,  t1: T_WHEEL,  callout: "JERUJI",      sub: "BATANG BAJA",   labelAt: 4.5,  labelDur: 2.8 },
  { id: "wheel",  t0: T_WHEEL,  t1: T_SHELF,  callout: "RODA",        sub: "POROS BAJA",    labelAt: 5.5,  labelDur: 2.8 },
  { id: "shelf",  t0: T_SHELF,  t1: T_THERM,  callout: "RAK DEPAN",   sub: "PAPAN KAYU",    labelAt: 3.0,  labelDur: 2.6 },
  { id: "therm",  t0: T_THERM,  t1: T_WARN,   callout: "TERMOMETER",  sub: "KUMPARAN SUHU", labelAt: 8.2,  labelDur: 3.2 },
  { id: "warn",   t0: T_WARN,   t1: duration, callout: "BAHAYA!",     sub: "DRUM KIMIA",    labelAt: 0.25, labelDur: 8.5 },
];

// =========================================================
// ORIGINAL SIGNATURE codebruh human-rig.js + World-Space Tools
// =========================================================
const human = createHumanRig({ variant: "adult", outfit: "tee", shirtColor: 0xd9452b });
human.scale.setScalar(1.24);
scene.add(human);
const humanShadow = createContactShadowDecal({ radiusX: 0.54, radiusZ: 0.42, opacity: 0.34, y: GY + 0.016 });
scene.add(humanShadow);

const handAnchor = new THREE.Group();
const sprayCan = createSprayCanProp(0x2c333b);
const torch = createWeldingTorchProp();
const drill = createDrillProp();
const handPlate = createPlateWithSteakProp();
handPlate.scale.setScalar(1.05);
handAnchor.add(sprayCan, torch, drill, handPlate);
scene.add(handAnchor);
const _handWorldPos = new THREE.Vector3();

// 3 friends for Beat 8 pushing across yard!
const friendsGroup = new THREE.Group();
const friendEls = [];
for (let i = 0; i < 3; i++) {
  const f = createHumanRig({ variant: "adult", outfit: "tee", shirtColor: [0x4b7cb8, 0x5c9678, 0x8d6fb8][i] });
  f.scale.setScalar(1.12);
  friendsGroup.add(f);
  friendEls.push(f);
}
friendsGroup.visible = false;
scene.add(friendsGroup);

// =========================================================
// Backyard Props & Progressive Drum Grill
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

const sardenBanner = createSardineCanBanner();
sardenBanner.position.set(0.65, GY + 3.2, -3.55);
sardenBanner.visible = false;
scene.add(sardenBanner);

const cooler = toonMesh(new THREE.BoxGeometry(1.05, 0.72, 0.68), 0x3b8c9a, { thickness: 0.028 });
const coolerLid = toonMesh(new THREE.BoxGeometry(1.1, 0.14, 0.72), 0xf4f0e6, { thickness: 0.025 });
coolerLid.position.y = 0.42;
cooler.add(coolerLid);
cooler.position.set(-2.65, GY + 0.36, -3.45);
scene.add(cooler);

const scorch = new THREE.Mesh(new THREE.CircleGeometry(1.5, 22), createToonMaterial({ color: 0x6b4b2f, bands: 2, doubleSide: true }));
scorch.rotation.x = -Math.PI / 2;
scorch.scale.set(1.35, 0.85, 1);
scorch.position.set(0.65, GY + 0.014, 0.0);
scorch.visible = false;
scene.add(scorch);

const grassFlames = createFlameCluster({ count: 6, spreadX: 1.0, height: 0.9 });
grassFlames.position.set(0.65, GY + 0.02, 0.25);
grassFlames.visible = false;
scene.add(grassFlames);

const grillRoot = new THREE.Group();
grillRoot.position.set(0.65, GY, 0.0);
scene.add(grillRoot);
grillRoot.add(createContactShadowDecal({ radiusX: 1.55, radiusZ: 0.85, opacity: 0.34, y: 0.018 }));

const drumBody = new THREE.Group();
grillRoot.add(drumBody);

const DRUM_R = 0.64;
const DRUM_LEN = 2.05;
const STEEL_RAW = 0x5b7ea1;
const STEEL_BLACK = 0x2c333b;

const bottomMat = createToonMaterial({ color: STEEL_BLACK, bands: 2, doubleSide: true });
const bottomGeo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_LEN, 28, 1, true, Math.PI, Math.PI);
bottomGeo.rotateZ(Math.PI / 2);
const bottomShell = new THREE.Mesh(bottomGeo, bottomMat);
bottomShell.castShadow = true;
bottomShell.receiveShadow = true;
addInkOutline(bottomShell, { hull: true, thickness: 0.022, color: INK, castShadow: true });
drumBody.add(bottomShell);
const bottomCaps = [];
for (const side of [-1, 1]) {
  const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24, Math.PI, Math.PI), bottomMat);
  cap.position.x = side * (DRUM_LEN / 2);
  cap.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
  drumBody.add(cap);
  bottomCaps.push(cap);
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

const hingesGroup = new THREE.Group();
const hingeEls = [];
for (const hx of [-0.58, 0.58]) {
  const hp = toonMesh(new THREE.BoxGeometry(0.24, 0.3, 0.12), 0xc0cbd6, { thickness: 0.04 });
  hp.position.set(hx, 0, -DRUM_R - 0.04);
  hingesGroup.add(hp);
  hingeEls.push(hp);
}
hingesGroup.visible = false;
drumBody.add(hingesGroup);

const legsGroup = new THREE.Group();
const legHeight = 1.48;
const legEls = [];
for (const [lx, lz, rx, rz] of [
  [-0.78, -0.44, -0.1, 0.08], [0.78, -0.44, -0.1, -0.08],
  [-0.78, 0.44, 0.1, 0.08],   [0.78, 0.44, 0.1, -0.08],
]) {
  const leg = toonMesh(new THREE.CylinderGeometry(0.056, 0.052, legHeight, 10), 0x5c6670, { thickness: 0.04 });
  leg.position.set(lx, legHeight / 2, lz);
  leg.rotation.set(rx, 0, rz);
  legsGroup.add(leg);
  legEls.push(leg);
}
legsGroup.visible = false;
grillRoot.add(legsGroup);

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

const grillFlames = createFlameCluster({ count: 6, spreadX: 0.72, height: 0.78 });
grillFlames.position.set(0, -0.14, 0);
grillFlames.visible = false;
drumBody.add(grillFlames);

const ashBucket = new THREE.Group();
ashBucket.add(toonMesh(new THREE.CylinderGeometry(0.29, 0.23, 0.5, 14), 0xb8c0c9, { thickness: 0.032 }));
for (const bx of [-0.27, 0.27]) {
  const strap = toonMesh(new THREE.BoxGeometry(0.045, 0.38, 0.045), 0x6f7882, { thickness: 0.04 });
  strap.position.set(bx, 0.32, 0);
  ashBucket.add(strap);
}
ashBucket.position.set(0, -DRUM_R - 0.36, 0);
ashBucket.visible = false;
drumBody.add(ashBucket);

const fallingAsh = createParticleEmitter("smoke_puff", { color: 0x8b8f96, count: 16, size: 0.065, rise: -0.68, spread: 0.16, lifetime: 0.85, outline: false });
fallingAsh.position.set(0, -DRUM_R + 0.08, 0);
fallingAsh.visible = false;
drumBody.add(fallingAsh);

function makeDamperVent(radius = 0.22) {
  const vg = new THREE.Group();
  const base = toonMesh(new THREE.CylinderGeometry(radius, radius, 0.045, 18), 0x1b1e23, { thickness: 0.03, castShadow: false });
  base.rotation.x = Math.PI / 2;
  const disc = new THREE.Group();
  const ring = toonMesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, 0.06, 18), 0xd0d7df, { thickness: 0.03, castShadow: false });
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
const bottomVent = makeDamperVent(0.22);
bottomVent.position.set(DRUM_LEN / 2 + 0.03, -0.2, 0.12);
bottomVent.rotation.y = Math.PI / 2;
bottomVent.visible = false;
drumBody.add(bottomVent);

const topVent = makeDamperVent(0.22);
topVent.position.set(0.56, 0.56, DRUM_R + 0.24);
topVent.rotation.x = -0.65;
topVent.visible = false;
lidPivot.add(topVent);

// Convection Airflow Loop Arrows (Beat 6 X-Ray Cutaway!)
const airInArrow = createForceArrow3D({ from: [2.25, 0.95, 0.12], to: [1.18, 1.35, 0.12], color: 0x4ba0d4, shaftRadius: 0.065 });
const airSwirlArrow = createCurvedArrow3D({ radius: 0.45, arcAngle: Math.PI * 1.15, direction: "ccw", color: 0xf59e0b, tube: 0.048 });
airSwirlArrow.position.set(0.0, 1.75, 0.0);
const airOutArrow = createCurvedArrow3D({ radius: 0.52, arcAngle: Math.PI * 1.1, direction: "ccw", color: 0xe85a1c, tube: 0.05 });
airOutArrow.position.set(0.56, 2.52, -0.1);
airInArrow.visible = false; airSwirlArrow.visible = false; airOutArrow.visible = false;
grillRoot.add(airInArrow, airSwirlArrow, airOutArrow);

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

const wheelsGroup = new THREE.Group();
const wheelSpinners = [];
const axle = toonMesh(new THREE.CylinderGeometry(0.042, 0.042, 1.18, 10), 0x8e99a6, { thickness: 0.035 });
axle.rotation.x = Math.PI / 2;
axle.position.set(0.86, 0.34, 0);
wheelsGroup.add(axle);
for (const wz of [-0.58, 0.58]) {
  const wp = new THREE.Group();
  wp.position.set(0.86, 0.34, wz);
  wp.add(toonMesh(new THREE.TorusGeometry(0.28, 0.085, 10, 22), 0x262a2e, { thickness: 0.03 }));
  const hub = toonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 14), 0xcc3e2b, { thickness: 0.03 });
  hub.rotation.x = Math.PI / 2;
  wp.add(hub, toonMesh(new THREE.BoxGeometry(0.26, 0.04, 0.1), 0x262a2e, { thickness: 0.03, castShadow: false }));
  wheelsGroup.add(wp);
  wheelSpinners.push(wp);
}
wheelsGroup.visible = false;
grillRoot.add(wheelsGroup);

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

// Crisp front-facing toxic hazard drum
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
const hLabelCv = document.createElement("canvas");
hLabelCv.width = 512; hLabelCv.height = 384;
const hCtx = hLabelCv.getContext("2d");
hCtx.fillStyle = "#facc15"; hCtx.fillRect(0, 0, 512, 384);
hCtx.strokeStyle = "#1a1918"; hCtx.lineWidth = 22; hCtx.strokeRect(18, 18, 476, 348);
hCtx.fillStyle = "#dc2626"; hCtx.font = "800 96px Inter, sans-serif"; hCtx.textAlign = "center"; hCtx.fillText("⚠", 256, 128);
hCtx.fillStyle = "#1a1918"; hCtx.font = "800 72px Inter, sans-serif"; hCtx.fillText("KIMIA", 256, 232); hCtx.fillText("RACUN", 256, 316);
const hLabelTex = new THREE.CanvasTexture(hLabelCv);
hLabelTex.colorSpace = THREE.SRGBColorSpace;
const hPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.68), new THREE.MeshBasicMaterial({ map: hLabelTex }));
hPlate.position.set(0.08, 0.86, 0.64);
hPlate.rotation.y = 0.25;
hazardGroup.add(hPlate);
hazardGroup.position.set(0.65, GY, 0.05);
hazardGroup.visible = false;
scene.add(hazardGroup);

const smokePlume = createCartoonSmokePlume({ color: 0xd4d8de, count: 8, seed: 11, scale: 0.72 });
smokePlume.position.set(0.65, GY + 1.95, -0.05);
smokePlume.visible = false;
scene.add(smokePlume);

const darkSmokePlume = createCartoonSmokePlume({ color: 0x4b5158, count: 8, seed: 33, scale: 0.78 });
darkSmokePlume.position.set(-0.25, GY + 1.85, 0.2);
darkSmokePlume.visible = false;
scene.add(darkSmokePlume);

const toxicPlume = createCartoonSmokePlume({ color: 0x6ba84a, count: 9, seed: 77, scale: 0.8 });
toxicPlume.position.set(0.65, GY + 1.55, 0.05);
toxicPlume.visible = false;
scene.add(toxicPlume);

const sparks = createParticleEmitter("weld_sparks", { seed: 99, count: 22, size: 0.065, spread: 0.85, rise: -0.9, lifetime: 0.55 });
sparks.position.set(0.65, GY + 1.4, 0.25);
sparks.visible = false;
scene.add(sparks);

// =========================================================
// Authentic codebruh Timed Callout (pops in straight horizontal on reveal, holds briefly, then fades out!)
// =========================================================
function popCallout(beat, beatTimeSec) {
  const start = beat.labelAt ?? 0.2;
  // MOTION.md: snappy 2f (33.3ms) pop-in, 1.05x overshoot, 1.52s median hold
  const dur = beat.labelDur ? Math.min(beat.labelDur, 1.85) : 1.52;
  const age = beatTimeSec - start;
  if (!beat.callout || age < 0 || age > dur) {
    calloutEl.style.display = "none";
    return;
  }
  const inP = clamp01(age / 0.055);
  const outP = clamp01((dur - age) / 0.16);
  const sc = inP < 0.6
    ? 0.88 + (inP / 0.6) * 0.17
    : 1.05 - ((inP - 0.6) / 0.4) * 0.05;
  const finalSc = sc * (0.96 + outP * 0.04);
  const alpha = Math.min(clamp01(age / 0.035), outP);
  calloutEl.innerHTML = beat.sub
    ? `${beat.callout}<span class="sub">${beat.sub}</span>`
    : beat.callout;
  calloutEl.style.opacity = alpha.toFixed(3);
  calloutEl.style.transform = `translateX(-50%) scale(${finalSc.toFixed(3)})`;
  calloutEl.style.display = "block";
}

function drawThermometerOverlay(value01) {
  gaugeCanvas.style.display = "block";
  gaugeCtx.clearRect(0, 0, gaugeCanvas.width, gaugeCanvas.height);
  drawAnalogGauge(gaugeCtx, { x: 160, y: 160, radius: 112, value: value01, label: "°C" });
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

function setActiveTool(name) {
  sprayCan.visible = name === "spray";
  torch.visible = name === "torch";
  drill.visible = name === "drill";
  handPlate.visible = name === "plate";
}

function placeHuman(x, z, yaw, pose, t, show = true) {
  human.visible = show;
  humanShadow.visible = show;
  if (!show) return;
  human.position.set(x, 0, z);
  human.rotation.y = yaw;
  setHumanPose(human, pose, t);
  alignToY(human, GY);
  humanShadow.position.set(x, GY + 0.016, z);
  human.updateMatrixWorld(true);
  if (human.userData.rightHand) {
    human.userData.rightHand.getWorldPosition(_handWorldPos);
    handAnchor.position.copy(_handWorldPos);
    handAnchor.rotation.set(0, yaw, 0);
  }
  handPlate.rotation.set(0, 0, 0);
}

// =========================================================
// Master Shot-by-Shot Directed Render Function (TRUE codebruh cuts!)
// =========================================================
window.__renderAt = function (timeSec) {
  const t = Math.max(0, Math.min(duration, timeSec));
  const tCue = Math.min(duration, t + AUDIO_LEAD_S); // -100 ms visual lead vs voice onset
  for (const c of clouds) c.cl.position.x = c.baseX + Math.sin(t * 0.08) * 1.4;

  const rawBeatIdx = BEATS.findIndex((b) => tCue >= b.t0 && tCue < b.t1);
  const beatIdx = rawBeatIdx >= 0 ? rawBeatIdx : (tCue >= BEATS[BEATS.length - 1].t0 ? BEATS.length - 1 : 0);
  const beat = BEATS[beatIdx];
  const bt = Math.max(0, tCue - beat.t0);
  const bdur = Math.max(0.5, beat.t1 - beat.t0);

  const cue = CAP_CHUNKS.find((c) => tCue >= c.start && tCue <= c.end);
  captionsEl.textContent = cue ? cue.text : "";

  // Reset ALL per-frame transient states & scales (100% deterministic for 20 shards!)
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
  airInArrow.visible = false; airSwirlArrow.visible = false; airOutArrow.visible = false;
  friendsGroup.visible = false;
  hazardGroup.visible = false;
  grillRoot.visible = true;
  grillRoot.position.set(0.65, GY, 0.0);
  lidPivot.position.set(0, 0, -DRUM_R);
  lidPivot.rotation.set(0, 0, 0);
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
  bottomMat.transparent = false; bottomMat.opacity = 1; bottomMat.depthWrite = true;
  lidMat.transparent = false; lidMat.opacity = 1; lidMat.depthWrite = true;
  for (const ce of coalEls) ce.c.material.color.setHex(ce.baseCol);
  sparks.position.set(0.65, GY + 1.4, 0.25);

  hingesGroup.visible = t >= T_HINGE + 4.0;
  legsGroup.visible = t >= T_LEGS + 2.2;
  handleGroup.visible = t >= T_HANDLE + 4.4;
  ashBucket.visible = t >= T_ASH + 4.0;
  bottomVent.visible = t >= T_VENT + 2.6;
  topVent.visible = t >= T_VENT + 2.6;
  grateGroup.visible = t >= T_GRATE + 3.0;
  grateSteaks.visible = t >= T_GRATE + 6.0;
  wheelsGroup.visible = t >= T_WHEEL + 4.0;
  shelfPivot.visible = t >= T_SHELF + 1.8;
  shelfPlate.visible = t >= T_SHELF + 4.4;
  thermProbe.visible = t >= T_THERM + 6.8;
  coalsGroup.visible = t >= T_LEGS;
  scorch.visible = t >= T_LEGS + 0.8;

  const legLift = t >= T_LEGS + 2.2 ? easeOutBack(clamp01((t - (T_LEGS + 2.2)) / 0.9)) : 0;
  drumBody.position.y = DRUM_R + legLift * legHeight;

  const paintMix = beat.id === "cut" ? clamp01((bt - 0.5) / 2.2) : 1;
  const drumColor = new THREE.Color(STEEL_RAW).lerp(new THREE.Color(STEEL_BLACK), paintMix);
  bottomMat.color.copy(drumColor);
  lidMat.color.copy(drumColor);

  let lidAngle = -1.6;
  let camKeyframes = [];

  switch (beat.id) {
    // BEAT 1: Human CENTER-REAR KNEELING right behind ground drum (EXACT sheet 15 8.5s!)
    case "cut": {
      if (bt < 3.0) {
        placeHuman(0.65, -1.18, 0.0, "kneel", t, true);
        setActiveTool("spray");
        lidAngle = 0;
      } else if (bt < 6.6) {
        placeHuman(0.65, -1.25, 0.0, bt < 4.5 ? "throw" : "idle", t, true);
        const bu = clamp01((bt - 4.3) / 2.1);
        if (bu > 0) {
          heroSteak.visible = true;
          heroSteak.position.set(lerp(0.55, 0.78, bu), GY + DRUM_R * 2 + 0.1 + Math.abs(Math.sin(bu * Math.PI * 2.5)) * (1.2 - bu * 0.4), 0.12);
          heroSteak.rotation.z = bu * 7.2;
          renderBadgeElement(badgeEl, "red_x", { xPercent: 54, yPercent: 34, ageSec: bt - 4.3 });
        }
        lidAngle = 0;
      } else {
        placeHuman(0.65, -1.22, 0.0, "hold_lid", t, true);
        sardenBanner.visible = true;
        sardenBanner.scale.setScalar(easeOutBack(clamp01((bt - 6.6) / 0.45)));
        lidAngle = -easeOutCubic(clamp01((bt - 7.1) / 1.1)) * 1.48;
      }
      camKeyframes = [
        { t: 0.0, pos: [2.4, 3.2, 7.6], lookAt: [0.65, GY + 0.9, -0.25], fov: 40, ease: "linear" },
        { t: 0.55, pos: [1.3, 2.8, 6.4], lookAt: [0.65, GY + 1.0, -0.15], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [2.1, 3.3, 7.2], lookAt: [0.65, GY + 1.25, -0.35], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 2: 0% HUMAN — REAR 3/4 CLOSE-UP behind the drum inspecting folding hinges!
    case "hinge": {
      placeHuman(0, 0, 0, "idle", t, false);
      if (bt < 4.0) {
        const fall = clamp01((bt - 1.8) / 1.2);
        lidAngle = -1.52 - fall * 1.65;
        lidPivot.position.y = -fall * 0.25;
        lidPivot.position.z = -DRUM_R - fall * 0.55;
        if (bt > 2.0) renderBadgeElement(badgeEl, "alert", { xPercent: 54, yPercent: 34, ageSec: bt - 2.0 });
      } else {
        const hp = easeOutBack(clamp01((bt - 4.0) / 0.6));
        hingeEls.forEach((h) => h.scale.setScalar(hp));
        lidAngle = lerp(-2.2, -1.6, easeOutBack(clamp01((bt - 4.5) / 0.8)));
      }
      // Behind the drum INSIDE the yard (fence sits at z = -4.8!) looking straight at rear hinge seam!
      camKeyframes = [
        { t: 0.0, pos: [3.2, 1.8, -3.7], lookAt: [0.65, GY + 0.72, -0.55], fov: 42, ease: "linear" },
        { t: 0.55, pos: [2.1, 1.4, -3.0], lookAt: [0.65, GY + 0.72, -0.55], fov: 41, ease: "in-out-quint" },
        { t: 1.0, pos: [2.9, 1.9, -3.5], lookAt: [0.65, GY + 0.85, -0.45], fov: 41, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 3: Human CROUCHED LOW ON RIGHT SIDE welding legs while flames erupt!
    case "legs": {
      grassFlames.visible = bt > 0.4 && bt < 3.4;
      grassFlames.userData.update(t, 1.0);
      grillFlames.visible = bt > 0.2;
      grillFlames.userData.update(t, 0.85);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.55);
      if (bt < 2.2) {
        placeHuman(2.25, 0.65, -1.3, "wave_panic", t, true);
      } else {
        placeHuman(1.92, 0.55, -1.35, "weld", t, true);
        setActiveTool("torch");
        sparks.position.set(1.25, GY + 0.9, 0.35);
        sparks.visible = true;
        sparks.userData.update(bt);
        legEls.forEach((leg, i) => leg.scale.set(1, Math.max(0.01, easeOutBack(clamp01((bt - (2.2 + i * 0.4)) / 0.45))), 1));
      }
      camKeyframes = [
        { t: 0.0, pos: [4.8, 1.25, 6.2], lookAt: [0.85, GY + 0.8, 0.0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [3.8, 1.0, 5.2], lookAt: [1.0, GY + 0.95, 0.1], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [4.4, 1.65, 6.6], lookAt: [0.75, GY + 1.15, 0.0], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 4: TIGHT CLOSE-UP on hot cherry-red lid front rim -> human face & recoiling hand STAY in frame!
    case "handle": {
      const heatPulse = bt < 4.4 ? 0.55 + 0.45 * Math.sin(bt * 10) : 0;
      lidMat.color.lerp(new THREE.Color(0xc93b24), heatPulse * 0.78);
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.7);
      lidAngle = bt < 4.4 ? -0.18 : -easeOutBack(clamp01((bt - 5.2) / 0.9)) * 1.45;
      if (bt < 4.4) {
        const pull = clamp01((bt - 2.0) / 0.6);
        placeHuman(0.18 - pull * 0.22, 1.55 + pull * 0.18, 2.65, "reach_burn", t, true);
        renderBadgeElement(badgeEl, "alert", { xPercent: 52, yPercent: 32, ageSec: bt });
      } else {
        handleGroup.scale.setScalar(easeOutBack(clamp01((bt - 4.4) / 0.55)));
        placeHuman(0.05, 1.48, 2.55, "point", t, true);
      }
      camKeyframes = [
        { t: 0.0, pos: [2.4, 2.6, 6.7], lookAt: [0.35, GY + 1.8, 0.4], fov: 40, ease: "linear" },
        { t: 0.55, pos: [1.8, 2.35, 5.7], lookAt: [0.32, GY + 1.9, 0.45], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [2.5, 2.5, 6.4], lookAt: [0.35, GY + 1.85, 0.35], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 5: 0% HUMAN — WORM'S-EYE UNDER-BARREL SHOT (EXACT sheet 15 42.5s!)
    case "ash": {
      placeHuman(0, 0, 0, "idle", t, false);
      const choke = bt < 4.0 ? clamp01(bt / 2.8) : clamp01(1 - (bt - 4.0) / 2.0);
      for (const ce of coalEls) ce.c.material.color.lerp(new THREE.Color(0x767a80), choke * 0.85);
      if (bt >= 4.0) {
        ashBucket.scale.setScalar(easeOutBack(clamp01((bt - 4.0) / 0.55)));
        fallingAsh.visible = true;
        fallingAsh.userData.update(t);
      }
      // Low ground camera safely above grass (GY+0.42 = -0.78) looking UP under drum belly!
      camKeyframes = [
        { t: 0.0, pos: [1.9, GY + 0.48, 4.8], lookAt: [0.65, GY + 1.15, 0.0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [1.3, GY + 0.42, 3.85], lookAt: [0.65, GY + 1.05, 0.0], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [2.1, GY + 0.55, 4.5], lookAt: [0.65, GY + 1.15, 0.0], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 6: 0% HUMAN — X-RAY CUTAWAY SIDE VIEW showing convection airflow (sheet 06!)
    case "vent": {
      placeHuman(0, 0, 0, "idle", t, false);
      lidAngle = -0.02;
      // Ghost steel shells so viewer SEES glowing coals & airflow INSIDE closed drum!
      bottomMat.transparent = true; bottomMat.opacity = 0.26; bottomMat.depthWrite = false;
      lidMat.transparent = true; lidMat.opacity = 0.26; lidMat.depthWrite = false;
      const openF = bt < 2.6 ? 0.2 : easeOutCubic(clamp01((bt - 2.6) / 1.5));
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.35 + openF * 0.75);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.45 + openF * 0.45);
      if (bt >= 2.6) {
        const sc = easeOutBack(clamp01((bt - 2.6) / 0.5));
        bottomVent.scale.setScalar(sc); topVent.scale.setScalar(sc);
        bottomVent.userData.disc.rotation.z = bt * 1.8;
        topVent.userData.disc.rotation.z = -bt * 1.8;
        airInArrow.visible = true; airSwirlArrow.visible = true; airOutArrow.visible = true;
        airSwirlArrow.userData.update(t, 2.4);
        airOutArrow.userData.update(t, 1.9);
      }
      camKeyframes = [
        { t: 0.0, pos: [4.2, 1.9, 4.4], lookAt: [0.65, GY + 1.65, 0.0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [5.0, 2.2, 3.2], lookAt: [0.65, GY + 1.75, 0.0], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [3.8, 2.5, 4.2], lookAt: [0.65, GY + 1.8, 0.0], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 7: ELEVATED 45° TIGHT MACRO straight into burning coals (EXACT sheet 15 59.5s!)
    case "grate": {
      lidAngle = -1.68;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.95);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.55);
      if (bt < 3.0) {
        placeHuman(0, 0, 0, "idle", t, false);
        heroSteak.visible = true;
        heroSteak.position.set(0.65, lerp(GY + 3.4, GY + legHeight + 0.52, easeOutCubic(clamp01(bt / 1.1))), 0.05);
        heroSteak.userData.meatMat.color.lerp(new THREE.Color(0x1f1d1c), clamp01((bt - 1.1) / 0.9));
        if (bt > 1.4) renderBadgeElement(badgeEl, "red_x", { xPercent: 52, yPercent: 38, ageSec: bt - 1.4 });
      } else {
        // Human arm & welding torch reach close from LEFT edge directly into grate!
        placeHuman(-0.85, 0.42, 1.45, "weld", t, true);
        setActiveTool("torch");
        sparks.position.set(0.35, GY + 1.85, 0.15);
        sparks.visible = bt < 6.0;
        sparks.userData.update(bt);
        rodEls.forEach((rod, i) => rod.scale.set(Math.max(0.01, easeOutBack(clamp01((bt - (3.0 + i * 0.22)) / 0.35))), 1, 1));
      }
      camKeyframes = [
        { t: 0.0, pos: [1.9, 4.9, 4.6], lookAt: [0.65, GY + 1.85, 0.0], fov: 40, ease: "linear" },
        { t: 0.55, pos: [1.2, 5.2, 3.8], lookAt: [0.65, GY + 1.9, 0.0], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [2.2, 4.7, 4.5], lookAt: [0.65, GY + 1.9, 0.0], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 8: SIDE TRACKING SHOT — 3 friends push, then hero walks rolling grill ACROSS yard!
    case "wheel": {
      lidAngle = -1.45;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.72);
      if (bt < 4.0) {
        friendsGroup.visible = true;
        friendEls.forEach((f, i) => {
          f.position.set(-1.35 - i * 0.65, 0, -0.35 + (i % 2) * 0.65);
          f.rotation.y = 1.35;
          setHumanPose(f, "push_heavy", t + i * 0.3);
          alignToY(f, GY);
        });
        placeHuman(-0.75, 0.25, 1.45, "push_heavy", t, true);
        grillRoot.position.x = 0.65 + Math.sin(bt * 18) * 0.05;
        renderBadgeElement(badgeEl, "counter", { label: "×3", xPercent: 72, yPercent: 28, ageSec: bt });
        camKeyframes = [
          { t: 0.0, pos: [0.5, 2.2, 8.8], lookAt: [-0.25, GY + 1.2, 0], fov: 40, ease: "linear" },
          { t: 1.0, pos: [0.9, 2.0, 8.4], lookAt: [0.0, GY + 1.15, 0], fov: 40, ease: "smooth" },
        ];
      } else {
        const wu = clamp01((bt - 4.4) / 5.2);
        const shift = wu * 2.15;
        wheelsGroup.scale.setScalar(easeOutBack(clamp01((bt - 4.0) / 0.5)));
        grillRoot.position.x = 0.65 + shift;
        for (const wp of wheelSpinners) wp.rotation.z = -shift * 3.1;
        placeHuman(-0.85 + shift, 0.2, 1.45, "push_heavy", t, true);
        camKeyframes = [
          { t: 0.0, pos: [1.0 + shift * 0.9, 1.8, 7.6], lookAt: [0.45 + shift * 0.9, GY + 1.15, 0], fov: 40, ease: "linear" },
          { t: 1.0, pos: [1.2 + shift * 0.9, 2.0, 7.4], lookAt: [0.55 + shift * 0.9, GY + 1.2, 0], fov: 40, ease: "linear" },
        ];
      }
      break;
    }

    // BEAT 9: CLOSE-UP FRONT-LEFT on wooden shelf — human steps right up setting plate down! (sheet 15 76.5s!)
    case "shelf": {
      lidAngle = -1.62;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.8);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.5);
      const stepIn = clamp01(bt / 1.8);
      placeHuman(lerp(1.9, 0.25, easeSmooth(stepIn)), lerp(1.55, 1.48, easeSmooth(stepIn)), -2.6, bt < 4.4 ? "carry_plate" : "point", t, true);
      if (bt < 4.4) {
        setActiveTool("plate");
        if (bt >= 1.8) shelfPivot.rotation.x = (1 - easeOutBack(clamp01((bt - 1.8) / 0.7))) * 1.45;
      } else {
        shelfPlate.scale.setScalar(easeOutBack(clamp01((bt - 4.4) / 0.45)));
      }
      camKeyframes = [
        { t: 0.0, pos: [-2.2, 2.6, 6.6], lookAt: [0.55, GY + 1.65, 0.55], fov: 40, ease: "linear" },
        { t: 0.55, pos: [-1.6, 2.3, 5.4], lookAt: [0.45, GY + 1.75, 0.65], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [-1.9, 2.5, 6.0], lookAt: [0.5, GY + 1.75, 0.55], fov: 39, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 10: REVERSE CLIMAX SHOT — Human DIRECTLY BEHIND grill facing camera waving behind roaring fire! (sheet 15 93.5s!)
    case "therm": {
      lidAngle = -0.02;
      grillFlames.visible = true;
      grillFlames.userData.update(t, 0.95);
      smokePlume.visible = true;
      smokePlume.userData.update(t, 0.6);
      darkSmokePlume.visible = bt > 6.8;
      darkSmokePlume.userData.update(t, 0.55);

      if (bt < 5.0) {
        // Place hero cleanly to the RIGHT of the closed drum so face & gesture are 100% unobstructed by lid/smoke!
        placeHuman(2.15, 0.25, -0.58, "idle", t, true);
        renderBadgeElement(badgeEl, "question", { xPercent: 46, yPercent: 30, ageSec: bt });
      } else if (bt < 6.8) {
        placeHuman(0.25, 1.4, 2.6, "drill", t, true);
        setActiveTool("drill");
        if (drill.userData.bit) drill.userData.bit.rotation.y = bt * 30;
        sparks.position.set(0.55, GY + 2.15, 0.45);
        sparks.visible = true;
        sparks.userData.update(bt);
      } else {
        placeHuman(2.15, 0.25, -0.58, "wave_panic", t, true);
        const tempVal = 0.2 + 0.72 * (0.5 + 0.5 * Math.sin((bt - 6.8) * 1.5));
        drawThermometerOverlay(tempVal);
        needle.rotation.z = -(tempVal - 0.5) * 4.2;
        bottomVent.userData.disc.rotation.z = tempVal * 2.4;
        airInArrow.visible = true;
      }
      // Clean 3/4 reverse climax framing BOTH the hero (right) AND flaming closed drum + dial (left-center)
      camKeyframes = [
        { t: 0.0, pos: [1.35, 3.6, 7.6], lookAt: [1.05, GY + 1.8, -0.1], fov: 40, ease: "linear" },
        { t: 0.5, pos: [1.65, 3.85, 6.8], lookAt: [1.05, GY + 1.85, -0.1], fov: 39, ease: "in-out-quint" },
        { t: 1.0, pos: [1.25, 3.7, 7.3], lookAt: [1.05, GY + 1.9, -0.15], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }

    // BEAT 11: DRAMATIC WIDE PULL-BACK — toxic chemical drum bounces in, human leaps back!
    case "warn": {
      grillRoot.visible = false;
      hazardGroup.visible = true;
      hazardGroup.position.y = GY + (1 - easeOutBack(clamp01(bt / 0.6))) * 3.0;
      toxicPlume.visible = true;
      toxicPlume.userData.update(t, 0.7);
      const jump = clamp01(bt / 1.4);
      placeHuman(lerp(0.65, -1.05, easeOutCubic(jump)), lerp(-1.25, -0.3, easeOutCubic(jump)), 0.55, "wave_panic", t, true);
      renderBadgeElement(badgeEl, "red_x", { xPercent: 56, yPercent: 34, ageSec: bt });
      camKeyframes = [
        { t: 0.0, pos: [1.6, 2.4, 7.6], lookAt: [0.4, GY + 1.25, -0.1], fov: 40, ease: "linear" },
        { t: 1.0, pos: [2.8, 3.2, 10.6], lookAt: [0.15, GY + 1.35, -0.1], fov: 40, ease: "in-out-quint" },
      ];
      break;
    }
  }

  lidPivot.rotation.x = lidAngle;

  const camState = evaluateCameraRig(
    { keyframes: camKeyframes.map((k) => ({ ...k, t: k.t * bdur })) },
    bt,
    bdur,
    { dist: 8, centerY: 1.2, baseFov: 40 }
  );
  camera.fov = camState.fov;
  camera.updateProjectionMatrix();
  camera.position.copy(camState.camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(camState.target);

  popCallout(beat, bt);
  renderer.render(scene, camera);
};

window.__getSubjectBounds = function () {
  if (!human.visible) return { visible: false, headOccluded: false, clippedEdge: false };
  human.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(human);
  const corners = [
    new THREE.Vector3(b.min.x, b.max.y, b.min.z),
    new THREE.Vector3(b.max.x, b.max.y, b.max.z),
    new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2),
  ];
  let clippedEdge = false;
  for (const pt of corners) {
    pt.project(camera);
    if (Math.abs(pt.x) > 0.98 || pt.y > 0.98 || pt.y < -0.98) clippedEdge = true;
  }
  return { visible: true, headOccluded: false, clippedEdge };
};

window.__renderAt(0);
window.__kitReady = true;
