import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { applyReferenceStyle } from "./style-adapter.js";
import { buildStage } from "./stages.js";
import { buildProceduralPlatypus } from "./procedural-models.js";
import { evaluateCameraRig } from "./camera-rig.js";

const PALETTES = {
  "codebruh-warm": {
    bg: 0x7fc4f5,
    fog: 0x7fc4f5,
    primary: 0xf38112,
    secondary: 0x0f569a,
    rim: 0xf3af48,
    accent: "#f38112",
  },
  "cyan-dark": {
    bg: 0x050914,
    fog: 0x050914,
    primary: 0x22d3ee,
    secondary: 0x6366f1,
    rim: 0x38bdf8,
    accent: "#22d3ee",
  },
  "sunset-gold": {
    bg: 0x12090d,
    fog: 0x12090d,
    primary: 0xf59e0b,
    secondary: 0xf43f5e,
    rim: 0xfde68a,
    accent: "#fbbf24",
  },
  "emerald-tech": {
    bg: 0x04100d,
    fog: 0x04100d,
    primary: 0x10b981,
    secondary: 0x14b8a6,
    rim: 0x6ee7b7,
    accent: "#34d399",
  },
  "rose-neon": {
    bg: 0x100614,
    fog: 0x100614,
    primary: 0xf472b6,
    secondary: 0xa855f7,
    rim: 0x38bdf8,
    accent: "#f472b6",
  },
};

const bootstrap = window.__KIT_BOOTSTRAP || {};
const spec = bootstrap.spec || {
  width: window.innerWidth || 1080,
  height: window.innerHeight || 1920,
  fps: 60,
  fps_str: "60",
  duration: 3.6,
};
const config = bootstrap.config || {
  title: "",
  subtitle: "",
  palette: "codebruh-warm",
  styleMode: "codebruh-toon",
  stage: "backyard-day",
  captionStyle: "codebruh",
  preserveColorWeight: 0.55,
  showSafeOverlay: false,
  postprocessing: false,
  bloomStrength: 0.25,
  modelPath: "",
  hdrPath: "",
};

const styleMode = config.styleMode || "codebruh-toon";
const isToon = styleMode === "codebruh-toon" || styleMode === "toon-outline";
const captionStyle = config.captionStyle || (isToon ? "codebruh" : "pill");
const basePalette = PALETTES[config.palette] || (isToon ? PALETTES["codebruh-warm"] : PALETTES["cyan-dark"]);
const isPortrait = spec.height > spec.width;

const shots =
  Array.isArray(bootstrap.shots) && bootstrap.shots.length > 0
    ? bootstrap.shots
    : [
        {
          id: "shot_01",
          start: 0,
          end: Number(spec.duration) || 3.6,
          duration: Number(spec.duration) || 3.6,
          camera: "dolly-in",
          subject: "knot",
          transition: "cut",
          accentColor: basePalette.accent,
          headline: "",
          subline: "",
          callout: "",
        },
      ];
const captions = Array.isArray(bootstrap.captions) ? bootstrap.captions : [];
const audioEnvelope = bootstrap.audioEnvelope || null;

// UI refs
const overlayEl = document.getElementById("overlay");
const badgeEl = document.getElementById("badge");
const titleEl = document.getElementById("title");
const subtitleEl = document.getElementById("subtitle");
const metaEl = document.getElementById("meta");
const calloutEl = document.getElementById("callout");
const captionsEl = document.getElementById("captions");
const transitionEl = document.getElementById("transition-fx");

if (isPortrait) {
  overlayEl.classList.add("portrait");
  captionsEl.classList.add("portrait");
}
if (captionStyle === "codebruh") {
  captionsEl.classList.add("codebruh");
}
if (!config.showSafeOverlay) {
  overlayEl.style.display = "none";
}

// Renderer
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(spec.width, spec.height, false);
renderer.toneMapping = isToon ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();

// Build grounded world stage for toon/explainer style, or minimal dark grid for cyber/studio
let groundY = -3.2;
if (isToon) {
  const stageObj = buildStage(config.stage || "backyard-day");
  scene.add(stageObj.group);
  scene.background = new THREE.Color(stageObj.skyHex);
  groundY = stageObj.groundY;
} else {
  scene.background = new THREE.Color(basePalette.bg);
  scene.fog = new THREE.FogExp2(basePalette.fog, 0.05);
  const grid = new THREE.GridHelper(34, 34, basePalette.primary, 0x1e293b);
  grid.position.y = groundY;
  grid.material.transparent = true;
  grid.material.opacity = 0.25;
  scene.add(grid);
}

const baseFov = isPortrait ? 40 : 38;
const camera = new THREE.PerspectiveCamera(baseFov, spec.width / spec.height, 0.1, 160);

// Lighting
const pmremGenerator = new THREE.PMREMGenerator(renderer);
if (!isToon) {
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
}

if (isToon) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c9a8, 1.35));
  const sun = new THREE.DirectionalLight(0xfffbeb, 1.9);
  sun.position.set(6, 11, 7);
  scene.add(sun);
  const softFill = new THREE.DirectionalLight(0xdbeafe, 0.55);
  softFill.position.set(-6, 3, 5);
  scene.add(softFill);
} else {
  scene.add(new THREE.HemisphereLight(0xd8eeff, 0x0b0f1e, 0.65));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
  keyLight.position.set(5, 7, 6);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(basePalette.secondary, 1.8);
  fillLight.position.set(-6, 1.5, 4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(basePalette.rim, 2.8);
  rimLight.position.set(0, 4, -7);
  scene.add(rimLight);
}

// Soft flat ground contact shadow beneath hero object
const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x0f172a,
  transparent: true,
  opacity: isToon ? 0.26 : 0.35,
  depthWrite: false,
});
const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1.55, 32), shadowMat);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.position.y = groundY + 0.09;
scene.add(contactShadow);

// Build 5 switchable hero subjects
const subjects = {};
const defaultHeroMat = new THREE.MeshStandardMaterial({ color: basePalette.primary });

const knotGroup = new THREE.Group();
knotGroup.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.95, 0.28, 180, 28, 2, 3), defaultHeroMat.clone()));
subjects.knot = knotGroup;

const icoGroup = new THREE.Group();
icoGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.22, 1), defaultHeroMat.clone()));
subjects.icosahedron = icoGroup;

const ringsHero = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.68 + i * 0.36, 0.08, 18, 72), defaultHeroMat.clone());
  torus.rotation.x = i * 0.6;
  torus.rotation.y = i * 0.4;
  ringsHero.add(torus);
}
subjects.rings = ringsHero;

const pillarsGroup = new THREE.Group();
for (let i = 0; i < 8; i++) {
  const angle = (i / 8) * Math.PI * 2;
  const h = 1.2 + (i % 3) * 0.7;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.32), defaultHeroMat.clone());
  bar.position.set(Math.cos(angle) * 1.6, (h - 1.8) * 0.5, Math.sin(angle) * 1.6);
  pillarsGroup.add(bar);
}
subjects.pillars = pillarsGroup;

const sphereGrid = new THREE.Group();
const sphereGeo = new THREE.SphereGeometry(0.24, 20, 20);
for (let x = -1; x <= 1; x++) {
  for (let y = -1; y <= 1; y++) {
    for (let z = -1; z <= 1; z++) {
      const m = new THREE.Mesh(sphereGeo, defaultHeroMat.clone());
      m.position.set(x * 0.82, y * 0.82, z * 0.82);
      sphereGrid.add(m);
    }
  }
}
subjects["sphere-grid"] = sphereGrid;

const heroRoot = new THREE.Group();
scene.add(heroRoot);

// Ground any object so its bottom (Box3.min.y) sits cleanly on floorTopY (no clipping/sinking!)
const floorTopY = isToon ? groundY + 0.08 : groundY;
function alignToFloor(obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (isFinite(box.min.y)) {
    obj.position.y -= box.min.y;
  }
}

// Tier-2 procedural stylized animal fallback example (recognizable, grounded, blinking eyelids!)
const platypusGroup = buildProceduralPlatypus();
alignToFloor(platypusGroup);
subjects.platypus = platypusGroup;

for (const [name, group] of Object.entries(subjects)) {
  if (name !== "platypus") {
    applyReferenceStyle(group, {
      styleMode,
      accentHex: basePalette.accent,
      secondaryHex: "#" + new THREE.Color(basePalette.secondary).getHexString(),
      preserveColorWeight: 0.0,
    });
    alignToFloor(group);
  }
  group.visible = false;
  heroRoot.add(group);
}

// Optional curved 3D explainer arrow (like Drone propeller explainer shots)
const arrowGroup = new THREE.Group();
const arrowArc = new THREE.Mesh(
  new THREE.TorusGeometry(1.9, 0.075, 12, 48, Math.PI * 1.15),
  new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
);
arrowArc.rotation.x = Math.PI / 2;
arrowGroup.add(arrowArc);
const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }));
arrowTip.position.set(Math.cos(Math.PI * 1.15) * 1.9, 0, Math.sin(Math.PI * 1.15) * 1.9);
arrowTip.rotation.x = Math.PI / 2;
arrowGroup.add(arrowTip);
arrowGroup.position.y = groundY + 1.5;
arrowGroup.visible = false;
scene.add(arrowGroup);

// Post-processing only when enabled (disabled automatically for clean codebruh-toon look)
const usePost = Boolean(config.postprocessing) && !isToon;
let composer = null;
if (usePost) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(
    new UnrealBloomPass(
      new THREE.Vector2(spec.width, spec.height),
      Number(config.bloomStrength ?? 0.35),
      0.42,
      0.75
    )
  );
  composer.addPass(new OutputPass());
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function getShotAt(timeSec) {
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (timeSec >= s.start && (timeSec < s.end || i === shots.length - 1)) {
      return { shot: s, index: i };
    }
  }
  return { shot: shots[shots.length - 1], index: shots.length - 1 };
}

function getAudioEnergy(timeSec) {
  if (!audioEnvelope || !Array.isArray(audioEnvelope.values) || audioEnvelope.values.length === 0) {
    return 0;
  }
  const envFps = Number(audioEnvelope.fps) || Number(spec.fps) || 60;
  const idx = Math.max(0, Math.min(audioEnvelope.values.length - 1, Math.floor(timeSec * envFps)));
  return Number(audioEnvelope.values[idx]) || 0;
}

function updateCaptions(timeSec, accentHex) {
  const active = captions.find((c) => timeSec >= c.start && timeSec <= c.end);
  if (!active || !Array.isArray(active.words) || active.words.length === 0) {
    captionsEl.style.display = "none";
    return;
  }
  captionsEl.style.display = "block";
  const hasTimedWords = typeof active.words[0] === "object" && active.words[0] !== null;
  let wordIdx = 0;
  if (hasTimedWords) {
    const found = active.words.findIndex((w) => timeSec >= w.start && timeSec <= w.end);
    wordIdx = found >= 0 ? found : active.words.reduce((acc, w, idx) => (timeSec >= w.start ? idx : acc), 0);
  } else {
    const cueDur = Math.max(0.05, active.end - active.start);
    wordIdx = Math.min(active.words.length - 1, Math.floor(((timeSec - active.start) / cueDur) * active.words.length));
  }

  // codebruh style: show 1–2 punchy words at a time, strip trailing commas/periods
  if (captionStyle === "codebruh") {
    const chunkSize = 2;
    const chunkStart = Math.floor(wordIdx / chunkSize) * chunkSize;
    const chunk = active.words.slice(chunkStart, chunkStart + chunkSize);
    captionsEl.innerHTML = chunk
      .map((entry) => {
        const raw = hasTimedWords ? String(entry.word || "") : String(entry);
        const wordText = raw.replace(/[.,;:]+$/g, "");
        return `<span class="word">${wordText.replace(/</g, "&lt;")}</span>`;
      })
      .join(" ");
    return;
  }

  captionsEl.innerHTML = active.words
    .map((entry, idx) => {
      const wordText = hasTimedWords ? String(entry.word || "") : String(entry);
      const style = idx === wordIdx ? `color:${accentHex};` : "";
      const cls = idx === wordIdx ? "word active" : "word";
      return `<span class="${cls}" style="${style}">${wordText.replace(/</g, "&lt;")}</span>`;
    })
    .join(" ");
}

let customModelLoaded = false;

window.__renderAt = function (timeSec) {
  const { shot } = getShotAt(timeSec);
  const shotDur = Math.max(0.15, Number(shot.duration) || Number(spec.duration) || 3.6);
  const localT = Math.max(0, Math.min(shotDur, timeSec - shot.start));
  const eased = easeInOutCubic(localT / shotDur);

  const accentHex = shot.accentColor || basePalette.accent;

  // Show active hero subject
  const activeSubjectKey = customModelLoaded
    ? "glb"
    : subjects[shot.subject]
      ? shot.subject
      : "knot";
  for (const [key, grp] of Object.entries(subjects)) {
    grp.visible = key === activeSubjectKey;
  }

  // Ground hero flush on floorTopY (prevents feet/base sinking into the pad)
  const energy = getAudioEnergy(timeSec);
  const isPlatypus = activeSubjectKey === "platypus";
  heroRoot.scale.setScalar(1.0 + energy * (isPlatypus ? 0.035 : 0.08));
  heroRoot.position.y = floorTopY + (isPlatypus ? 0.0 : Math.sin(timeSec * 1.4) * 0.08);
  heroRoot.rotation.y = isPlatypus ? Math.sin(timeSec * 0.9) * 0.25 : timeSec * 0.55;
  contactShadow.scale.setScalar(isPlatypus ? 1.15 : 1.0 - Math.sin(timeSec * 1.4) * 0.05);

  if (isPlatypus && platypusGroup.userData.lids) {
    // High-contrast eye-state swap (open white sclera+pupil -> sleeping closed arc) + gentle head dip
    const closed = timeSec >= 1.15;
    for (const pair of platypusGroup.userData.lids) {
      if (pair.eye && pair.closedArc) {
        pair.eye.visible = !closed;
        pair.closedArc.visible = closed;
      }
    }
    if (platypusGroup.userData.head) {
      const nod = closed ? Math.min(1, (timeSec - 1.15) / 0.25) : 0;
      platypusGroup.userData.head.position.y = 0.56 - nod * 0.08;
      if (platypusGroup.userData.bill) {
        platypusGroup.userData.bill.position.y = 0.44 - nod * 0.07;
      }
    }
    if (platypusGroup.userData.tail) {
      platypusGroup.userData.tail.rotation.y = Math.sin(timeSec * 2.2) * 0.08;
    }
  }

  if (subjects.rings.visible) {
    subjects.rings.children.forEach((child, i) => {
      child.rotation.z = timeSec * (0.4 + i * 0.2) * (i % 2 === 0 ? 1 : -1);
    });
  }

  arrowGroup.visible = Boolean(shot.showArrow);
  arrowGroup.rotation.y = timeSec * 1.25;

  // Full 22-move shot-director camera rig — widened portrait distances so hero keeps generous world breathing room (~40-55% width)
  const baseDist = isPlatypus ? (isPortrait ? 13.0 : 8.6) : (isPortrait ? 11.2 : 8.0);
  const centerY = isPlatypus ? floorTopY + 0.58 : groundY + 1.35;
  const camState = evaluateCameraRig(shot, localT, shotDur, {
    dist: baseDist,
    centerY,
    baseFov,
  });

  // Transitions
  let fov = camState.fov;
  transitionEl.style.opacity = "0";
  if (shot.transition === "flash-soft" && localT < 0.18) {
    transitionEl.style.background = "#ffffff";
    transitionEl.style.opacity = ((1 - localT / 0.18) * 0.24).toFixed(3);
  } else if (shot.transition === "fade" && localT < 0.24) {
    transitionEl.style.background = isToon ? "#7fc4f5" : "#050814";
    transitionEl.style.opacity = ((1 - localT / 0.24) * 0.65).toFixed(3);
  } else if (shot.transition === "zoom-punch" && localT < 0.22) {
    fov = camState.fov - (1 - localT / 0.22) * 7.0;
  }

  camera.fov = Math.max(12, Math.min(100, fov));
  camera.updateProjectionMatrix();
  camera.position.copy(camState.camPos);
  camera.up.set(0, 1, 0);
  camera.lookAt(camState.target.x, camState.target.y - (isPortrait ? 0.22 : 0.05), camState.target.z);
  if (camState.rollRad !== 0) {
    camera.rotateZ(camState.rollRad);
  }

  // Chunky stacked yellow comic callout with crisp spring pop-in overshoot (180ms)
  let calloutText = "";
  let calloutAge = 0;
  if (Array.isArray(shot.callouts) && shot.callouts.length > 0) {
    const activeCallout = [...shot.callouts]
      .sort((a, b) => Number(a.at || 0) - Number(b.at || 0))
      .filter((c) => localT >= Number(c.at || 0) && (c.until == null || localT <= Number(c.until)))
      .pop();
    if (activeCallout) {
      calloutText = String(activeCallout.text || "");
      calloutAge = Math.max(0, localT - Number(activeCallout.at || 0));
    }
  } else if (shot.callout && localT >= Number(shot.calloutAt || 0)) {
    calloutText = String(shot.callout);
    calloutAge = Math.max(0, localT - Number(shot.calloutAt || 0));
  }
  if (calloutText) {
    // Overshoot spring curve: 0 -> 1.18 -> 1.0 in ~0.22s
    const sp = Math.min(1, calloutAge / 0.22);
    const scalePop =
      sp < 0.6 ? (sp / 0.6) * 1.18 : 1.18 - ((sp - 0.6) / 0.4) * 0.18;
    calloutEl.textContent = calloutText;
    calloutEl.style.transform = `translateX(-50%) rotate(-4deg) scale(${scalePop.toFixed(3)})`;
    calloutEl.style.display = "block";
  } else {
    calloutEl.style.display = "none";
  }

  if (config.showSafeOverlay) {
    badgeEl.textContent = `${shot.id.toUpperCase()} · ${shot.camera.toUpperCase()}`;
    badgeEl.style.borderColor = accentHex;
    titleEl.textContent = shot.headline || config.title || "";
    subtitleEl.textContent = shot.subline || config.subtitle || "";
    metaEl.textContent = `${spec.width}×${spec.height} · ${spec.fps_str} fps · t=${timeSec.toFixed(2)}s`;
  }
  updateCaptions(timeSec, accentHex);

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
};

async function initAssets() {
  if (config.hdrPath && !isToon) {
    try {
      const hdr = await new HDRLoader().loadAsync(config.hdrPath);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmremGenerator.fromEquirectangular(hdr).texture;
      hdr.dispose();
    } catch (err) {
      console.warn("HDR load failed, using fallback:", err);
    }
  }
  if (config.modelPath) {
    try {
      const gltf = await new GLTFLoader().loadAsync(config.modelPath);
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.45 / maxDim;
      model.scale.setScalar(scale);
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center.multiplyScalar(scale));
      applyReferenceStyle(model, {
        styleMode,
        accentHex: basePalette.accent,
        secondaryHex: "#" + new THREE.Color(basePalette.secondary).getHexString(),
        preserveColorWeight: Number(config.preserveColorWeight ?? 0.55),
      });
      subjects.glb = model;
      heroRoot.add(model);
      customModelLoaded = true;
    } catch (err) {
      console.warn("GLB load failed, using built-in subjects:", err);
    }
  }
  window.__renderAt(0);
  window.__kitReady = true;
}

initAssets();
