import * as THREE from "three";

/**
 * Deterministic procedural CanvasTexture generators & soft contact shadows
 * so NO large surface (>10% viewport) ever reads as a flat untextured blockout.
 * All generators use a seeded PRNG (zero Math.random()) for deterministic multi-shard renders.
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

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function shiftHex(hex, d) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + d)},${clamp(g + d)},${clamp(b + d)})`;
}

/**
 * Wood plank texture (cedar/oak fence slats, workbench tabletops, indoor floors).
 */
export function createWoodPlankTexture({
  base = "#caa074",
  seam = "#5a4230",
  planks = 4,
  vertical = false,
  repeatX = 1,
  repeatY = 1,
  seed = 101,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  const plankSpan = size / planks;
  for (let i = 0; i < planks; i++) {
    const tint = (rng() - 0.5) * 24;
    ctx.fillStyle = shiftHex(base, tint);
    if (vertical) ctx.fillRect(i * plankSpan, 0, plankSpan, size);
    else ctx.fillRect(0, i * plankSpan, size, plankSpan);

    // Subtle organic wavy grain lines
    const grainCount = 18;
    for (let g = 0; g < grainCount; g++) {
      ctx.beginPath();
      const offset = (g + 0.5 + (rng() - 0.5) * 0.6) * (plankSpan / grainCount);
      const amp = 2 + rng() * 4.5;
      const freq = 0.014 + rng() * 0.018;
      const phase = rng() * Math.PI * 2;
      ctx.strokeStyle = g % 3 === 0 ? "rgba(68,46,28,0.20)" : "rgba(255,244,225,0.10)";
      ctx.lineWidth = 1.2 + rng() * 1.4;
      for (let t = 0; t <= size; t += 16) {
        const w = offset + Math.sin(t * freq + phase) * amp;
        const x = vertical ? i * plankSpan + w : t;
        const y = vertical ? t : i * plankSpan + w;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Occasional wood knot
    if (rng() > 0.45) {
      const kx = vertical ? i * plankSpan + (0.28 + rng() * 0.44) * plankSpan : (0.15 + rng() * 0.7) * size;
      const ky = vertical ? (0.15 + rng() * 0.7) * size : i * plankSpan + (0.28 + rng() * 0.44) * plankSpan;
      ctx.strokeStyle = "rgba(62,40,22,0.24)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(kx, ky, vertical ? 6 : 16, vertical ? 16 : 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp plank seam + highlight bevel
    ctx.strokeStyle = seam;
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(i * plankSpan, 0);
      ctx.lineTo(i * plankSpan, size);
    } else {
      ctx.moveTo(0, i * plankSpan);
      ctx.lineTo(size, i * plankSpan);
    }
    ctx.stroke();
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Interlocking running-bond patio stone pavers.
 */
export function createPaverTexture({
  colors = ["#d2c2ac", "#c6b59d", "#dacab5", "#bba890"],
  mortar = "#7c6b58",
  rows = 6,
  cols = 4,
  repeatX = 2,
  repeatY = 3,
  seed = 202,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);

  const rh = size / rows;
  const cw = size / cols;
  const gap = 5;

  for (let r = 0; r < rows; r++) {
    const stagger = r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + stagger + gap * 0.5;
      const y = r * rh + gap * 0.5;
      const w = cw - gap;
      const h = rh - gap;
      const base = colors[Math.floor(rng() * colors.length)];
      ctx.fillStyle = shiftHex(base, (rng() - 0.5) * 14);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();

      // Top-edge warm bevel highlight
      ctx.fillStyle = "rgba(255,248,236,0.16)";
      ctx.fillRect(x + 4, y + 3, w - 8, 4);

      // Subtle mineral speckles
      for (let s = 0; s < 14; s++) {
        ctx.fillStyle = rng() > 0.5 ? "rgba(62,48,36,0.12)" : "rgba(255,250,240,0.14)";
        ctx.fillRect(x + rng() * w, y + rng() * h, 2 + rng() * 3, 2 + rng() * 3);
      }
    }
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Sunlit olive-sage backyard lawn with dappled patches & blade tufts.
 */
export function createGrassTexture({
  base = "#7b9453",
  dark = "#688244",
  light = "#8fa864",
  repeatX = 6,
  repeatY = 6,
  seed = 303,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Soft dappled lawn patches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rng() > 0.45 ? dark : light;
    ctx.globalAlpha = 0.22 + rng() * 0.16;
    ctx.beginPath();
    ctx.ellipse(rng() * size, rng() * size, 24 + rng() * 48, 16 + rng() * 32, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Hand-drawn subtle grass-blade clusters
  for (let t = 0; t < 150; t++) {
    const bx = rng() * size;
    const by = rng() * size;
    ctx.strokeStyle = rng() > 0.35 ? "rgba(62,86,36,0.34)" : "rgba(176,198,120,0.30)";
    ctx.lineWidth = 2;
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(bx + b * 4, by);
      ctx.quadraticCurveTo(bx + b * 6, by - 7, bx + b * 9 + (rng() - 0.5) * 4, by - 12 - rng() * 6);
      ctx.stroke();
    }
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Workshop pegboard wall texture with staggered hole grid.
 */
export function createPegboardTexture({
  base = "#d6c8b2",
  hole = "#6e5d4a",
  repeatX = 3,
  repeatY = 2,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Faint board grain / warmth noise
  const rng = seeded(404);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(110,90,70,0.05)" : "rgba(255,250,240,0.07)";
    ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 6, 3 + rng() * 6);
  }

  const step = 42.66;
  for (let y = step * 0.5; y < size; y += step) {
    for (let x = step * 0.5; x < size; x += step) {
      // Subtle highlight rim underneath hole
      ctx.fillStyle = "rgba(255,250,240,0.32)";
      ctx.beginPath();
      ctx.arc(x, y + 1.5, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.arc(x, y, 4.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Teal-green workshop self-healing cutting mat with 1cm grid lines.
 */
export function createCuttingMatTexture({
  base = "#3b765b",
  line = "rgba(232,248,240,0.42)",
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const cells = 12;
  const step = size / cells;
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  // Outer thick border frame
  ctx.strokeStyle = "rgba(240,252,245,0.75)";
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  return finalizeTexture(cv, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}

/**
 * Weathered brick / masonry wall texture for urban facades.
 */
export function createBrickTexture({
  colors = ["#a46c56", "#975f4a", "#b07860", "#8d5744"],
  mortar = "#6c655d",
  rows = 12,
  cols = 6,
  repeatX = 3,
  repeatY = 2,
  seed = 505,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);

  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const stagger = r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = shiftHex(colors[Math.floor(rng() * colors.length)], (rng() - 0.5) * 18);
      ctx.fillRect(c * cw + stagger + 2, r * rh + 2, cw - 4, rh - 4);
      if (rng() > 0.55) {
        ctx.fillStyle = "rgba(40,32,26,0.10)";
        ctx.fillRect(c * cw + stagger + 2, r * rh + 2, cw - 4, 6);
      }
    }
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Warm-grey concrete sidewalk slabs with speckles & expansion joints.
 */
export function createConcreteSlabTexture({
  colors = ["#c7c1b6", "#beb8ac", "#cfc9be"],
  joint = "#7d776d",
  grid = 2,
  repeatX = 4,
  repeatY = 3,
  seed = 606,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  const cell = size / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }
  for (let s = 0; s < 700; s++) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(80,74,66,0.10)" : "rgba(255,252,246,0.14)";
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 3, 2 + rng() * 3);
  }
  ctx.strokeStyle = joint;
  ctx.lineWidth = 4;
  for (let i = 0; i <= grid; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Radial motion-blur disc texture for spinning drone/fan propellers.
 */
export function createPropBlurTexture({ color = "#d6dde6" } = {}) {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, cx - 6);
  grad.addColorStop(0.0, "rgba(255,255,255,0.0)");
  grad.addColorStop(0.25, "rgba(210,220,232,0.20)");
  grad.addColorStop(0.82, "rgba(210,220,232,0.42)");
  grad.addColorStop(0.96, "rgba(42,34,28,0.28)");
  grad.addColorStop(1.0, "rgba(42,34,28,0.0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, cx - 4, 0, Math.PI * 2);
  ctx.fill();

  // Subtle spinning streak arcs
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 5;
  for (let i = 0; i < 6; i++) {
    const a0 = i * (Math.PI / 3);
    ctx.beginPath();
    ctx.arc(cx, cy, cx * (0.48 + (i % 3) * 0.16), a0, a0 + 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(cv, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}

let cachedShadowTex = null;

/**
 * Soft radial ground contact shadow decal (prevents floating-character look!).
 */
export function createContactShadowDecal({ radiusX = 0.85, radiusZ = 0.65, opacity = 0.34, y = 0.015 } = {}) {
  if (!cachedShadowTex) {
    const size = 128;
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, "rgba(42,32,24,0.92)");
    g.addColorStop(0.55, "rgba(42,32,24,0.45)");
    g.addColorStop(1.0, "rgba(42,32,24,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    cachedShadowTex = new THREE.CanvasTexture(cv);
    cachedShadowTex.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2),
    new THREE.MeshBasicMaterial({ map: cachedShadowTex, transparent: true, opacity, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.name = "__contact_shadow";
  return mesh;
}

/**
 * codebruh-style plaid flannel CanvasTexture for human shirts.
 */
export function createPlaidFlannelTexture({
  base = "#b84a32",
  band = "rgba(58,31,26,0.44)",
  stripe = "rgba(24,14,12,0.52)",
  accent = "rgba(235,200,170,0.22)",
  repeatX = 2,
  repeatY = 2,
} = {}) {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  for (let p = 0; p < size; p += step) {
    ctx.fillStyle = band;
    ctx.fillRect(p, 0, 22, size);
    ctx.fillRect(0, p, size, 22);

    ctx.fillStyle = stripe;
    ctx.fillRect(p + 36, 0, 4, size);
    ctx.fillRect(0, p + 36, size, 4);

    ctx.fillStyle = accent;
    ctx.fillRect(p + 48, 0, 2, size);
    ctx.fillRect(0, p + 48, size, 2);
  }
  return finalizeTexture(cv, { repeatX, repeatY });
}

/**
 * Seamless texture-driven Tiger coat (tangerine #e87d1e, charcoal stripes #1c1b1a, cream belly #f2efe9).
 * Eliminates z-fighting torus collar rings completely!
 */
export function createTigerCoatTexture({
  coat = "#e87d1e",
  stripe = "#1c1b1a",
  belly = "#f2efe9",
  includeBelly = true,
  seed = 777,
} = {}) {
  const size = 512;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");
  const rng = seeded(seed);

  ctx.fillStyle = coat;
  ctx.fillRect(0, 0, size, size);

  // Cream-white underbelly band along lower UV region
  if (includeBelly) {
    ctx.fillStyle = belly;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);
    // Soft organic fur edge transition
    for (let x = 0; x < size; x += 18) {
      ctx.beginPath();
      ctx.arc(x, size * 0.72, 12 + rng() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Organic tapered vertical tiger stripes descending from dorsal spine (top)
  ctx.fillStyle = stripe;
  const stripeCount = 9;
  for (let i = 0; i < stripeCount; i++) {
    const cx = (i + 0.5) * (size / stripeCount) + (rng() - 0.5) * 14;
    const w = 13 + rng() * 10;
    const h = size * (includeBelly ? 0.54 + rng() * 0.16 : 0.72 + rng() * 0.2);

    ctx.beginPath();
    ctx.moveTo(cx - w * 0.5, 0);
    ctx.quadraticCurveTo(cx + (rng() - 0.5) * 20, h * 0.48, cx + (rng() - 0.5) * 8, h);
    ctx.quadraticCurveTo(cx + (rng() - 0.5) * 18, h * 0.48, cx + w * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Occasional forked secondary branch (authentic tiger coat look)
    if (i % 2 === 0) {
      const fx = cx + (rng() > 0.5 ? 1 : -1) * (16 + rng() * 10);
      const fy = size * (0.16 + rng() * 0.18);
      ctx.beginPath();
      ctx.moveTo(cx, fy);
      ctx.quadraticCurveTo(fx, fy + 45, fx + (rng() - 0.5) * 8, fy + 95);
      ctx.quadraticCurveTo(cx + (fx - cx) * 0.4, fy + 48, cx, fy + 16);
      ctx.closePath();
      ctx.fill();
    }
  }
  return finalizeTexture(cv, { repeatX: 1, repeatY: 1 });
}

/**
 * Tiger tail ringed texture (8 bold charcoal rings ending in solid black tip).
 */
export function createTigerTailTexture({ coat = "#e87d1e", stripe = "#1c1b1a" } = {}) {
  const size = 256;
  const cv = document.createElement("canvas");
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = coat;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = stripe;
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    const x = (i + 0.35) * (size / (bands + 1));
    ctx.fillRect(x, 0, 12, size);
  }
  // Solid black tail tip (right edge of UV U axis)
  ctx.fillRect(size * 0.87, 0, size * 0.13, size);
  return finalizeTexture(cv, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}
