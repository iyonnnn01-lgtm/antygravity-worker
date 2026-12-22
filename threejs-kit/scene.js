import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { applyReferenceStyle } from "./style-adapter.js";

const PALETTES = {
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
  width: window.innerWidth || 1280,
  height: window.innerHeight || 720,
  fps: 30,
  fps_str: "30",
  duration: 3.0,
};
const config = bootstrap.config || {
  title: "Antygravity Worker",
  subtitle: "Three.js r188 Multi-Shot Kit",
  palette: "cyan-dark",
  showSafeOverlay: true,
  postprocessing: true,
  bloomStrength: 0.42,
  modelPath: "",
  hdrPath: "",
};
const shots =
  Array.isArray(bootstrap.shots) && bootstrap.shots.length > 0
    ? bootstrap.shots
    : [
        {
          id: "shot_01",
          start: 0,
          end: Number(spec.duration) || 3.0,
          duration: Number(spec.duration) || 3.0,
          camera: "dolly-in",
          subject: "knot",
          transition: "cut",
          accentColor: null,
          headline: "",
          subline: "",
        },
      ];
const captions = Array.isArray(bootstrap.captions) ? bootstrap.captions : [];
const audioEnvelope = bootstrap.audioEnvelope || null;
const basePalette = PALETTES[config.palette] || PALETTES["cyan-dark"];
const isPortrait = spec.height > spec.width;

// UI refs
const overlayEl = document.getElementById("overlay");
const badgeEl = document.getElementById("badge");
const titleEl = document.getElementById("title");
const subtitleEl = document.getElementById("subtitle");
const metaEl = document.getElementById("meta");
const captionsEl = document.getElementById("captions");
const transitionEl = document.getElementById("transition-fx");

if (isPortrait) {
  overlayEl.classList.add("portrait");
  captionsEl.classList.add("portrait");
}
if (!config.showSafeOverlay) {
  overlayEl.style.display = "none";
}

// Renderer (preserveDrawingBuffer ensures clean frame-by-frame capture)
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(spec.width, spec.height, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(basePalette.bg);
scene.fog = new THREE.FogExp2(basePalette.fog, 0.052);

const baseFov = isPortrait ? 52 : 42;
const camera = new THREE.PerspectiveCamera(baseFov, spec.width / spec.height, 0.1, 120);

// Studio Image-Based Lighting (procedural RoomEnvironment or optional HDRLoader)
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

// 3-point lighting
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

// Shared physical materials (updated dynamically per shot accentColor)
const primaryMat = new THREE.MeshPhysicalMaterial({
  color: basePalette.primary,
  metalness: 0.78,
  roughness: 0.16,
  clearcoat: 1.0,
  clearcoatRoughness: 0.1,
  emissive: basePalette.secondary,
  emissiveIntensity: 0.24,
});
const glowMat = new THREE.MeshStandardMaterial({
  color: basePalette.rim,
  emissive: basePalette.primary,
  emissiveIntensity: 1.15,
  metalness: 0.6,
  roughness: 0.2,
});
const secondaryMat = new THREE.MeshStandardMaterial({
  color: basePalette.secondary,
  emissive: basePalette.secondary,
  emissiveIntensity: 0.9,
  metalness: 0.5,
  roughness: 0.28,
});

// Build 5 switchable hero subjects for multi-shot variety
const subjects = {};

const knotGroup = new THREE.Group();
knotGroup.add(new THREE.Mesh(new THREE.TorusKnotGeometry(1.08, 0.33, 220, 32, 2, 3), primaryMat));
subjects.knot = knotGroup;

const icoGroup = new THREE.Group();
icoGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.38, 1), primaryMat));
const icoWire = new THREE.Mesh(
  new THREE.IcosahedronGeometry(1.68, 1),
  new THREE.MeshBasicMaterial({ color: basePalette.rim, wireframe: true, transparent: true, opacity: 0.55 })
);
icoGroup.add(icoWire);
subjects.icosahedron = icoGroup;

const ringsHero = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(0.75 + i * 0.42, 0.055, 20, 96),
    i % 2 === 0 ? primaryMat : glowMat
  );
  torus.rotation.x = i * 0.6;
  torus.rotation.y = i * 0.4;
  ringsHero.add(torus);
}
subjects.rings = ringsHero;

const pillarsGroup = new THREE.Group();
for (let i = 0; i < 9; i++) {
  const angle = (i / 9) * Math.PI * 2;
  const h = 1.4 + (i % 3) * 0.85;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.32), i % 2 === 0 ? primaryMat : secondaryMat);
  bar.position.set(Math.cos(angle) * 1.9, (h - 2.2) * 0.5, Math.sin(angle) * 1.9);
  pillarsGroup.add(bar);
}
subjects.pillars = pillarsGroup;

const sphereGrid = new THREE.Group();
const sphereGeo = new THREE.SphereGeometry(0.22, 24, 24);
for (let x = -1; x <= 1; x++) {
  for (let y = -1; y <= 1; y++) {
    for (let z = -1; z <= 1; z++) {
      const m = new THREE.Mesh(sphereGeo, (x + y + z) % 2 === 0 ? primaryMat : glowMat);
      m.position.set(x * 0.95, y * 0.95, z * 0.95);
      sphereGrid.add(m);
    }
  }
}
subjects["sphere-grid"] = sphereGrid;

const heroRoot = new THREE.Group();
scene.add(heroRoot);
for (const group of Object.values(subjects)) {
  group.visible = false;
  heroRoot.add(group);
}

// Persistent ambient orbital accents
const ringGroup = new THREE.Group();
scene.add(ringGroup);
const outerRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.025, 16, 128), glowMat);
outerRing1.rotation.x = Math.PI * 0.38;
ringGroup.add(outerRing1);
const outerRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.016, 12, 128), secondaryMat);
outerRing2.rotation.x = -Math.PI * 0.28;
outerRing2.rotation.y = Math.PI * 0.18;
ringGroup.add(outerRing2);

// Deterministic seeded starfield
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(421337);
const particleCount = 650;
const positions = new Float32Array(particleCount * 3);
for (let i = 0; i < particleCount; i++) {
  const radius = 5.5 + rng() * 17;
  const theta = rng() * Math.PI * 2;
  const phi = Math.acos(2 * rng() - 1);
  positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
  positions[i * 3 + 1] = radius * Math.cos(phi) * 0.72;
  positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xe2f2ff, size: 0.06, transparent: true, opacity: 0.85 })
);
scene.add(stars);

const grid = new THREE.GridHelper(34, 34, basePalette.primary, 0x1e293b);
grid.position.y = -3.2;
grid.material.transparent = true;
grid.material.opacity = 0.25;
scene.add(grid);

// Optional post-processing composer (Bloom + OutputPass)
const usePost = config.postprocessing !== false;
let composer = null;
if (usePost) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(spec.width, spec.height),
    Number(config.bloomStrength ?? 0.42),
    0.45,
    0.72
  );
  composer.addPass(bloomPass);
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
  const envFps = Number(audioEnvelope.fps) || Number(spec.fps) || 30;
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
    if (found >= 0) {
      wordIdx = found;
    } else {
      const lastPast = active.words.reduce((acc, w, idx) => (timeSec >= w.start ? idx : acc), 0);
      wordIdx = lastPast;
    }
  } else {
    const cueDur = Math.max(0.05, active.end - active.start);
    wordIdx = Math.min(
      active.words.length - 1,
      Math.floor(((timeSec - active.start) / cueDur) * active.words.length)
    );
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
  const shotDur = Math.max(0.15, Number(shot.duration) || Number(spec.duration) || 3.0);
  const localT = Math.max(0, Math.min(shotDur, timeSec - shot.start));
  const u = localT / shotDur;
  const eased = easeInOutCubic(u);

  // Per-shot accent color (extracted from reference video or fallback to palette)
  const accentHex = shot.accentColor || basePalette.accent;
  const accentColor = new THREE.Color(accentHex);
  primaryMat.color.copy(accentColor);
  glowMat.emissive.copy(accentColor);
  rimLight.color.copy(accentColor);

  // Toggle active hero subject
  const activeSubjectKey = customModelLoaded
    ? "glb"
    : subjects[shot.subject]
      ? shot.subject
      : "knot";
  for (const [key, grp] of Object.entries(subjects)) {
    grp.visible = key === activeSubjectKey;
  }

  // Hero & ambient motion (modulated by ElevenLabs MP3 audio envelope when present)
  const energy = getAudioEnergy(timeSec);
  const pulse = 1.0 + energy * 0.14;
  heroRoot.scale.setScalar(pulse);
  glowMat.emissiveIntensity = 1.0 + energy * 0.9;
  primaryMat.emissiveIntensity = 0.2 + energy * 0.35;

  heroRoot.rotation.y = timeSec * 0.62;
  heroRoot.rotation.x = Math.sin(timeSec * 0.7) * 0.16;
  heroRoot.position.y = Math.sin(timeSec * 1.15) * 0.16;
  if (subjects.rings.visible) {
    subjects.rings.children.forEach((child, i) => {
      child.rotation.z = timeSec * (0.4 + i * 0.22) * (i % 2 === 0 ? 1 : -1);
    });
  }
  outerRing1.rotation.z = timeSec * 0.75;
  outerRing2.rotation.z = -timeSec * 0.45;
  ringGroup.rotation.y = timeSec * 0.2;
  stars.rotation.y = timeSec * 0.04;

  // Shot-director camera presets
  const baseDist = isPortrait ? 9.2 : 7.6;
  let radius = baseDist;
  let angle = -0.35 + eased * 0.7;
  let camY = isPortrait ? 1.0 : 0.75;
  let fov = baseFov;

  switch (shot.camera) {
    case "dolly-in":
      radius = baseDist * (1.12 - eased * 0.34);
      angle = -0.25 + eased * 0.35;
      break;
    case "orbit-right":
      radius = baseDist * 0.92;
      angle = -0.9 + eased * 1.8;
      camY = 0.8 + Math.sin(eased * Math.PI) * 0.55;
      break;
    case "orbit-left":
      radius = baseDist * 0.9;
      angle = 0.9 - eased * 1.8;
      camY = 0.95;
      break;
    case "push-low":
      radius = baseDist * (1.06 - eased * 0.28);
      angle = eased * 0.4;
      camY = -1.1 + eased * 0.5;
      break;
    case "crane-up":
      radius = baseDist * 0.98;
      angle = -0.3 + eased * 0.55;
      camY = -0.6 + eased * 2.6;
      break;
    case "pull-back":
      radius = baseDist * (0.72 + eased * 0.42);
      angle = 0.3 - eased * 0.55;
      break;
  }

  // Transitions at start of shot
  transitionEl.style.opacity = "0";
  if (shot.transition === "flash-soft" && localT < 0.22) {
    const k = 1 - localT / 0.22;
    transitionEl.style.background = "#ffffff";
    transitionEl.style.opacity = (k * 0.28).toFixed(3);
  } else if (shot.transition === "fade" && localT < 0.28) {
    const k = 1 - localT / 0.28;
    transitionEl.style.background = "#050814";
    transitionEl.style.opacity = (k * 0.72).toFixed(3);
  } else if (shot.transition === "zoom-punch" && localT < 0.25) {
    const k = 1 - localT / 0.25;
    fov = baseFov - k * 8.0;
  }

  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(angle) * radius, camY, Math.cos(angle) * radius);
  camera.lookAt(0, isPortrait ? -0.3 : -0.1, 0);

  // Update overlay & captions
  if (config.showSafeOverlay) {
    badgeEl.textContent = `${shot.id.toUpperCase()} · ${shot.camera.toUpperCase()}`;
    badgeEl.style.borderColor = accentHex;
    titleEl.textContent = shot.headline || config.title || "Antygravity Worker";
    subtitleEl.textContent = shot.subline || config.subtitle || "";
    metaEl.textContent = `${spec.width}×${spec.height} · ${spec.fps_str} fps · t=${timeSec.toFixed(2)}s / ${Number(spec.duration).toFixed(2)}s`;
  }
  updateCaptions(timeSec, accentHex);

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
};

async function initAssets() {
  if (config.hdrPath) {
    try {
      const hdr = await new HDRLoader().loadAsync(config.hdrPath);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmremGenerator.fromEquirectangular(hdr).texture;
      hdr.dispose();
    } catch (err) {
      console.warn("HDR load failed, using RoomEnvironment fallback:", err);
    }
  }
  if (config.modelPath) {
    try {
      const gltf = await new GLTFLoader().loadAsync(config.modelPath);
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.6 / maxDim;
      model.scale.setScalar(scale);
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center.multiplyScalar(scale));
      // Automatically restyle external Objaverse / Sketchfab GLB to match reference visual theme
      applyReferenceStyle(model, {
        styleMode: config.styleMode || "pbr-studio",
        accentHex: basePalette.accent,
        secondaryHex: "#" + new THREE.Color(basePalette.secondary).getHexString(),
        preserveColorWeight: Number(config.preserveColorWeight ?? 0.35),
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
