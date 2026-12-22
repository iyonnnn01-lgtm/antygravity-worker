import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Deterministic toon-shaded particle emitter (100% pure function of timeSec — zero Math.random()).
 * Presets: 'smoke_puff', 'dark_smoke', 'spray_foam', 'water_bubbles',
 * 'weld_sparks', 'fire_coals', 'rain_streaks', 'snowflakes', 'pressure_dots'.
 */

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRESETS = {
  smoke_puff:    { color: 0xe5e7eb, count: 14, size: 0.28, rise: 2.2, spread: 0.9, lifetime: 1.6, outline: true, shape: "sphere" },
  dark_smoke:    { color: 0x4b5563, count: 16, size: 0.3,  rise: 2.4, spread: 1.0, lifetime: 1.8, outline: true, shape: "sphere" },
  spray_foam:    { color: 0xdfc578, count: 18, size: 0.16, rise: 0.3, spread: 1.2, lifetime: 1.2, outline: true, shape: "sphere" },
  water_bubbles: { color: 0x93c5fd, count: 20, size: 0.09, rise: 2.1, spread: 0.8, lifetime: 1.4, outline: true, shape: "sphere" },
  weld_sparks:   { color: 0xfacc15, count: 24, size: 0.07, rise: -1.2,spread: 1.8, lifetime: 0.65,outline: false,shape: "box" },
  fire_coals:    { color: 0xf38112, count: 16, size: 0.14, rise: 1.4, spread: 0.85,lifetime: 0.9, outline: true, shape: "sphere" },
  rain_streaks:  { color: 0xbae6fd, count: 40, size: 0.04, rise: -9.0,spread: 6.5, lifetime: 0.9, outline: false,shape: "streak" },
  snowflakes:    { color: 0xffffff, count: 32, size: 0.08, rise: -1.6,spread: 6.0, lifetime: 3.0, outline: false,shape: "sphere" },
  pressure_dots: { color: 0xd93829, count: 18, size: 0.1,  rise: 1.8, spread: 1.1, lifetime: 1.0, outline: true, shape: "sphere" },
};

export function createParticleEmitter(presetName = "smoke_puff", overrides = {}) {
  const cfg = { ...(PRESETS[presetName] || PRESETS.smoke_puff), ...overrides };
  const rng = seeded(overrides.seed ?? 918273);
  const group = new THREE.Group();

  const geo =
    cfg.shape === "streak"
      ? new THREE.CylinderGeometry(cfg.size * 0.4, cfg.size * 0.4, cfg.size * 14, 5)
      : cfg.shape === "box"
        ? new THREE.BoxGeometry(cfg.size, cfg.size, cfg.size)
        : new THREE.SphereGeometry(cfg.size, 10, 8);
  const mat = createToonMaterial({ color: cfg.color, bands: 2 });

  const items = [];
  for (let i = 0; i < cfg.count; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    if (cfg.outline) addInkOutline(mesh, { hull: true, thickness: 0.08 });
    group.add(mesh);
    items.push({
      mesh,
      phase: rng(),
      ox: (rng() - 0.5) * 2 * cfg.spread,
      oz: (rng() - 0.5) * 2 * cfg.spread,
      driftX: (rng() - 0.5) * 0.8,
      driftZ: (rng() - 0.5) * 0.8,
    });
  }

  group.userData.update = (timeSec) => {
    const life = Math.max(0.2, cfg.lifetime);
    for (const p of items) {
      const u = (((timeSec / life) + p.phase) % 1 + 1) % 1;
      p.mesh.position.set(p.ox + p.driftX * u, cfg.rise * u, p.oz + p.driftZ * u);
      const s = cfg.shape === "streak" ? 1 : Math.sin(u * Math.PI) * 1.15 + 0.05;
      p.mesh.scale.setScalar(s);
    }
  };
  group.userData.update(0);
  return group;
}
