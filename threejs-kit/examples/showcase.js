import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
import {
  createPaverTexture,
  createWoodPlankTexture,
  createPropBlurTexture,
  createContactShadowDecal,
} from "../shaders/procedural-textures.js";
import { buildStageArchetype } from "../stages/stage-factory.js";
import { createHumanRig, setHumanPose } from "../rigs/human-rig.js";
import { createAnimalRig } from "../rigs/animal-rig.js";
import { createAlienRig } from "../rigs/alien-rig.js";
import { createCutawayController } from "../rigs/mechanical-cutaway.js";
import { createCurvedArrow3D, createBeamCone } from "../vfx/arrows-and-cones.js";
import { createParticleEmitter } from "../vfx/toon-particles.js";
import { renderBadgeElement } from "../overlays/explainer-hud.js";
import { evaluateCameraRig } from "../camera-rig.js";

/**
 * 3-Beat End-to-End Showcase (Upgraded Look-Dev Pass):
 * - Warm sunlit PCFSoftShadowMap + ACESFilmicToneMapping + dark warm umber ink outlines
 * - Procedural CanvasTextures on every large surface (>10% viewport)
 * - Soft radial contact shadows grounding every hero character & machine
 * - Full 9:16 horizontal framing so zero hero limbs, tails, or rotors ever crop!
 */

const bootstrap = window.__KIT_BOOTSTRAP || {};
const spec = bootstrap.spec || { width: 540, height: 960, fps: 60, fps_str: "60", duration: 6.0 };

const calloutEl = document.getElementById("callout");
const badgeEl = document.getElementById("badge");
const captionsEl = document.getElementById("captions");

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
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(40, spec.width / spec.height, 0.1, 160);

function makeWarmScene(skyHex, shadowSpan = 7.5, hemiIntensity = 1.26) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(skyHex);
  s.add(new THREE.HemisphereLight(0xeef6ff, 0xa89274, hemiIntensity));

  const sun = new THREE.DirectionalLight(0xfff5e0, 2.05);
  sun.position.set(6.5, 11.5, 7.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 36;
  sun.shadow.camera.left = -shadowSpan;
  sun.shadow.camera.right = shadowSpan;
  sun.shadow.camera.top = shadowSpan;
  sun.shadow.camera.bottom = -shadowSpan;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  s.add(sun);

  const fill = new THREE.DirectionalLight(0xcfe4fa, 0.42);
  fill.position.set(-7, 4, 5);
  s.add(fill);
  return s;
}

function alignToY(obj, targetY) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (isFinite(box.min.y)) obj.position.y += targetY - box.min.y;
}

function makeAtmHeaderTexture() {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 160;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#1f3a5f";
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = "#7ea8d4";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, cv.width - 20, cv.height - 20);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "800 96px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ATM", cv.width / 2, cv.height / 2 + 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================
// BEAT 1: Backyard + Paver Patio + Human (flannel) + Tiger
// =========================================================
const st1 = buildStageArchetype("backyard", { timeOfDay: "day" });
const scene1 = makeWarmScene(st1.skyHex, 8.5);
scene1.add(st1.group);

const paverTex = createPaverTexture({ repeatX: 2.5, repeatY: 4 });
const patioTopY = st1.groundY + 0.08;
const patio = new THREE.Mesh(
  new THREE.BoxGeometry(7.2, 0.14, 13.5),
  createToonMaterial({ color: 0xffffff, map: paverTex })
);
patio.receiveShadow = true;
addInkOutline(patio, { hull: false, creases: true, thickness: 0.01, castShadow: false });
patio.position.set(0, patioTopY - 0.07, 1.0);
scene1.add(patio);

const human = createHumanRig({ variant: "adult", outfit: "flannel" });
human.scale.setScalar(1.22);
human.position.set(-1.35, 0, -0.35);
human.rotation.y = 0.45;
alignToY(human, patioTopY);
scene1.add(human);

const humanShadow = createContactShadowDecal({ radiusX: 0.56, radiusZ: 0.42, opacity: 0.34, y: patioTopY + 0.012 });
humanShadow.position.x = human.position.x;
humanShadow.position.z = human.position.z;
scene1.add(humanShadow);

const tiger = createAnimalRig("tiger");
tiger.position.set(0.9, 0, 0.3);
tiger.rotation.y = -0.82;
alignToY(tiger, patioTopY);
scene1.add(tiger);

const tigerShadow = createContactShadowDecal({ radiusX: 1.25, radiusZ: 0.72, opacity: 0.36, y: patioTopY + 0.012 });
tigerShadow.position.x = tiger.position.x;
tigerShadow.position.z = tiger.position.z;
tigerShadow.rotation.z = -0.5;
scene1.add(tigerShadow);

// =========================================================
// BEAT 2: Workbench + RC Controller + Drone + Spinning Props + Torque Arrows
// =========================================================
const st2 = buildStageArchetype("workbench_pegboard", { timeOfDay: "day" });
const scene2 = makeWarmScene(st2.skyHex, 6.5);
scene2.add(st2.group);

// Small RC transmitter prop on upper-left of workbench (matching codebruh Drone reference!)
const rc = new THREE.Group();
const rcBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.78), createToonMaterial({ color: 0x3b424c }));
addInkOutline(rcBody, { hull: true, thickness: 0.03, castShadow: true });
rc.add(rcBody);
for (const sx of [-0.32, 0.32]) {
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 8), createToonMaterial({ color: 0xc2cbd4 }));
  addInkOutline(stick, { hull: true, thickness: 0.05, castShadow: false });
  stick.position.set(sx, 0.26, 0);
  rc.add(stick);
}
rc.position.set(-2.25, st2.groundY + 0.2, -2.5);
rc.rotation.y = 0.42;
scene2.add(rc);

// Drone with plywood frame arms, tapered 2-blade propellers & radial blur discs
const drone = new THREE.Group();
const hubTex = createWoodPlankTexture({ base: "#c89b66", seam: "#6b4b2b", planks: 2, repeatX: 1, repeatY: 1, seed: 33 });
const plate = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.14, 1.55), createToonMaterial({ color: 0xffffff, map: hubTex }));
addInkOutline(plate, { hull: true, thickness: 0.025, castShadow: true });
drone.add(plate);

const fc = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.76), createToonMaterial({ color: 0x334155 }));
addInkOutline(fc, { hull: true, thickness: 0.03, castShadow: true });
fc.position.y = 0.16;
drone.add(fc);

const battery = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.78), createToonMaterial({ color: 0x3b648f }));
addInkOutline(battery, { hull: true, thickness: 0.03, castShadow: true });
battery.position.y = -0.18;
drone.add(battery);

const blurTex = createPropBlurTexture({ color: "#e5ecf4" });
const props = [];
const arrows = [];
const armOffsets = [
  [-1.25, -1.25, "ccw", 0x4ba0d4],
  [1.25, -1.25, "cw", 0xe0823a],
  [-1.25, 1.25, "cw", 0xe0823a],
  [1.25, 1.25, "ccw", 0x4ba0d4],
];
for (const [ax, az, dir, aCol] of armOffsets) {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 1.78), createToonMaterial({ color: 0xffffff, map: hubTex }));
  addInkOutline(arm, { hull: true, thickness: 0.028, castShadow: true });
  arm.position.set(ax * 0.5, 0.02, az * 0.5);
  arm.rotation.y = Math.atan2(ax, az);
  drone.add(arm);

  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.34, 14), createToonMaterial({ color: 0x8e99a6 }));
  addInkOutline(motor, { hull: true, thickness: 0.035, castShadow: true });
  motor.position.set(ax, 0.16, az);
  drone.add(motor);

  const propGroup = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.13), createToonMaterial({ color: 0xd97834 }));
  addInkOutline(blade, { hull: true, thickness: 0.04, castShadow: true });
  const spinner = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 10), createToonMaterial({ color: 0x434b54 }));
  spinner.position.y = 0.05;
  propGroup.add(blade, spinner);
  propGroup.position.set(ax, 0.36, az);
  drone.add(propGroup);
  props.push({ propGroup, dir });

  // Translucent radial motion blur disc
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 28),
    new THREE.MeshBasicMaterial({ map: blurTex, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(ax, 0.355, az);
  drone.add(disc);

  const arr = createCurvedArrow3D({ radius: 0.78, arcAngle: Math.PI * 1.1, direction: dir, color: aCol, tube: 0.05 });
  arr.position.set(ax, 0.56, az);
  drone.add(arr);
  arrows.push({ arr, dir });
}
drone.position.set(0, st2.groundY + 0.92, -0.35);
scene2.add(drone);

const droneShadow = createContactShadowDecal({ radiusX: 1.85, radiusZ: 1.65, opacity: 0.28, y: st2.groundY + 0.092 });
droneShadow.position.set(0, st2.groundY + 0.092, -0.35);
scene2.add(droneShadow);

// =========================================================
// BEAT 3: Urban Street + Recognizable X-Ray ATM + Alien + Soft Scan Cone + Constrained Sparks
// =========================================================
const st3 = buildStageArchetype("urban_street", { timeOfDay: "day" });
const scene3 = makeWarmScene(st3.skyHex, 7.5);
scene3.add(st3.group);

const atm = new THREE.Group();

// Solid navy base & back wall so ATM reads unmistakably even in X-Ray mode
const atmBase = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.24, 1.56), createToonMaterial({ color: 0x263547 }));
addInkOutline(atmBase, { hull: true, thickness: 0.02, castShadow: true });
atmBase.position.y = 0.12;
atm.add(atmBase);

const atmBack = new THREE.Mesh(new THREE.BoxGeometry(1.96, 2.86, 0.16), createToonMaterial({ color: 0x2c4b6e }));
addInkOutline(atmBack, { creases: true, thickness: 0.015, castShadow: true });
atmBack.position.set(0, 1.62, -0.68);
atm.add(atmBack);

// Left solid fascia with screen, keypad, card reader, cash slot
const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.86, 1.48), createToonMaterial({ color: 0x3b648f }));
addInkOutline(fascia, { creases: true, thickness: 0.015, castShadow: true });
fascia.position.set(-0.56, 1.62, 0.02);
atm.add(fascia);

// Dark-navy "ATM" header signage (high contrast against yellow X-RAY CUTAWAY! callout)
const header = new THREE.Mesh(
  new THREE.BoxGeometry(2.08, 0.62, 1.6),
  [
    createToonMaterial({ color: 0x1f3a5f }),
    createToonMaterial({ color: 0x1f3a5f }),
    createToonMaterial({ color: 0x1f3a5f }),
    createToonMaterial({ color: 0x1f3a5f }),
    createToonMaterial({ color: 0xffffff, map: makeAtmHeaderTexture() }),
    createToonMaterial({ color: 0x1f3a5f }),
  ]
);
addInkOutline(header, { hull: true, thickness: 0.018, castShadow: true });
header.position.y = 3.36;
atm.add(header);

// Recessed glowing cyan LCD screen + bezel + keypad + card slot + dispenser lip
const screen = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.48, 0.06), createToonMaterial({ color: 0x8fd3e8, bands: 2 }));
addInkOutline(screen, { creases: true, thickness: 0.02, castShadow: false });
screen.position.set(-0.56, 2.38, 0.77);
const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.08), createToonMaterial({ color: 0xd0d7df, bands: 2 }));
addInkOutline(keypad, { creases: true, thickness: 0.02, castShadow: false });
keypad.position.set(-0.56, 1.82, 0.78);
const slot = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.08), createToonMaterial({ color: 0x1b2430, bands: 2 }));
slot.position.set(-0.56, 1.44, 0.78);
atm.add(screen, keypad, slot);

// X-Ray translucent right shell covering internal cassette racks
const shell = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.86, 1.48), createToonMaterial({ color: 0x457aa8 }));
shell.name = "atm_shell";
addInkOutline(shell, { hull: false, creases: true, color: 0x7fd4e8, thickness: 0.018, castShadow: false });
shell.position.set(0.44, 1.62, 0.02);
atm.add(shell);

// Internal metallic shelf trays + banded cash stacks resting ON the shelves!
for (let i = 0; i < 4; i++) {
  const ty = 0.56 + i * 0.54;
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 1.05), createToonMaterial({ color: 0x8e99a6 }));
  addInkOutline(tray, { creases: true, thickness: 0.015, castShadow: false });
  tray.position.set(0.42, ty, 0.0);
  atm.add(tray);

  const cash = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.62), createToonMaterial({ color: 0x4f9d69 }));
  addInkOutline(cash, { hull: true, thickness: 0.03, castShadow: false });
  cash.position.set(0.42, ty + 0.16, 0.0);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.25, 0.64), createToonMaterial({ color: 0xf4ecd8, bands: 2 }));
  band.position.set(0.42, ty + 0.16, 0.0);
  atm.add(cash, band);
}

atm.position.set(-0.78, st3.groundY, -0.45);
scene3.add(atm);

const atmShadow = createContactShadowDecal({ radiusX: 1.45, radiusZ: 1.05, opacity: 0.32, y: st3.groundY + 0.012 });
atmShadow.position.set(atm.position.x, st3.groundY + 0.012, atm.position.z);
scene3.add(atmShadow);

const atmCutaway = createCutawayController(atm, { xrayParts: ["atm_shell"] });

const alien = createAlienRig({ scale: 1.08 });
alien.position.set(1.55, 0, 0.35);
alien.rotation.y = -0.68;
alignToY(alien, st3.groundY);
scene3.add(alien);

const alienShadow = createContactShadowDecal({ radiusX: 0.56, radiusZ: 0.42, opacity: 0.34, y: st3.groundY + 0.012 });
alienShadow.position.set(alien.position.x, st3.groundY + 0.012, alien.position.z);
scene3.add(alienShadow);

// Soft Fresnel X-Ray scan beam extending well above top frustum, aimed at the ATM cutaway!
const beam = createBeamCone({ topRadius: 0.52, bottomRadius: 1.85, height: 14.5, color: 0x7fd4e8, rings: 3, opacity: 0.3 });
beam.position.set(atm.position.x + 0.42, st3.groundY + 14.5, atm.position.z);
scene3.add(beam);

// Sparks strictly constrained inside the ATM cutaway box
const sparks = createParticleEmitter("weld_sparks", {
  seed: 42,
  count: 14,
  size: 0.055,
  spread: 0.34,
  rise: 0.95,
  lifetime: 0.7,
});
sparks.position.set(atm.position.x + 0.42, st3.groundY + 0.95, atm.position.z + 0.1);
scene3.add(sparks);

// =========================================================
// Caption & Callout Helpers
// =========================================================
const SCRIPT_BEATS = [
  { start: 0.0, end: 1.0, text: "Step one" },
  { start: 1.0, end: 2.0, text: "meet tiger" },
  { start: 2.0, end: 3.0, text: "spin opposite" },
  { start: 3.0, end: 4.0, text: "stay balanced" },
  { start: 4.0, end: 5.0, text: "cutaway ATM" },
  { start: 5.0, end: 6.0, text: "x-ray view" },
];

function popCallout(text, ageSec) {
  if (!text) {
    calloutEl.style.display = "none";
    return;
  }
  const sp = Math.min(1, Math.max(0, ageSec / 0.22));
  const sc = sp < 0.6 ? (sp / 0.6) * 1.15 : 1.15 - ((sp - 0.6) / 0.4) * 0.15;
  calloutEl.textContent = text;
  calloutEl.style.transform = `translateX(-50%) rotate(-3deg) scale(${sc.toFixed(3)})`;
  calloutEl.style.display = "block";
}

function applyCam(camState) {
  camera.fov = camState.fov;
  camera.updateProjectionMatrix();
  camera.position.copy(camState.camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(camState.target);
}

window.__renderAt = function (timeSec) {
  const cap = SCRIPT_BEATS.find((b) => timeSec >= b.start && timeSec < b.end) || SCRIPT_BEATS[SCRIPT_BEATS.length - 1];
  captionsEl.textContent = cap.text;

  if (timeSec < 2.0) {
    // Beat 1: Backyard Human + Tiger (pulled back so FULL tiger + curved tail stay inside 9:16 margins!)
    const lt = timeSec;
    setHumanPose(human, "point", lt);
    if (tiger.userData?.tail) tiger.userData.tail.rotation.z = Math.sin(lt * 3.0) * 0.14;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [5.2, 5.2, 13.0], lookAt: [-0.05, 0.2, -0.25], fov: 40, ease: "linear" },
          { t: 2.0, pos: [3.2, 4.4, 11.4], lookAt: [0.0, 0.15, -0.15], fov: 39, ease: "smooth" },
        ],
      },
      lt,
      2.0,
      { dist: 12, centerY: 0.2, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("KIT DEMO\n1 / 3", lt);
    renderBadgeElement(badgeEl, lt > 0.7 ? "question" : "", { xPercent: 56, yPercent: 39, ageSec: lt - 0.7 });
    renderer.render(scene1, camera);
  } else if (timeSec < 4.0) {
    // Beat 2: Workbench Drone + Dual Torque Arrows (ALL 4 rotors cleanly inside 9:16 viewport!)
    const lt = timeSec - 2.0;
    for (const p of props) p.propGroup.rotation.y = (p.dir === "cw" ? -1 : 1) * lt * 24;
    for (const a of arrows) a.arr.userData.update(lt, 2.1);
    drone.position.y = st2.groundY + 0.94 + Math.sin(lt * 2.5) * 0.12;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [2.8, 8.8, 12.6], lookAt: [0, st2.groundY + 0.7, -0.45], fov: 40, ease: "linear" },
          { t: 0.9, pos: [3.2, 4.9, 13.1], lookAt: [0, st2.groundY + 0.72, -0.35], fov: 40, ease: "in-out-quint" },
          { t: 2.0, pos: [2.4, 5.2, 12.0], lookAt: [0, st2.groundY + 0.76, -0.35], fov: 39, ease: "smooth" },
        ],
      },
      lt,
      2.0,
      { dist: 12.5, centerY: 0, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("OPPOSITE\nTORQUE!", lt);
    renderBadgeElement(badgeEl, "counter", { label: "×4", xPercent: 78, yPercent: 25, ageSec: lt });
    renderer.render(scene2, camera);
  } else {
    // Beat 3: Urban Street + X-Ray Cutaway ATM + Alien + Soft Fresnel Beam on ATM + Sparks
    const lt = timeSec - 4.0;
    atmCutaway.setXRay(Math.min(1, lt * 1.4));
    beam.userData.update(lt);
    sparks.userData.update(lt);
    alien.rotation.y = -0.68 + Math.sin(lt * 2.2) * 0.18;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [4.2, 4.8, 12.2], lookAt: [0.35, 0.5, -0.15], fov: 40, ease: "linear" },
          { t: 1.1, pos: [2.8, 3.8, 10.8], lookAt: [0.25, 0.55, -0.15], fov: 39, ease: "smooth" },
          { t: 2.0, pos: [4.8, 5.0, 12.6], lookAt: [0.35, 0.6, -0.15], fov: 40, ease: "ease-out-quart" },
        ],
      },
      lt,
      2.0,
      { dist: 11, centerY: 0.5, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("X-RAY\nCUTAWAY!", lt);
    renderBadgeElement(badgeEl, "alert", { xPercent: 74, yPercent: 36, ageSec: lt });
    renderer.render(scene3, camera);
  }
};

window.__renderAt(0);
window.__kitReady = true;
