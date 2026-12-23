import * as THREE from "three";
import { buildStageArchetype } from "../stages/stage-factory.js";
import { loadMocapCharacter } from "../rigs/mocap-character.js";
import { createContactShadowDecal } from "../shaders/procedural-textures.js";
import { renderBadgeElement } from "../overlays/explainer-hud.js";
import { evaluateCameraRig } from "../camera-rig.js";

/**
 * Deterministic Director Timeline Player:
 * Reads a declarative director.json (AI Director output) and drives:
 * - Real rigged skeletal mocap .glb characters (Mixamo / Soldier.glb / Xbot.glb)
 * - Smooth AnimationMixer crossfades (zero robotic Math.sin() arms!)
 * - Stride-matched root locomotion with smooth yaw turning
 * - Continuous in-out-quint camera splines (zero beat teleportation!)
 * - 100% deterministic scrubbing safe for 20-worker parallel rendering
 */

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function easeFn(name, t) {
  const x = clamp01(t);
  if (name === "smooth") return x * x * (3 - 2 * x);
  if (name === "ease-out-cubic") return 1 - Math.pow(1 - x, 3);
  if (name === "in-out-quint") return x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
  return x;
}
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export async function mountDirectorScene(directorJson, { canvas, calloutEl, badgeEl, captionsEl, width, height, captions = [] } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 180);
  const st = buildStageArchetype(directorJson.stage || "backyard", { timeOfDay: "day" });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(st.skyHex);
  scene.add(st.group);

  scene.add(new THREE.HemisphereLight(0xeef6ff, 0xa89274, 1.32));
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
  const crossfadeSec = Number(directorJson.crossfadeSec ?? 0.35);

  // Load all rigged mocap characters referenced by director.json
  const loadedActors = [];
  for (const a of directorJson.actors || []) {
    const modelUrl = a.model.startsWith("http") || a.model.startsWith(".") || a.model.startsWith("/")
      ? a.model
      : `../assets/characters/${a.model}`;
    const char = await loadMocapCharacter({
      url: modelUrl,
      height: Number(a.height ?? 1.9),
      colorTint: a.colorTint ?? null,
      outlineScale: Number(a.outlineScale ?? 0.015),
      faceForwardFlip: Boolean(a.faceForwardFlip),
    });
    scene.add(char.root);

    const shadow = createContactShadowDecal({ radiusX: 0.58, radiusZ: 0.48, opacity: 0.34, y: GY + 0.015 });
    scene.add(shadow);

    loadedActors.push({ def: a, char, shadow });
  }

  function renderAt(timeSec) {
    const t = Math.max(0, Math.min(Number(directorJson.duration) || 9.0, timeSec));

    for (const actor of loadedActors) {
      const tracks = actor.def.tracks || [];
      let idx = tracks.findIndex((tr) => t >= tr.t0 && t < tr.t1);
      if (idx === -1) idx = t < (tracks[0]?.t0 ?? 0) ? 0 : Math.max(0, tracks.length - 1);
      const tr = tracks[idx];
      if (!tr) continue;

      const prevTr = idx > 0 ? tracks[idx - 1] : null;
      const trDur = Math.max(0.05, tr.t1 - tr.t0);
      const u = easeFn(tr.ease || "linear", (t - tr.t0) / trDur);

      const x = lerp(tr.from[0], tr.to[0], u);
      const z = lerp(tr.from[1], tr.to[1], u);
      actor.char.root.position.set(x, GY, z);
      actor.shadow.position.set(x, GY + 0.015, z);

      // Compute natural facing direction toward movement vector (or explicit yaw)
      const dx = tr.to[0] - tr.from[0];
      const dz = tr.to[1] - tr.from[1];
      const moveYaw = Math.hypot(dx, dz) > 0.08 ? Math.atan2(dx, dz) : (tr.yaw ?? 0);
      const targetYaw = tr.yaw !== undefined && tr.yaw !== null ? tr.yaw : moveYaw;
      const prevYaw = prevTr && prevTr.yaw !== undefined && prevTr.yaw !== null
        ? prevTr.yaw
        : (prevTr && Math.hypot(prevTr.to[0] - prevTr.from[0], prevTr.to[1] - prevTr.from[1]) > 0.08
          ? Math.atan2(prevTr.to[0] - prevTr.from[0], prevTr.to[1] - prevTr.from[1])
          : targetYaw);
      const yawBlend = clamp01((t - tr.t0) / Math.max(0.18, crossfadeSec));
      actor.char.root.rotation.y = lerpAngle(prevYaw, targetYaw, easeFn("smooth", yawBlend));

      // Smooth crossfade blend into current mocap clip
      const blend = prevTr ? clamp01((t - tr.t0) / Math.max(0.05, crossfadeSec)) : 1.0;
      actor.char.evaluateAnimation(t, {
        clip: tr.clip,
        prevClip: prevTr ? prevTr.clip : null,
        blend: easeFn("smooth", blend),
        speed: Number(tr.speed ?? 1.0),
        clipStart: tr.t0,
      });
    }

    // Continuous smooth camera spline (or motivated hard cut when keyframe.cut === true)
    const kfs = directorJson.cameraKeyframes || [];
    const camState = evaluateCameraRig(
      { keyframes: kfs },
      t,
      Number(directorJson.duration) || 9.0,
      { dist: 9, centerY: GY + 1.1, baseFov: 40 }
    );
    camera.fov = camState.fov;
    camera.updateProjectionMatrix();
    camera.position.copy(camState.camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camState.target);

    // Timed callouts & badges
    if (calloutEl) {
      const c = (directorJson.callouts || []).find((co) => t >= co.t0 && t < co.t1);
      if (c) {
        const sp = clamp01((t - c.t0) / 0.2);
        const sc = sp < 0.6 ? 0.68 + (sp / 0.6) * 0.44 : 1.12 - ((sp - 0.6) / 0.4) * 0.12;
        calloutEl.textContent = c.text;
        calloutEl.style.transform = `translateX(-50%) rotate(-3deg) scale(${sc.toFixed(3)})`;
        calloutEl.style.display = "block";
        if (badgeEl) renderBadgeElement(badgeEl, c.badge || "", { xPercent: 74, yPercent: 30, ageSec: t - c.t0 });
      } else {
        calloutEl.style.display = "none";
        if (badgeEl) badgeEl.style.display = "none";
      }
    }

    if (captionsEl && captions.length) {
      const cue = captions.find((cu) => t >= cu.start && t <= cu.end);
      captionsEl.textContent = cue ? cue.text : "";
    }

    renderer.render(scene, camera);
  }

  return { renderAt, scene, camera, renderer, loadedActors };
}
