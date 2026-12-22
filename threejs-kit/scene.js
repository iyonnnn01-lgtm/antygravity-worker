import * as THREE from "three";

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
  subtitle: "Three.js r188 Cloud Render Kit",
  palette: "cyan-dark",
  showSafeOverlay: true,
};

const palette = PALETTES[config.palette] || PALETTES["cyan-dark"];

// Update overlay text
const overlayEl = document.getElementById("overlay");
if (!config.showSafeOverlay) {
  overlayEl.style.display = "none";
} else {
  document.getElementById("title").textContent = config.title || "Antygravity Worker";
  document.getElementById("subtitle").textContent = config.subtitle || "";
  document.getElementById("badge").style.borderColor = palette.accent;
  document.getElementById("meta").textContent = `${spec.width}×${spec.height} · ${spec.fps_str} fps · ${Number(spec.duration).toFixed(2)}s`;
}

// Renderer (preserveDrawingBuffer ensures clean frame capture)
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
renderer.toneMappingExposure = 1.15;

// Scene & fog
const scene = new THREE.Scene();
scene.background = new THREE.Color(palette.bg);
scene.fog = new THREE.FogExp2(palette.fog, 0.055);

// Camera sized strictly to reference aspect ratio
const isPortrait = spec.height > spec.width;
const camera = new THREE.PerspectiveCamera(isPortrait ? 52 : 42, spec.width / spec.height, 0.1, 100);

// Studio 3-point lighting
const ambient = new THREE.HemisphereLight(0xcfe8ff, 0x0b0f1e, 0.9);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
keyLight.position.set(5, 7, 6);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(palette.secondary, 1.8);
fillLight.position.set(-6, 1.5, 4);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(palette.rim, 2.6);
rimLight.position.set(0, 4, -7);
scene.add(rimLight);

// Hero centerpiece group
const heroGroup = new THREE.Group();
scene.add(heroGroup);

const coreGeo = new THREE.TorusKnotGeometry(1.1, 0.34, 220, 32, 2, 3);
const coreMat = new THREE.MeshPhysicalMaterial({
  color: palette.primary,
  metalness: 0.72,
  roughness: 0.18,
  clearcoat: 0.9,
  clearcoatRoughness: 0.12,
  emissive: palette.secondary,
  emissiveIntensity: 0.22,
});
const coreMesh = new THREE.Mesh(coreGeo, coreMat);
heroGroup.add(coreMesh);

// Orbital rings
const ringGroup = new THREE.Group();
scene.add(ringGroup);

const ring1 = new THREE.Mesh(
  new THREE.TorusGeometry(2.35, 0.028, 16, 128),
  new THREE.MeshStandardMaterial({
    color: palette.rim,
    emissive: palette.primary,
    emissiveIntensity: 0.9,
    metalness: 0.6,
    roughness: 0.2,
  })
);
ring1.rotation.x = Math.PI * 0.38;
ringGroup.add(ring1);

const ring2 = new THREE.Mesh(
  new THREE.TorusGeometry(2.9, 0.018, 12, 128),
  new THREE.MeshStandardMaterial({
    color: palette.secondary,
    emissive: palette.secondary,
    emissiveIntensity: 0.85,
    metalness: 0.5,
    roughness: 0.3,
  })
);
ring2.rotation.x = -Math.PI * 0.28;
ring2.rotation.y = Math.PI * 0.18;
ringGroup.add(ring2);

// Deterministic seeded starfield (no unseeded Math.random)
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
const particleCount = 600;
const positions = new Float32Array(particleCount * 3);
for (let i = 0; i < particleCount; i++) {
  const radius = 5.5 + rng() * 16;
  const theta = rng() * Math.PI * 2;
  const phi = Math.acos(2 * rng() - 1);
  positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
  positions[i * 3 + 1] = radius * Math.cos(phi) * 0.7;
  positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
const starMat = new THREE.PointsMaterial({
  color: 0xe0f2fe,
  size: 0.06,
  transparent: true,
  opacity: 0.85,
});
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// Subtle grid floor for spatial depth & scale
const grid = new THREE.GridHelper(32, 32, palette.primary, 0x1e293b);
grid.position.y = -3.1;
grid.material.transparent = true;
grid.material.opacity = 0.28;
scene.add(grid);

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Pure deterministic render function keyed strictly by timeline time (seconds)
window.__renderAt = function (timeSec) {
  const duration = Math.max(0.5, Number(spec.duration) || 3.0);
  const progress = Math.min(1, Math.max(0, timeSec / duration));
  const eased = easeInOutCubic(progress);

  // Subtle hero motion
  heroGroup.rotation.y = timeSec * 0.58;
  heroGroup.rotation.x = Math.sin(timeSec * 0.65) * 0.18;
  heroGroup.position.y = Math.sin(timeSec * 1.1) * 0.16;

  // Orbital rings counter-rotation
  ring1.rotation.z = timeSec * 0.72;
  ring2.rotation.z = -timeSec * 0.44;
  ringGroup.rotation.y = timeSec * 0.22;

  stars.rotation.y = timeSec * 0.05;

  // Shot-director sealed camera move: smooth dolly-in + gentle arc
  const startRadius = isPortrait ? 9.6 : 8.2;
  const endRadius = isPortrait ? 6.8 : 5.6;
  const radius = startRadius + (endRadius - startRadius) * eased;
  const angle = -0.35 + eased * 0.72;
  const camY = (isPortrait ? 1.1 : 0.8) + Math.sin(eased * Math.PI) * 0.45;

  camera.position.set(Math.sin(angle) * radius, camY, Math.cos(angle) * radius);
  camera.lookAt(0, isPortrait ? -0.35 : -0.15, 0);

  renderer.render(scene, camera);
};

// Frame 0 is the poster: render immediately before signalling ready
window.__renderAt(0);
window.__kitReady = true;
