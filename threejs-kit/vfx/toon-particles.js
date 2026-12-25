import * as THREE from "three";
import {
  createToonMaterial,
  addInkOutline,
  CODEBRUH_INK_COLOR,
} from "../shaders/toon-outline.js";

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const _vel = new THREE.Vector3();

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export const PARTICLE_PRESETS = {
  smoke_puff: {
    motion: "smoke",
    shape: "puff",
    color: 0xf4f1ea,
    count: 14,
    size: 0.14,
    spread: 0.24,
    rise: 0.95,
    curl: 0.14,
    duration: 2.2,
    outlineScale: 0.065,
  },
  dark_smoke: {
    motion: "smoke",
    shape: "puff",
    color: 0x3b3736,
    count: 16,
    size: 0.16,
    spread: 0.26,
    rise: 1.15,
    curl: 0.18,
    duration: 2.5,
    outlineScale: 0.065,
  },
  spray_foam: {
    motion: "burst",
    shape: "sphere",
    color: 0xf7fbff,
    count: 20,
    size: 0.065,
    spread: 0.58,
    rise: 0.24,
    gravity: 0.45,
    duration: 1.15,
    outlineScale: 0.085,
  },
  water_bubbles: {
    motion: "bubble",
    shape: "sphere",
    color: 0x9be7ff,
    emissive: 0x1a5e7a,
    emissiveIntensity: 0.22,
    count: 16,
    size: 0.06,
    spread: 0.22,
    rise: 1.05,
    wobble: 0.09,
    duration: 2.0,
    outlineScale: 0.085,
  },
  weld_sparks: {
    motion: "spark",
    shape: "streak",
    color: 0xffd24a,
    altColor: 0xff7b22,
    emissive: 0xff9a1f,
    emissiveIntensity: 0.85,
    count: 22,
    size: 0.026,
    streakLength: 4.4,
    spread: 0.95,
    rise: 1.35,
    gravity: 3.2,
    duration: 0.85,
    outlineScale: 0.16,
  },
  fire_coals: {
    motion: "ember",
    shape: "ember",
    color: 0xff5a1f,
    altColor: 0xffc13b,
    emissive: 0xff4500,
    emissiveIntensity: 0.75,
    count: 18,
    size: 0.048,
    spread: 0.28,
    rise: 1.25,
    wobble: 0.1,
    duration: 1.8,
    outlineScale: 0.1,
  },
  rain_streaks: {
    motion: "rain",
    shape: "rain",
    color: 0xaad8ff,
    emissive: 0x4b8ec4,
    emissiveIntensity: 0.25,
    count: 28,
    size: 0.016,
    streakLength: 9.5,
    spread: 1.4,
    rise: 2.4,
    windX: 0.42,
    windZ: 0.12,
    duration: 0.65,
    outlineScale: 0.25,
  },
  snowflakes: {
    motion: "snow",
    shape: "flake",
    color: 0xf8fbff,
    emissive: 0xdbeeff,
    emissiveIntensity: 0.18,
    count: 24,
    size: 0.042,
    spread: 1.3,
    rise: 1.8,
    drift: 0.22,
    duration: 3.6,
    outlineScale: 0.1,
  },
  pressure_dots: {
    motion: "burst",
    shape: "dot",
    color: 0xffe45e,
    altColor: 0xff595e,
    count: 16,
    size: 0.055,
    spread: 0.65,
    rise: 0.16,
    gravity: 0.12,
    duration: 0.95,
    outlineScale: 0.095,
  },
};

function createParticleGeometry(cfg) {
  const s = cfg.size;
  switch (cfg.shape) {
    case "puff":
    case "sphere":
      return new THREE.IcosahedronGeometry(s, 1);
    case "dot":
      return new THREE.SphereGeometry(s, 10, 8);
    case "streak":
      return new THREE.BoxGeometry(s, s * (cfg.streakLength ?? 4.2), s);
    case "ember":
      return new THREE.OctahedronGeometry(s, 0);
    case "rain":
      return new THREE.CylinderGeometry(
        s * 0.45,
        s * 0.45,
        s * (cfg.streakLength ?? 9.0),
        5,
        1
      );
    case "flake":
      return new THREE.CylinderGeometry(s, s, s * 0.24, 6, 1);
    default:
      return new THREE.IcosahedronGeometry(s, 1);
  }
}

function buildToonMat(color, cfg) {
  const params = { color };
  if (cfg.emissive !== undefined) {
    params.emissive = cfg.emissive;
    params.emissiveIntensity = cfg.emissiveIntensity ?? 0.5;
  }
  return createToonMaterial(params);
}

export function createParticleEmitter(presetName = "smoke_puff", overrides = {}) {
  const resolvedPreset = PARTICLE_PRESETS[presetName] ? presetName : "smoke_puff";
  const cfg = {
    outline: true,
    loop: true,
    outlineColor: CODEBRUH_INK_COLOR,
    ...PARTICLE_PRESETS[resolvedPreset],
    ...overrides,
  };

  const seed =
    typeof cfg.seed === "number"
      ? cfg.seed >>> 0
      : hashString(`codebruh_vfx_${resolvedPreset}_${cfg.count}`);
  const rng = createRng(seed);

  const group = new THREE.Group();
  group.name = `particles_${resolvedPreset}`;

  const geometry = createParticleGeometry(cfg);
  const primaryMat = buildToonMat(cfg.color, cfg);
  const altMat =
    cfg.altColor !== undefined ? buildToonMat(cfg.altColor, cfg) : primaryMat;

  const extrude =
    typeof cfg.extrude === "number"
      ? cfg.extrude
      : THREE.MathUtils.clamp(
          cfg.size * (cfg.outlineScale ?? 0.08),
          0.004,
          0.012
        );

  const outlineOpts = {
    extrude,
    color: cfg.outlineColor,
    castShadow: false,
  };
  if (cfg.hull !== undefined) {
    outlineOpts.hull = cfg.hull;
  }

  const count = Math.max(1, Math.floor(cfg.count));
  const duration = Math.max(0.05, cfg.lifetime ?? cfg.duration);
  const particles = new Array(count);

  for (let i = 0; i < count; i++) {
    const mat = altMat !== primaryMat && rng() > 0.55 ? altMat : primaryMat;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (cfg.outline !== false) {
      addInkOutline(mesh, outlineOpts);
    }
    group.add(mesh);

    const theta = rng() * Math.PI * 2;
    const radial = 0.35 + 0.65 * Math.sqrt(rng());
    const dirX = Math.cos(theta);
    const dirZ = Math.sin(theta);

    const isField = cfg.motion === "rain" || cfg.motion === "snow";
    const x0 = isField
      ? (rng() - 0.5) * cfg.spread
      : dirX * cfg.spread * 0.16 * rng();
    const y0 = isField ? (rng() - 0.5) * 0.15 : (rng() - 0.5) * 0.04;
    const z0 = isField
      ? (rng() - 0.5) * cfg.spread
      : dirZ * cfg.spread * 0.16 * rng();

    const sparkSpeed = cfg.spread * (0.4 + 0.85 * rng());
    const vx = dirX * sparkSpeed;
    const vz = dirZ * sparkSpeed;
    const vy = cfg.rise * (0.65 + 0.7 * rng());

    particles[i] = {
      mesh,
      phase: (i + rng() * 0.65) / count,
      lifeScale: 0.82 + 0.36 * rng(),
      scale: 0.72 + 0.56 * rng(),
      x0,
      y0,
      z0,
      dirX,
      dirY: 0.25 + 0.95 * rng(),
      dirZ,
      radial,
      vx,
      vy,
      vz,
      speed: 0.75 + 0.5 * rng(),
      freq: 0.75 + 0.65 * rng(),
      curlPhase: rng() * Math.PI * 2,
      rotX: rng() * Math.PI * 2,
      rotY: rng() * Math.PI * 2,
      rotZ: rng() * Math.PI * 2,
      spinX: (rng() - 0.5) * 2.4,
      spinY: (rng() - 0.5) * 2.8,
      spinZ: (rng() - 0.5) * 2.4,
    };
  }

  const update = (timeSec = 0) => {
    const t = Number.isFinite(timeSec) ? timeSec : 0;
    const motion = cfg.motion;
    const g = cfg.gravity ?? 2.8;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const mesh = p.mesh;
      const lifeDur = duration * p.lifeScale;

      let u;
      if (cfg.loop !== false) {
        const raw = t / lifeDur + p.phase;
        u = raw - Math.floor(raw);
      } else {
        u = t / lifeDur - p.phase;
        if (u < 0 || u >= 1) {
          mesh.visible = false;
          continue;
        }
      }

      if (motion === "smoke") {
        const riseProgress = 0.15 * u + 0.85 * Math.pow(u, 0.85);
        const curlAmp = (cfg.curl ?? 0.15) * (0.25 + 0.75 * u);
        const curlAngle = u * Math.PI * 2.0 * p.freq + p.curlPhase;

        mesh.position.set(
          p.x0 + p.dirX * cfg.spread * u * 0.55 + Math.sin(curlAngle) * curlAmp,
          p.y0 + cfg.rise * riseProgress,
          p.z0 +
            p.dirZ * cfg.spread * u * 0.55 +
            Math.cos(curlAngle * 0.85 + p.curlPhase) * curlAmp * 0.7
        );

        const expand =
          0.25 +
          0.9 * Math.sin(Math.min(u / 0.65, 1) * (Math.PI * 0.5));
        const shrink = 1.0 - smoothstep(0.68, 1.0, u);
        const s = p.scale * expand * shrink;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          mesh.scale.setScalar(s);
          mesh.rotation.set(
            p.rotX + u * p.spinX * 0.65,
            p.rotY + u * p.spinY * 0.75,
            p.rotZ + u * p.spinZ * 0.65
          );
        }
      } else if (motion === "spark") {
        const x = p.x0 + p.vx * u;
        const y = p.y0 + p.vy * u - 0.5 * g * u * u;
        const z = p.z0 + p.vz * u;
        mesh.position.set(x, y, z);

        const dx = p.vx;
        const dy = p.vy - g * u;
        const dz = p.vz;
        const speed = Math.hypot(dx, dy, dz);

        const env =
          smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.66, 1.0, u));
        const s = p.scale * env;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          if (speed > 1e-4) {
            _vel.set(dx / speed, dy / speed, dz / speed);
            mesh.quaternion.setFromUnitVectors(UP_AXIS, _vel);
          }
          const stretch = THREE.MathUtils.clamp(speed / 1.35, 0.55, 1.5);
          mesh.scale.set(s, s * stretch, s);
        }
      } else if (motion === "ember") {
        const wobble = cfg.wobble ?? 0.1;
        const ang = u * Math.PI * 3.0 * p.freq + p.curlPhase;

        mesh.position.set(
          p.x0 + p.dirX * cfg.spread * u * 0.5 + Math.sin(ang) * wobble,
          p.y0 + cfg.rise * u * (0.85 + 0.3 * p.speed),
          p.z0 +
            p.dirZ * cfg.spread * u * 0.5 +
            Math.cos(ang * 0.83 + p.curlPhase) * wobble
        );

        const flicker =
          0.76 + 0.3 * Math.sin(t * (10.0 + p.freq * 7.5) + p.curlPhase * 5.0);
        const env =
          smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.72, 1.0, u));
        const s = p.scale * env * flicker;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          mesh.scale.setScalar(s);
          mesh.rotation.set(
            p.rotX + u * p.spinX * 2.2,
            p.rotY + u * p.spinY * 2.2,
            p.rotZ + u * p.spinZ * 2.2
          );
        }
      } else if (motion === "bubble") {
        const wobble = cfg.wobble ?? 0.09;
        const wobPhase = u * Math.PI * 4.0 * p.freq + p.curlPhase;
        const wobAmp = wobble * (0.35 + 0.65 * u);

        mesh.position.set(
          p.x0 + Math.sin(wobPhase) * wobAmp,
          p.y0 + cfg.rise * (0.2 * u + 0.8 * Math.pow(u, 1.15)),
          p.z0 + Math.cos(wobPhase * 0.8 + p.rotY) * wobAmp
        );

        const env =
          smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.86, 1.0, u));
        const base = p.scale * env;

        mesh.visible = base > 0.01;
        if (mesh.visible) {
          const squash = Math.sin(wobPhase * 1.5 + p.rotX) * 0.15;
          mesh.scale.set(
            base * (1.0 - squash * 0.5),
            base * (1.0 + squash),
            base * (1.0 - squash * 0.5)
          );
          mesh.rotation.set(0, p.rotY + u * p.spinY * 0.4, 0);
        }
      } else if (motion === "rain") {
        const windX = cfg.windX ?? 0.4;
        const windZ = cfg.windZ ?? 0.1;

        mesh.position.set(
          p.x0 + windX * (u - 0.5),
          p.y0 + cfg.rise * (0.5 - u),
          p.z0 + windZ * (u - 0.5)
        );

        const env =
          smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.88, 1.0, u));
        const s = p.scale * env;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          _vel.set(windX, -cfg.rise, windZ).normalize();
          mesh.quaternion.setFromUnitVectors(UP_AXIS, _vel);
          mesh.scale.setScalar(s);
        }
      } else if (motion === "snow") {
        const drift = cfg.drift ?? 0.22;
        const m1 = u * Math.PI * 2.0 * p.freq + p.curlPhase;
        const m2 = u * Math.PI * 3.3 * p.freq + p.rotZ;

        mesh.position.set(
          p.x0 + (Math.sin(m1) * 0.7 + Math.sin(m2) * 0.3) * drift,
          p.y0 + cfg.rise * (0.5 - u),
          p.z0 + (Math.cos(m1 * 0.85) * 0.7 + Math.cos(m2 * 0.9) * 0.3) * drift
        );

        const env =
          smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.82, 1.0, u));
        const s = p.scale * env;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          mesh.scale.setScalar(s);
          mesh.rotation.set(
            p.rotX + u * p.spinX,
            p.rotY + u * p.spinY,
            p.rotZ + u * p.spinZ
          );
        }
      } else {
        // burst: spray_foam, pressure_dots
        const burstEase = 1.0 - Math.pow(1.0 - u, 3);
        const settleDrop = 0.5 * (cfg.gravity ?? 0.25) * u * u;

        mesh.position.set(
          p.x0 + p.dirX * cfg.spread * p.radial * burstEase,
          p.y0 + p.dirY * cfg.rise * burstEase - settleDrop,
          p.z0 + p.dirZ * cfg.spread * p.radial * burstEase
        );

        const pop = smoothstep(0.0, 0.12, u);
        const settle = 1.0 - smoothstep(0.68, 1.0, u);
        const s = p.scale * (0.35 + 0.65 * pop) * settle;

        mesh.visible = s > 0.01;
        if (mesh.visible) {
          mesh.scale.setScalar(s);
          mesh.rotation.set(
            p.rotX + u * p.spinX,
            p.rotY + u * p.spinY,
            p.rotZ + u * p.spinZ
          );
        }
      }
    }
  };

  group.userData.preset = resolvedPreset;
  group.userData.config = cfg;
  group.userData.update = update;
  group.userData.update(0);

  return group;
}
