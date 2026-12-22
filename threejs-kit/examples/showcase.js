import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";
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
 * 3-Beat End-to-End Example demonstrating ALL modular codebruh-toon kit pieces:
 * - Beat 1 (0.0s–2.0s): Backyard stage + Human Rig (flannel) + Tiger Rig + Callout
 * - Beat 2 (2.0s–4.0s): Workbench stage + Quadcopter Drone + Dual 3D Torque Arrows (CCW/CW) + Counter Badge
 * - Beat 3 (4.0s–6.0s): Urban Street + X-Ray Cutaway ATM + Alien Rig + Beam Cone + Sparks VFX
 */

const bootstrap = window.__KIT_BOOTSTRAP || {};
const spec = bootstrap.spec || { width: 540, height: 960, fps: 60, fps_str: "60", duration: 6.0 };
const isPortrait = spec.height > spec.width;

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
renderer.toneMapping = THREE.NoToneMapping;

const camera = new THREE.PerspectiveCamera(40, spec.width / spec.height, 0.1, 160);

function makeBrightScene(skyHex) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(skyHex);
  s.add(new THREE.HemisphereLight(0xffffff, 0xb8c9a8, 1.38));
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.85);
  sun.position.set(6, 12, 8);
  s.add(sun);
  const fill = new THREE.DirectionalLight(0xdbeafe, 0.55);
  fill.position.set(-6, 4, 6);
  s.add(fill);
  return s;
}

function alignToY(obj, targetY) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (isFinite(box.min.y)) obj.position.y += targetY - box.min.y;
}

// =========================================================
// BEAT 1: Backyard + Human (flannel) + Tiger
// =========================================================
const st1 = buildStageArchetype("backyard", { timeOfDay: "day" });
const scene1 = makeBrightScene(st1.skyHex);
scene1.add(st1.group);

const patio = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 12), createToonMaterial({ color: 0xc29e74 }));
addInkOutline(patio, { creases: true, thickness: 0.01 });
patio.position.set(0, st1.groundY + 0.04, 1.0);
scene1.add(patio);

const human = createHumanRig({ variant: "adult", outfit: "flannel" });
human.position.set(-1.35, 0, -0.4);
human.rotation.y = 0.5;
alignToY(human, st1.groundY + 0.08);
scene1.add(human);

const tiger = createAnimalRig("tiger");
tiger.position.set(1.05, 0, 0.25);
tiger.rotation.y = -0.75;
alignToY(tiger, st1.groundY + 0.08);
scene1.add(tiger);

// =========================================================
// BEAT 2: Workbench + Articulated Drone + Dual Torque Arrows
// =========================================================
const st2 = buildStageArchetype("workbench_pegboard", { timeOfDay: "day" });
const scene2 = makeBrightScene(st2.skyHex);
scene2.add(st2.group);

const drone = new THREE.Group();
const hub = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 1.1), createToonMaterial({ color: 0x334155 }));
addInkOutline(hub, { hull: true, thickness: 0.05 });
drone.add(hub);
const battery = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.8), createToonMaterial({ color: 0x246bce }));
addInkOutline(battery, { hull: true, thickness: 0.05 });
battery.position.y = -0.26;
drone.add(battery);

const props = [];
const arrows = [];
const armOffsets = [
  [-1.35, -1.35, "ccw", 0x3aa8e8],
  [1.35, -1.35, "cw", 0xf08a24],
  [-1.35, 1.35, "cw", 0xf08a24],
  [1.35, 1.35, "ccw", 0x3aa8e8],
];
for (const [ax, az, dir, aCol] of armOffsets) {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 1.9), createToonMaterial({ color: 0xc48a4f }));
  addInkOutline(arm, { hull: true, thickness: 0.05 });
  arm.position.set(ax * 0.5, 0, az * 0.5);
  arm.rotation.y = Math.atan2(ax, az);
  drone.add(arm);

  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.36, 14), createToonMaterial({ color: 0x94a3b8 }));
  addInkOutline(motor, { hull: true, thickness: 0.06 });
  motor.position.set(ax, 0.16, az);
  drone.add(motor);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.16), createToonMaterial({ color: 0xf38112 }));
  addInkOutline(blade, { hull: true, thickness: 0.06 });
  blade.position.set(ax, 0.38, az);
  drone.add(blade);
  props.push({ blade, dir });

  const arr = createCurvedArrow3D({ radius: 0.85, arcAngle: Math.PI * 1.15, direction: dir, color: aCol, tube: 0.055 });
  arr.position.set(ax, 0.52, az);
  drone.add(arr);
  arrows.push({ arr, dir });
}
drone.position.set(0, st2.groundY + 0.9, -0.3);
scene2.add(drone);

// =========================================================
// BEAT 3: Urban Street + X-Ray Cutaway ATM + Alien + Beam + Sparks
// =========================================================
const st3 = buildStageArchetype("urban_street", { timeOfDay: "day" });
const scene3 = makeBrightScene(st3.skyHex);
scene3.add(st3.group);

const atm = new THREE.Group();
const shell = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.0, 1.5), createToonMaterial({ color: 0x246bce }));
shell.name = "atm_shell";
addInkOutline(shell, { creases: true, thickness: 0.02 });
shell.position.y = 1.5;
atm.add(shell);

const header = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.62, 1.6), createToonMaterial({ color: 0xf2c94c }));
addInkOutline(header, { hull: true, thickness: 0.03 });
header.position.y = 3.25;
atm.add(header);

// Cash stacks visible inside when X-Ray turns on!
for (let i = 0; i < 4; i++) {
  const cash = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.65), createToonMaterial({ color: 0x22c55e }));
  addInkOutline(cash, { hull: true, thickness: 0.05 });
  cash.position.set(0, 0.65 + i * 0.36, 0);
  atm.add(cash);
}
atm.position.set(-0.65, st3.groundY, -0.4);
scene3.add(atm);

const atmCutaway = createCutawayController(atm, { xrayParts: ["atm_shell"] });

const alien = createAlienRig({ scale: 0.98 });
alien.position.set(1.45, 0, 0.15);
alien.rotation.y = -0.55;
alignToY(alien, st3.groundY);
scene3.add(alien);

const beam = createBeamCone({ topRadius: 0.4, bottomRadius: 1.9, height: 5.8, color: 0xfacc15, rings: 3, opacity: 0.26 });
beam.position.set(1.45, st3.groundY + 5.8, 0.15);
scene3.add(beam);

const sparks = createParticleEmitter("weld_sparks", { seed: 42, spread: 1.1, rise: 1.4 });
sparks.position.set(-0.65, st3.groundY + 1.2, 0.3);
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
  const sc = sp < 0.6 ? (sp / 0.6) * 1.18 : 1.18 - ((sp - 0.6) / 0.4) * 0.18;
  calloutEl.textContent = text;
  calloutEl.style.transform = `translateX(-50%) rotate(-4deg) scale(${sc.toFixed(3)})`;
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
    // Beat 1: Backyard Human + Tiger (High-3/4 diagonal FOV 40°)
    const lt = timeSec;
    setHumanPose(human, "point", lt);
    if (tiger.userData?.tail) tiger.userData.tail.rotation.y = Math.sin(lt * 3.0) * 0.2;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [5.4, 5.1, 10.6], lookAt: [0.0, -0.1, -0.2], fov: 40, ease: "linear" },
          { t: 2.0, pos: [2.8, 4.0, 8.8], lookAt: [0.1, -0.15, 0.0], fov: 39, ease: "smooth" },
        ],
      },
      lt,
      2.0,
      { dist: 10, centerY: 0, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("KIT DEMO\n1 / 3", lt);
    renderBadgeElement(badgeEl, lt > 0.8 ? "question" : "", { xPercent: 72, yPercent: 34, ageSec: lt - 0.8 });
    renderer.render(scene1, camera);
  } else if (timeSec < 4.0) {
    // Beat 2: Workbench Drone + Dual Torque Arrows (codebruh high-to-low swoop)
    const lt = timeSec - 2.0;
    for (const p of props) p.blade.rotation.y = (p.dir === "cw" ? -1 : 1) * lt * 22;
    for (const a of arrows) a.arr.userData.update(lt, 2.2);
    drone.position.y = st2.groundY + 0.95 + Math.sin(lt * 2.6) * 0.14;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [2.4, 6.4, 7.6], lookAt: [0, st2.groundY + 0.8, -0.3], fov: 40, ease: "linear" },
          { t: 0.85, pos: [3.2, 1.35, 8.2], lookAt: [0, st2.groundY + 0.85, -0.3], fov: 39, ease: "in-out-quint" },
          { t: 2.0, pos: [2.2, 1.65, 7.2], lookAt: [0, st2.groundY + 0.9, -0.3], fov: 38, ease: "smooth" },
        ],
      },
      lt,
      2.0,
      { dist: 8, centerY: 0, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("OPPOSITE\nTORQUE!", lt);
    renderBadgeElement(badgeEl, "counter", { label: "×4", xPercent: 76, yPercent: 30, ageSec: lt });
    renderer.render(scene2, camera);
  } else {
    // Beat 3: Urban Street + X-Ray Cutaway ATM + Alien + Beam + Sparks
    const lt = timeSec - 4.0;
    atmCutaway.setXRay(Math.min(1, lt * 1.4));
    beam.userData.update(lt);
    sparks.userData.update(lt);
    alien.rotation.y = -0.55 + Math.sin(lt * 2.4) * 0.25;
    const camState = evaluateCameraRig(
      {
        keyframes: [
          { t: 0.0, pos: [4.2, 4.4, 9.8], lookAt: [0.3, 0.3, 0], fov: 40, ease: "linear" },
          { t: 1.1, pos: [2.6, 3.3, 8.1], lookAt: [0.2, 0.4, 0], fov: 39, ease: "smooth" },
          { t: 2.0, pos: [5.0, 4.8, 10.8], lookAt: [0.35, 0.45, 0], fov: 41, ease: "ease-out-quart" },
        ],
      },
      lt,
      2.0,
      { dist: 9, centerY: 0.3, baseFov: 40 }
    );
    applyCam(camState);
    popCallout("X-RAY\nCUTAWAY!", lt);
    renderBadgeElement(badgeEl, "alert", { xPercent: 72, yPercent: 34, ageSec: lt });
    renderer.render(scene3, camera);
  }
};

window.__renderAt(0);
window.__kitReady = true;
