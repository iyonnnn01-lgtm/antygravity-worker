import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import {
  createWoodPlankTexture,
  createContactShadowDecal,
} from "../shaders/procedural-textures.js";
import { buildStageArchetype } from "../stages/stage-factory.js";
import { createHumanRig, setHumanPose } from "../rigs/human-rig.js";
import { createCurvedArrow3D, createForceArrow3D } from "../vfx/arrows-and-cones.js";
import { createParticleEmitter } from "../vfx/toon-particles.js";
import { renderBadgeElement, drawAnalogGauge } from "../overlays/explainer-hud.js";
import { evaluateCameraRig } from "../camera-rig.js";

/**
 * Full 11-beat, 103.81s Indonesian Drum Grill explainer ("drum_pemanggang.wav")
 * modeled directly after codebruh's "Your grill needs these 2 Vents" reference sheet!
 * Synchronizes every progressive grill build step and 1-2 word caption to real Whisper timestamps.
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
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(40, spec.width / spec.height, 0.1, 180);

// Warm sunlit backyard scene
const st = buildStageArchetype("backyard", { timeOfDay: "day" });
const scene = new THREE.Scene();
scene.background = new THREE.Color(st.skyHex);
scene.add(st.group);

scene.add(new THREE.HemisphereLight(0xeef6ff, 0xa89274, 1.32));
const sun = new THREE.DirectionalLight(0xfff5e0, 2.0);
sun.position.set(6.5, 12.0, 8.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 36;
sun.shadow.camera.left = -8.5;
sun.shadow.camera.right = 8.5;
sun.shadow.camera.top = 8.5;
sun.shadow.camera.bottom = -8.5;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xd6ebff, 0.45);
fill.position.set(-6, 4, 5);
scene.add(fill);

const GY = st.groundY;

// Helper for crisp ink-outlined toon mesh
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

// =========================================================
// Flatten Whisper word list + smart Indonesian beat anchors
// =========================================================
const ALL_WORDS = [];
for (const cue of captionCues) {
  if (Array.isArray(cue.words) && cue.words.length && typeof cue.words[0] === "object") {
    for (const w of cue.words) {
      ALL_WORDS.push({
        text: String(w.word || w.text || "").trim(),
        start: Number(w.start ?? cue.start),
        end: Number(w.end ?? cue.end),
      });
    }
  } else {
    const toks = String(cue.text || "").split(/\s+/).filter(Boolean);
    const dt = (Number(cue.end) - Number(cue.start)) / Math.max(1, toks.length);
    toks.forEach((tk, i) => {
      ALL_WORDS.push({ text: tk, start: cue.start + i * dt, end: cue.start + (i + 1) * dt });
    });
  }
}

function findWordTime(keywords, fallbackSec, afterSec = 0) {
  const kws = keywords.map((k) => k.toLowerCase());
  for (const w of ALL_WORDS) {
    if (w.start < afterSec) continue;
    const clean = w.text.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (kws.some((k) => clean.startsWith(k))) return w.start;
  }
  return fallbackSec;
}

// Build exact 11-beat timeline anchored to actual spoken words in drum_pemanggang.wav!
const T_OPEN   = 0.0;
const T_HINGE  = findWordTime(["tapi", "diangkat", "engsel"], duration * 0.105, 6.0);
const T_LEGS   = findWordTime(["begitu", "arang", "panas", "rumputmu"], duration * 0.19, T_HINGE + 4.0);
const T_HANDLE = findWordTime(["lima", "menit", "melepuh"], duration * 0.275, T_LEGS + 4.0);
const T_ASH    = findWordTime(["lalu", "tercekik", "abunya"], duration * 0.365, T_HANDLE + 4.0);
const T_VENT   = findWordTime(["saat", "dirapatkan", "udara", "ventilasi"], duration * 0.475, T_ASH + 4.0);
const T_GRATE  = findWordTime(["steik", "bara", "gosong", "penyangga"], duration * 0.575, T_VENT + 4.0);
const T_WHEEL  = findWordTime(["sekarang", "berat", "teman", "poros"], duration * 0.665, T_GRATE + 4.0);
const T_SHELF  = findWordTime(["setiap", "kerepotan", "piring", "papan"], duration * 0.745, T_WHEEL + 4.0);
const T_THERM  = findWordTime(["terakhir", "iga", "mengebor", "pengukur"], duration * 0.815, T_SHELF + 4.0);
const T_WARN   = findWordTime(["peringatan", "jangan", "galvanis", "kimia"], duration * 0.935, T_THERM + 5.0);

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

// Build 1-2 word codebruh caption chunks from Whisper words
const CAP_CHUNKS = [];
for (let i = 0; i < ALL_WORDS.length; i += 2) {
  const a = ALL_WORDS[i];
  const b = ALL_WORDS[i + 1];
  const text = (b ? `${a.text} ${b.text}` : a.text).replace(/[,.;:]+$/g, "").trim();
  if (!text) continue;
  CAP_CHUNKS.push({
    start: a.start,
    end: b ? b.end : a.end,
    text,
  });
}

// =========================================================
// Backyard Props (Picnic table, string lights, cooler — matching sheet 15!)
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
picnic.position.set(-4.2, GY, -2.8);
picnic.rotation.y = 0.42;
scene.add(picnic);

// Cute teal cooler box behind grill
const cooler = toonMesh(new THREE.BoxGeometry(1.05, 0.72, 0.68), 0x3b8c9a, { thickness: 0.028 });
const coolerLid = toonMesh(new THREE.BoxGeometry(1.1, 0.14, 0.72), 0xf4f0e6, { thickness: 0.025 });
coolerLid.position.y = 0.42;
cooler.add(coolerLid);
cooler.position.set(-2.35, GY + 0.36, -3.55);
scene.add(cooler);

// Scorched brown grass decal under drum
const scorch = new THREE.Mesh(
  new THREE.CircleGeometry(1.55, 22),
  createToonMaterial({ color: 0x6b4b2f, bands: 2, doubleSide: true })
);
scorch.rotation.x = -Math.PI / 2;
scorch.scale.set(1.3, 0.85, 1);
scorch.position.set(0.3, GY + 0.014, 0.0);
scorch.visible = false;
scene.add(scorch);

// Human character (matching sheet 15 red-orange tee, jeans, brown side-part hair)
const human = createHumanRig({ variant: "adult", outfit: "tee", shirtColor: 0xd9452b });
human.scale.setScalar(1.24);
human.position.set(-1.95, 0, -0.35);
human.rotation.y = 0.68;
alignToY(human, GY);
scene.add(human);

const humanShadow = createContactShadowDecal({ radiusX: 0.55, radiusZ: 0.42, opacity: 0.34, y: GY + 0.016 });
humanShadow.position.set(human.position.x, GY + 0.016, human.position.z);
scene.add(humanShadow);

// =========================================================
// Progressive 55-Gallon Drum Grill Assembly
// =========================================================
const grillRoot = new THREE.Group();
grillRoot.position.set(0.45, GY, 0.0);
scene.add(grillRoot);

const grillShadow = createContactShadowDecal({ radiusX: 1.55, radiusZ: 0.85, opacity: 0.34, y: 0.018 });
grillRoot.add(grillShadow);

// Body container (moves up when legs weld on!)
const drumBody = new THREE.Group();
grillRoot.add(drumBody);

const DRUM_R = 0.64;
const DRUM_LEN = 2.05;
const STEEL_RAW = 0x5b7ea1;
const STEEL_BLACK = 0x2c333b;

// Bottom half drum shell (open UPWARD: theta [π, 2π] rotated Z +90° puts y' <= 0!)
const bottomMat = createToonMaterial({ color: STEEL_BLACK, bands: 2, doubleSide: true });
const bottomGeo = new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_LEN, 28, 1, true, Math.PI, Math.PI);
bottomGeo.rotateZ(Math.PI / 2);
const bottomShell = new THREE.Mesh(bottomGeo, bottomMat);
bottomShell.castShadow = true;
bottomShell.receiveShadow = true;
addInkOutline(bottomShell, { hull: true, thickness: 0.022, color: INK, castShadow: true });
drumBody.add(bottomShell);

// Half-disc end caps (left & right — bottom half y <= 0!)
for (const side of [-1, 1]) {
  const cap = new THREE.Mesh(new THREE.CircleGeometry(DRUM_R, 24, Math.PI, Math.PI), bottomMat);
  cap.position.x = side * (DRUM_LEN / 2);
  cap.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
  drumBody.add(cap);
}

// Rolling structural drum ribs around bottom (y <= 0!)
const ribMat = createToonMaterial({ color: 0x3b434d, bands: 2 });
for (const rx of [-0.52, 0.0, 0.52]) {
  const ribGeo = new THREE.TorusGeometry(DRUM_R + 0.015, 0.028, 8, 28, Math.PI);
  ribGeo.rotateY(Math.PI / 2);
  ribGeo.rotateX(Math.PI);
  const rib = new THREE.Mesh(ribGeo, ribMat);
  rib.position.x = rx;
  drumBody.add(rib);
}

// Top half drum LID on rear hinge pivot (at y = 0, z = -DRUM_R!)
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

// Wooden Handle (Beat 4) on front rim of lid
const handleGroup = new THREE.Group();
const hBar = toonMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.88, 12), 0xc89968, { thickness: 0.04 });
hBar.rotation.z = Math.PI / 2;
hBar.position.set(0, 0.14, 0.16);
for (const bx of [-0.34, 0.34]) {
  const br = toonMesh(new THREE.BoxGeometry(0.06, 0.16, 0.18), 0x8e99a6, { thickness: 0.04 });
  br.position.set(bx, 0.07, 0.08);
  handleGroup.add(br);
}
handleGroup.add(hBar);
handleGroup.position.set(0, 0.02, DRUM_R * 2 - 0.04);
handleGroup.visible = false;
lidPivot.add(handleGroup);

// Twin rear Hinge Plates (Beat 2)
const hingesGroup = new THREE.Group();
for (const hx of [-0.58, 0.58]) {
  const hp = toonMesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), 0xa8b3bf, { thickness: 0.04 });
  hp.position.set(hx, 0, -DRUM_R - 0.03);
  hingesGroup.add(hp);
}
hingesGroup.visible = false;
drumBody.add(hingesGroup);

// 4 Tubular Steel Legs (Beat 3)
const legsGroup = new THREE.Group();
const legHeight = 1.48;
for (const [lx, lz, rx, rz] of [
  [-0.78, -0.44, -0.1, 0.08],
  [0.78, -0.44, -0.1, -0.08],
  [-0.78, 0.44, 0.1, 0.08],
  [0.78, 0.44, 0.1, -0.08],
]) {
  const leg = toonMesh(new THREE.CylinderGeometry(0.055, 0.052, legHeight, 10), 0x5c6670, { thickness: 0.04 });
  leg.position.set(lx, legHeight / 2, lz);
  leg.rotation.set(rx, 0, rz);
  legsGroup.add(leg);
}
legsGroup.visible = false;
grillRoot.add(legsGroup);

// Glowing Charcoal Bed & Ash Layer inside bottom drum
const coalsGroup = new THREE.Group();
for (let i = 0; i < 24; i++) {
  const cx = -0.78 + (i % 8) * 0.22;
  const cz = -0.26 + Math.floor(i / 8) * 0.24;
  const c = toonMesh(new THREE.DodecahedronGeometry(0.095 + (i % 3) * 0.02, 0), i % 3 === 0 ? 0xf27d1a : 0xd94b1e, { thickness: 0.035, castShadow: false });
  c.position.set(cx, -0.22 + (i % 2) * 0.04, cz);
  coalsGroup.add(c);
}
coalsGroup.visible = false;
drumBody.add(coalsGroup);

// Hanging Metal Ash Catcher Can/Bucket (Beat 5)
const ashBucket = new THREE.Group();
const can = toonMesh(new THREE.CylinderGeometry(0.28, 0.22, 0.46, 14), 0xaeb6bf, { thickness: 0.032 });
ashBucket.add(can);
for (const bx of [-0.26, 0.26]) {
  const strap = toonMesh(new THREE.BoxGeometry(0.04, 0.34, 0.04), 0x6f7882, { thickness: 0.04 });
  strap.position.set(bx, 0.32, 0);
  ashBucket.add(strap);
}
ashBucket.position.set(0, -DRUM_R - 0.34, 0);
ashBucket.visible = false;
drumBody.add(ashBucket);

// Dual Rotating Damper Vents (Beat 6)
function makeDamperVent(radius = 0.2) {
  const vg = new THREE.Group();
  const base = toonMesh(new THREE.CylinderGeometry(radius, radius, 0.04, 18), 0x1b1e23, { thickness: 0.03, castShadow: false });
  base.rotation.x = Math.PI / 2;
  const disc = new THREE.Group();
  const ring = toonMesh(new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, 0.055, 18), 0xb8c1cb, { thickness: 0.03, castShadow: false });
  ring.rotation.x = Math.PI / 2;
  disc.add(ring);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.44, radius * 0.16, 0.08), new THREE.MeshBasicMaterial({ color: 0x1b1e23 }));
    slot.position.set(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0.01);
    slot.rotation.z = a;
    disc.add(slot);
  }
  vg.add(base, disc);
  vg.userData.disc = disc;
  return vg;
}
const bottomVent = makeDamperVent(0.18);
bottomVent.position.set(DRUM_LEN / 2 + 0.025, -0.22, 0.15);
bottomVent.rotation.y = Math.PI / 2;
bottomVent.visible = false;
drumBody.add(bottomVent);

const topVent = makeDamperVent(0.18);
topVent.position.set(0.56, 0.56, DRUM_R + 0.24);
topVent.rotation.x = -0.65;
topVent.visible = false;
lidPivot.add(topVent);

// Airflow Arrows (Beat 6)
const airInArrow = createForceArrow3D({ from: [2.1, 0.8, 0.15], to: [1.1, 1.35, 0.15], color: 0x4ba0d4, shaftRadius: 0.06 });
const airOutArrow = createCurvedArrow3D({ radius: 0.52, arcAngle: Math.PI * 1.1, direction: "ccw", color: 0xe87b35, tube: 0.048 });
airOutArrow.position.set(0.56, 2.55, -0.15);
airInArrow.visible = false;
airOutArrow.visible = false;
grillRoot.add(airInArrow, airOutArrow);

// Cooking Grate Bars (Beat 7)
const grateGroup = new THREE.Group();
for (let i = -5; i <= 5; i++) {
  const rod = toonMesh(new THREE.CylinderGeometry(0.018, 0.018, DRUM_LEN - 0.12, 8), 0xcfd6de, { thickness: 0.05, castShadow: false });
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 0.04, i * 0.1);
  grateGroup.add(rod);
}
grateGroup.visible = false;
drumBody.add(grateGroup);

// Steaks (bouncing hero steak + grilled steaks on grate!)
function makeSteak(color = 0x9c4034) {
  const s = new THREE.Group();
  const meat = toonMesh(new THREE.CylinderGeometry(0.22, 0.24, 0.09, 12), color, { thickness: 0.035 });
  meat.scale.set(1.25, 1, 0.78);
  const bone = toonMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8), 0xf4eee2, { thickness: 0.04, castShadow: false });
  bone.position.set(-0.08, 0.01, 0);
  s.add(meat, bone);
  return s;
}
const heroSteak = makeSteak(0xa84234);
heroSteak.visible = false;
grillRoot.add(heroSteak);

const grateSteaks = new THREE.Group();
for (const [sx, sz] of [[-0.45, 0.05], [0.18, -0.04], [0.62, 0.08]]) {
  const sk = makeSteak(0x7d3a24);
  sk.scale.setScalar(0.82);
  sk.position.set(sx, 0.11, sz);
  grateSteaks.add(sk);
}
grateSteaks.visible = false;
drumBody.add(grateSteaks);

// Wheels + Axle on right pair of legs (Beat 8) — each wheel rotates cleanly on its OWN hub!
const wheelsGroup = new THREE.Group();
const wheelSpinners = [];
const axle = toonMesh(new THREE.CylinderGeometry(0.042, 0.042, 1.15, 10), 0x8e99a6, { thickness: 0.035 });
axle.rotation.x = Math.PI / 2;
axle.position.set(0.86, 0.34, 0);
wheelsGroup.add(axle);
for (const wz of [-0.58, 0.58]) {
  const wPivot = new THREE.Group();
  wPivot.position.set(0.86, 0.34, wz);
  const tire = toonMesh(new THREE.TorusGeometry(0.28, 0.085, 10, 22), 0x262a2e, { thickness: 0.03 });
  const hub = toonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 14), 0xcc3e2b, { thickness: 0.03 });
  hub.rotation.x = Math.PI / 2;
  const spoke = toonMesh(new THREE.BoxGeometry(0.26, 0.04, 0.1), 0x262a2e, { thickness: 0.03, castShadow: false });
  wPivot.add(tire, hub, spoke);
  wheelsGroup.add(wPivot);
  wheelSpinners.push(wPivot);
}
wheelsGroup.visible = false;
grillRoot.add(wheelsGroup);

// Front Wooden Shelf + Blue Plate with Steak (Beat 9)
const shelfGroup = new THREE.Group();
const shelfBoard = toonMesh(new THREE.BoxGeometry(1.72, 0.09, 0.62), 0xffffff, { map: woodTex, thickness: 0.025 });
shelfGroup.add(shelfBoard);
const plate = toonMesh(new THREE.CylinderGeometry(0.24, 0.2, 0.045, 18), 0x3b76b8, { thickness: 0.035, castShadow: false });
plate.position.set(-0.36, 0.065, 0.04);
const pSteak = makeSteak(0x7d3a24);
pSteak.scale.setScalar(0.68);
pSteak.position.set(-0.36, 0.11, 0.04);
shelfGroup.add(plate, pSteak);
shelfGroup.position.set(0, -0.04, DRUM_R + 0.35);
shelfGroup.visible = false;
drumBody.add(shelfGroup);

// Lid Thermometer Probe Stub (Beat 10)
const thermProbe = new THREE.Group();
const bezel = toonMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 20), 0xd2d8e0, { thickness: 0.035 });
bezel.rotation.x = Math.PI / 2;
thermProbe.add(bezel);
thermProbe.position.set(-0.22, 0.45, DRUM_R + 0.39);
thermProbe.rotation.x = -0.58;
thermProbe.visible = false;
lidPivot.add(thermProbe);

// Warning Toxic Chemical Drum (Beat 11)
function makeHazardLabelTexture() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#e0b628";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#1a1918";
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.fillStyle = "#1a1918";
  ctx.font = "800 54px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("⚠", 128, 112);
  ctx.font = "800 34px Inter, sans-serif";
  ctx.fillText("KIMIA", 128, 168);
  ctx.fillText("RACUN", 128, 210);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const hazardDrum = toonMesh(
  new THREE.CylinderGeometry(0.62, 0.62, 1.55, 22),
  0xffffff,
  { map: makeHazardLabelTexture(), thickness: 0.028 }
);
hazardDrum.position.set(0.45, GY + 0.78, 0.1);
hazardDrum.visible = false;
scene.add(hazardDrum);

// Deterministic Particles
const smoke = createParticleEmitter("smoke_puff", { seed: 11, count: 14, size: 0.24, rise: 2.3, spread: 0.65, lifetime: 1.8 });
smoke.position.set(0.45, GY + 2.0, 0.0);
smoke.visible = false;
scene.add(smoke);

const toxicSmoke = createParticleEmitter("dark_smoke", { color: 0x6ca848, seed: 77, count: 14, size: 0.26, rise: 2.5, spread: 0.75, lifetime: 1.8 });
toxicSmoke.position.set(0.45, GY + 1.5, 0.1);
toxicSmoke.visible = false;
scene.add(toxicSmoke);

const sparks = createParticleEmitter("weld_sparks", { seed: 99, count: 22, size: 0.065, spread: 0.85, rise: -0.9, lifetime: 0.6 });
sparks.position.set(0.45, GY + 1.35, 0.25);
sparks.visible = false;
scene.add(sparks);

// =========================================================
// HUD & Thermometer Overlay Helpers
// =========================================================
function popCallout(text, ageSec) {
  if (!text) { calloutEl.style.display = "none"; return; }
  const sp = Math.min(1, Math.max(0, ageSec / 0.24));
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
  const twist = (value01 - 0.5) * 1.1;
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

// =========================================================
// Master Deterministic Render Frame Function
// =========================================================
window.__renderAt = function (timeSec) {
  const t = Math.max(0, Math.min(duration, timeSec));

  // Find active beat
  const beatIdx = Math.max(0, BEATS.findIndex((b) => t >= b.t0 && t < b.t1));
  const beat = BEATS[beatIdx] || BEATS[BEATS.length - 1];
  const bt = t - beat.t0;
  const bdur = Math.max(0.5, beat.t1 - beat.t0);
  const u = Math.max(0, Math.min(1, bt / bdur));

  // Active 1-2 word Whisper caption
  const cue = CAP_CHUNKS.find((c) => t >= c.start && t <= c.end);
  captionsEl.textContent = cue ? cue.text : "";

  // Reset transient visibility
  gaugeCanvas.style.display = "none";
  badgeEl.style.display = "none";
  heroSteak.visible = false;
  sparks.visible = false;
  smoke.visible = false;
  toxicSmoke.visible = false;
  airInArrow.visible = false;
  airOutArrow.visible = false;
  hazardDrum.visible = false;
  grillRoot.visible = true;

  // Progressive build flags
  const hasHinges = t >= T_HINGE;
  const hasLegs   = t >= T_LEGS;
  const hasHandle = t >= T_HANDLE;
  const hasAsh    = t >= T_ASH;
  const hasVent   = t >= T_VENT;
  const hasGrate  = t >= T_GRATE;
  const hasWheel  = t >= T_WHEEL;
  const hasShelf  = t >= T_SHELF;
  const hasTherm  = t >= T_THERM;

  hingesGroup.visible = hasHinges;
  legsGroup.visible = hasLegs;
  handleGroup.visible = hasHandle;
  ashBucket.visible = hasAsh;
  bottomVent.visible = hasVent;
  topVent.visible = hasVent;
  grateGroup.visible = hasGrate;
  grateSteaks.visible = hasGrate;
  wheelsGroup.visible = hasWheel;
  shelfGroup.visible = hasShelf;
  thermProbe.visible = hasTherm;
  coalsGroup.visible = t >= T_LEGS;
  scorch.visible = t >= T_LEGS;

  // Drum height lifts smoothly onto legs at Beat 3!
  const legLift = hasLegs ? (beat.id === "legs" ? Math.min(1, bt / 1.2) : 1) : 0;
  drumBody.position.y = DRUM_R + legLift * legHeight;

  // Steel color transitions from raw blue-steel to matte black paint in Beat 1!
  const paintMix = beat.id === "cut" ? Math.min(1, t / 2.2) : 1;
  const drumColor = new THREE.Color(STEEL_RAW).lerp(new THREE.Color(STEEL_BLACK), paintMix);
  bottomMat.color.copy(drumColor);
  lidMat.color.copy(drumColor);

  // Lid motion & default human pose
  let lidAngle = -1.65;
  setHumanPose(human, "idle", t);
  let camPos = [4.0, 4.6, 10.6];
  let camLook = [0.1, GY + 1.65, 0.0];
  let camFov = 40;

  switch (beat.id) {
    case "cut": {
      if (u < 0.55) {
        lidAngle = 0; // closed drum!
        heroSteak.visible = u > 0.25;
        const bu = Math.max(0, (u - 0.25) / 0.3);
        heroSteak.position.set(0.45, DRUM_R + 0.15 + Math.abs(Math.sin(bu * Math.PI * 3)) * 1.15, 0.1);
        heroSteak.rotation.z = bu * 4.5;
        if (u > 0.32) renderBadgeElement(badgeEl, "red_x", { xPercent: 56, yPercent: 35, ageSec: bt - 0.3 });
      } else {
        // Sardine-can slice reveal!
        lidAngle = -Math.min(1, (u - 0.55) / 0.25) * 1.48;
        setHumanPose(human, "point", t);
      }
      camPos = [3.8 - u * 1.4, 4.3, 10.4 - u * 1.2];
      camLook = [-0.05, GY + 1.25, 0.0];
      break;
    }
    case "hinge": {
      lidAngle = u < 0.45 ? -1.48 - Math.sin(u * Math.PI * 4) * 0.22 : -1.62;
      setHumanPose(human, "point", t);
      camPos = [4.8, 3.8, 9.2];
      camLook = [0.35, GY + 1.1, -0.35];
      break;
    }
    case "legs": {
      lidAngle = -1.62;
      sparks.visible = u > 0.15 && u < 0.8;
      sparks.userData.update(bt);
      smoke.visible = true;
      smoke.userData.update(t);
      setHumanPose(human, "weld", t);
      camPos = [4.2, 3.9, 10.8];
      camLook = [0.25, GY + 1.4, 0];
      break;
    }
    case "handle": {
      lidAngle = -0.35 - Math.sin(u * Math.PI) * 0.6;
      const heatGlow = u < 0.55 ? 0.55 + 0.45 * Math.sin(bt * 9) : 0;
      lidMat.color.lerp(new THREE.Color(0xc93b24), heatGlow * 0.65);
      if (u < 0.55) {
        setHumanPose(human, "panic_hands_on_head", t);
        renderBadgeElement(badgeEl, "alert", { xPercent: 62, yPercent: 34, ageSec: bt });
      } else {
        setHumanPose(human, "point", t);
      }
      camPos = [2.6, 3.6, 8.6];
      camLook = [0.4, GY + 1.9, 0.3];
      break;
    }
    case "ash": {
      lidAngle = -1.6;
      smoke.visible = true;
      smoke.userData.update(t);
      camPos = [3.8, 2.2, 8.8];
      camLook = [0.45, GY + 1.15, 0.0];
      break;
    }
    case "vent": {
      lidAngle = -0.05; // lid closed while explaining 2 vents!
      const rot = bt * 1.4;
      bottomVent.userData.disc.rotation.z = rot;
      topVent.userData.disc.rotation.z = -rot;
      airInArrow.visible = true;
      airOutArrow.visible = true;
      airOutArrow.userData.update(t, 1.8);
      smoke.visible = true;
      smoke.userData.update(t);
      camPos = [4.8, 3.8, 9.8];
      camLook = [0.55, GY + 1.85, 0.0];
      break;
    }
    case "grate": {
      lidAngle = -1.68;
      smoke.visible = true;
      smoke.userData.update(t);
      sparks.visible = u < 0.4;
      sparks.userData.update(bt);
      camPos = [3.0, 5.2, 8.8];
      camLook = [0.45, GY + 1.95, 0.0];
      break;
    }
    case "wheel": {
      lidAngle = -1.5;
      grillRoot.position.x = 0.45 + Math.sin(u * Math.PI) * 0.45;
      for (const wp of wheelSpinners) wp.rotation.z = -Math.sin(u * Math.PI) * 2.2;
      renderBadgeElement(badgeEl, "counter", { label: "×3", xPercent: 74, yPercent: 30, ageSec: bt });
      setHumanPose(human, "walk", t);
      camPos = [4.8, 3.2, 10.6];
      camLook = [0.6, GY + 1.35, 0.0];
      break;
    }
    case "shelf": {
      lidAngle = -1.62;
      smoke.visible = true;
      smoke.userData.update(t);
      setHumanPose(human, "point", t);
      camPos = [2.8, 4.1, 9.4];
      camLook = [0.25, GY + 1.7, 0.35];
      break;
    }
    case "therm": {
      lidAngle = 0; // lid closed while roasting ribs!
      smoke.visible = true;
      smoke.userData.update(t);
      if (u < 0.25) {
        renderBadgeElement(badgeEl, "question", { xPercent: 52, yPercent: 32, ageSec: bt });
      } else {
        const tempVal = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(bt * 1.6));
        drawThermometerOverlay(tempVal);
        airInArrow.visible = true;
      }
      setHumanPose(human, "point", t);
      camPos = [3.2, 4.3, 9.6];
      camLook = [0.35, GY + 2.0, 0.1];
      break;
    }
    case "warn": {
      grillRoot.visible = false;
      hazardDrum.visible = true;
      toxicSmoke.visible = true;
      toxicSmoke.userData.update(t);
      setHumanPose(human, "panic_hands_on_head", t);
      renderBadgeElement(badgeEl, "red_x", { xPercent: 56, yPercent: 36, ageSec: bt });
      camPos = [3.2, 3.8, 9.8];
      camLook = [0.1, GY + 1.15, 0.0];
      break;
    }
  }

  if (beat.id !== "wheel") grillRoot.position.x = 0.45;
  lidPivot.rotation.x = lidAngle;

  // Smooth gentle living camera drift so frame never feels frozen
  const driftX = Math.sin(t * 0.55) * 0.22;
  const driftY = Math.cos(t * 0.42) * 0.12;
  const camState = evaluateCameraRig(
    {
      keyframes: [
        { t: 0.0, pos: [camPos[0] + driftX, camPos[1] + driftY, camPos[2]], lookAt: camLook, fov: camFov, ease: "linear" },
      ],
    },
    0,
    1.0,
    { dist: 10, centerY: 1.5, baseFov: camFov }
  );
  applyCam(camState);
  popCallout(beat.callout, bt);
  renderer.render(scene, camera);
};

window.__renderAt(0);
window.__kitReady = true;
