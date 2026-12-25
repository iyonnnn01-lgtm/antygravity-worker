import * as THREE from "three";

function makeCanvas(width, height = width) {
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  throw new Error("Procedural texture generation requires document or OffscreenCanvas.");
}

function seeded(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  let h = String(hex).replace(/^#/, "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function shiftHex(hex, d, dg = d, db = d) {
  const { r, g, b } = hexToRgb(hex);
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${toHex(r + d)}${toHex(g + dg)}${toHex(b + db)}`;
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodPlankTexture({
  base = "#caa074",
  seam = "#5a4230",
  planks = 4,
  vertical = false,
  repeatX = 1,
  repeatY = 1,
  seed = 101,
} = {}) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(seed);
  const plankH = S / planks;

  ctx.save();
  if (vertical) {
    ctx.translate(S, 0);
    ctx.rotate(Math.PI / 2);
  }

  for (let i = 0; i < planks; i++) {
    const y0 = i * plankH;
    const warm = (rng() - 0.5) * 18;
    const lum = (rng() - 0.5) * 16;
    const plankCol = shiftHex(base, lum + warm * 0.55, lum, lum - warm * 0.65);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, S, plankH);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, y0, 0, y0 + plankH);
    grad.addColorStop(0, shiftHex(plankCol, 8, 6, 3));
    grad.addColorStop(0.55, plankCol);
    grad.addColorStop(1, shiftHex(plankCol, -9, -10, -8));
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, S, plankH);

    const lines = 15;
    for (let g = 0; g < lines; g++) {
      const gy = y0 + ((g + 0.5) / lines) * plankH + (rng() - 0.5) * 4;
      const f1 = 1 + Math.floor(rng() * 2);
      const f2 = f1 + 1 + Math.floor(rng() * 2);
      const p1 = rng() * Math.PI * 2;
      const p2 = rng() * Math.PI * 2;
      const a1 = 1.6 + rng() * 3.4;
      const a2 = 0.7 + rng() * 1.6;
      const isLight = rng() > 0.74;
      ctx.strokeStyle = isLight
        ? rgba(shiftHex(plankCol, 18, 14, 8), 0.24 + rng() * 0.14)
        : rgba(shiftHex(plankCol, -24, -26, -22), 0.18 + rng() * 0.2);
      ctx.lineWidth = isLight ? 1.1 : 1.1 + rng() * 1.4;
      ctx.beginPath();
      for (let step = 0; step <= 64; step++) {
        const t = step / 64;
        const x = t * S;
        const y = gy + a1 * Math.sin(t * Math.PI * 2 * f1 + p1) + a2 * Math.sin(t * Math.PI * 2 * f2 + p2);
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    if (rng() < 0.58) {
      const kx = (0.18 + rng() * 0.64) * S;
      const ky = y0 + (0.28 + rng() * 0.44) * plankH;
      const rx = 10 + rng() * 10;
      const ry = 3.8 + rng() * 3.2;
      for (let ring = 3; ring >= 1; ring--) {
        ctx.strokeStyle = rgba(shiftHex(seam, -6), 0.28 + (3 - ring) * 0.14);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(kx, ky, rx * (ring / 3), ry * (ring / 3), (rng() - 0.5) * 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(shiftHex(seam, -18), 0.65);
      ctx.beginPath();
      ctx.ellipse(kx, ky, rx * 0.28, ry * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const jx = Math.round((((i * 0.37 + 0.17 + rng() * 0.1) % 0.72) + 0.14) * S);
    const jGrad = ctx.createLinearGradient(jx - 18, 0, jx + 18, 0);
    jGrad.addColorStop(0, "rgba(0,0,0,0)");
    jGrad.addColorStop(0.5, rgba(seam, 0.22));
    jGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = jGrad;
    ctx.fillRect(jx - 18, y0, 36, plankH);

    ctx.fillStyle = seam;
    ctx.fillRect(jx - 1, y0, 2.2, plankH);
    ctx.fillStyle = "rgba(255,244,226,0.26)";
    ctx.fillRect(jx + 1.4, y0, 1.8, plankH);

    for (const nx of [jx - 11, jx + 12]) {
      for (const ny of [y0 + plankH * 0.27, y0 + plankH * 0.73]) {
        ctx.fillStyle = rgba(shiftHex(seam, -24), 0.82);
        ctx.beginPath();
        ctx.arc(nx, ny, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,248,236,0.34)";
        ctx.beginPath();
        ctx.arc(nx - 0.7, ny - 0.7, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = "rgba(255,246,230,0.28)";
    ctx.fillRect(0, y0 + 2, S, 2.5);
    ctx.fillStyle = rgba(seam, 0.34);
    ctx.fillRect(0, y0 + plankH - 4.5, S, 2.5);
    ctx.fillStyle = seam;
    ctx.fillRect(0, y0, S, 1.5);
    ctx.fillRect(0, y0 + plankH - 1.5, S, 1.5);
    ctx.restore();
  }

  ctx.restore();
  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createPaverTexture({
  colors = ["#d2c2ac", "#c6b59d", "#dacab5", "#bba890"],
  mortar = "#7c6b58",
  rows = 6,
  cols = 4,
  repeatX = 2,
  repeatY = 3,
  seed = 202,
} = {}) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(seed);
  const rowH = S / rows;
  const colW = S / cols;
  const gap = Math.max(4, Math.round(S / 96));

  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() > 0.5 ? rgba(shiftHex(mortar, 18), 0.25) : rgba(shiftHex(mortar, -20), 0.28);
    ctx.fillRect(rng() * S, rng() * S, 2, 2);
  }

  const drawStone = (x, y, w, h, stone) => {
    ctx.save();
    roundRectPath(ctx, x, y + 2, w, h, 5);
    ctx.fillStyle = "rgba(32,24,18,0.28)";
    ctx.fill();

    roundRectPath(ctx, x, y, w, h, 5);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, shiftHex(stone.col, 10, 8, 5));
    g.addColorStop(0.55, stone.col);
    g.addColorStop(1, shiftHex(stone.col, -12, -12, -10));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = "rgba(255,248,236,0.36)";
    ctx.fillRect(x, y, w, 3.2);
    ctx.fillRect(x, y, 2.2, h);
    ctx.fillStyle = "rgba(52,40,30,0.28)";
    ctx.fillRect(x, y + h - 3.6, w, 3.6);

    for (const sp of stone.speckles) {
      ctx.fillStyle = sp.light ? "rgba(255,250,240,0.32)" : "rgba(68,56,46,0.26)";
      ctx.beginPath();
      ctx.arc(x + sp.u * w, y + sp.v * h, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (stone.chip) {
      const cx = stone.chip.right ? x + w : x;
      const cy = stone.chip.bottom ? y + h : y;
      const dx = stone.chip.right ? -1 : 1;
      const dy = stone.chip.bottom ? -1 : 1;
      ctx.fillStyle = mortar;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx * stone.chip.a, cy);
      ctx.lineTo(cx + dx * stone.chip.b * 0.45, cy + dy * stone.chip.b * 0.55);
      ctx.lineTo(cx, cy + dy * stone.chip.b);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = 0; c < cols; c++) {
      const baseCol = colors[Math.floor(rng() * colors.length)];
      const delta = (rng() - 0.5) * 14;
      const stone = {
        col: shiftHex(baseCol, delta, delta * 0.9, delta * 0.8),
        speckles: Array.from({ length: 14 }, () => ({
          u: 0.08 + rng() * 0.84,
          v: 0.1 + rng() * 0.8,
          r: 0.8 + rng() * 1.4,
          light: rng() > 0.55,
        })),
        chip: rng() < 0.42
          ? { right: rng() > 0.5, bottom: rng() > 0.5, a: 4 + rng() * 5, b: 4 + rng() * 5 }
          : null,
      };
      const x = c * colW + offset + gap * 0.5;
      const y = r * rowH + gap * 0.5;
      const w = colW - gap;
      const h = rowH - gap;
      drawStone(x, y, w, h, stone);
      if (x + w > S) drawStone(x - S, y, w, h, stone);
    }
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createGrassTexture({
  base = "#7b9453",
  dark = "#688244",
  light = "#8fa864",
  repeatX = 6,
  repeatY = 6,
  seed = 303,
} = {}) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(seed);

  const wrapDraw = (x, y, pad, draw) => {
    for (const ox of [-S, 0, S]) {
      if (x + ox < -pad || x + ox > S + pad) continue;
      for (const oy of [-S, 0, S]) {
        if (y + oy < -pad || y + oy > S + pad) continue;
        draw(x + ox, y + oy);
      }
    }
  };

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 42; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 30 + rng() * 56;
    const pick = rng();
    const col = pick < 0.45 ? dark : pick < 0.82 ? light : shiftHex(light, 16, 12, -4);
    const alpha = 0.24 + rng() * 0.2;
    wrapDraw(x, y, r, (wx, wy) => {
      const grad = ctx.createRadialGradient(wx, wy, r * 0.1, wx, wy, r);
      grad.addColorStop(0, rgba(col, alpha));
      grad.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wx, wy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 145; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const blades = 3 + Math.floor(rng() * 3);
    const tone = rng();
    const col = tone < 0.42 ? shiftHex(dark, -10) : tone < 0.78 ? shiftHex(light, 8, 8, -2) : shiftHex(light, 22, 18, -6);
    const specs = Array.from({ length: blades }, (_, k) => ({
      dx: (k - (blades - 1) * 0.5) * 3.4,
      lean: (rng() - 0.5) * 9,
      h: 7 + rng() * 9,
    }));
    wrapDraw(x, y, 18, (wx, wy) => {
      ctx.strokeStyle = rgba(col, 0.78);
      ctx.lineWidth = 1.45;
      ctx.lineCap = "round";
      for (const b of specs) {
        ctx.beginPath();
        ctx.moveTo(wx + b.dx, wy);
        ctx.quadraticCurveTo(wx + b.dx + b.lean * 0.4, wy - b.h * 0.6, wx + b.dx + b.lean, wy - b.h);
        ctx.stroke();
      }
    });
  }

  for (let i = 0; i < 30; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const isFlower = rng() < 0.34;
    const flowerCol = rng() > 0.45 ? "#f4ecc4" : "#ecd97e";
    wrapDraw(x, y, 8, (wx, wy) => {
      if (isFlower) {
        ctx.fillStyle = rgba(flowerCol, 0.85);
        ctx.beginPath();
        ctx.arc(wx, wy, 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = rgba(shiftHex(light, 14, 16, -2), 0.72);
        for (let a = 0; a < 3; a++) {
          const ang = (a * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(wx + Math.cos(ang) * 1.8, wy + Math.sin(ang) * 1.8, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createPegboardTexture({
  base = "#d6c8b2",
  hole = "#6e5d4a",
  repeatX = 3,
  repeatY = 2,
} = {}) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(404);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 850; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 2 + rng() * 5;
    ctx.fillStyle = rng() > 0.5 ? rgba(shiftHex(base, -14), 0.18) : rgba(shiftHex(base, 12), 0.16);
    ctx.fillRect(x, y, len, 1.2);
  }

  const cols = 8;
  const rows = 8;
  const stepX = S / cols;
  const stepY = S / rows;
  const radius = Math.min(stepX, stepY) * 0.165;
  const deepHole = shiftHex(hole, -28, -28, -26);
  const rimHi = rgba(shiftHex(base, 36, 32, 26), 0.75);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + (r % 2 ? 0.75 : 0.25)) * stepX;
      const cy = (r + 0.5) * stepY;

      ctx.strokeStyle = rimHi;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 1.1, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = deepHole;
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = hole;
      ctx.beginPath();
      ctx.arc(cx + radius * 0.24, cy + radius * 0.28, radius * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createCuttingMatTexture({
  base = "#3b765b",
  line = "rgba(232,248,240,0.42)",
} = {}) {
  const S = 1024;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(454);

  const bg = ctx.createRadialGradient(S * 0.5, S * 0.45, S * 0.08, S * 0.5, S * 0.5, S * 0.75);
  bg.addColorStop(0, shiftHex(base, 8, 10, 7));
  bg.addColorStop(1, shiftHex(base, -10, -10, -8));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
    ctx.fillRect(rng() * S, rng() * S, 2, 2);
  }

  const pad = 52;
  const inner = S - pad * 2;
  const majors = 16;
  const step = inner / majors;
  const sub = step / 4;

  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  for (let i = 1; i < majors * 4; i++) {
    if (i % 4 === 0) continue;
    const p = pad + i * sub;
    ctx.moveTo(p, pad);
    ctx.lineTo(p, S - pad);
    ctx.moveTo(pad, p);
    ctx.lineTo(S - pad, p);
  }
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let i = 0; i <= majors; i++) {
    const p = pad + i * step;
    ctx.moveTo(p, pad);
    ctx.lineTo(p, S - pad);
    ctx.moveTo(pad, p);
    ctx.lineTo(S - pad, p);
  }
  ctx.stroke();

  ctx.lineWidth = 2.4;
  ctx.strokeRect(pad - 10, pad - 10, inner + 20, inner + 20);
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= majors * 2; i++) {
    const p = pad + i * (step * 0.5);
    const t = i % 2 === 0 ? 10 : 5;
    ctx.beginPath();
    ctx.moveTo(p, pad - t);
    ctx.lineTo(p, pad);
    ctx.moveTo(p, S - pad);
    ctx.lineTo(p, S - pad + t);
    ctx.moveTo(pad - t, p);
    ctx.lineTo(pad, p);
    ctx.moveTo(S - pad, p);
    ctx.lineTo(S - pad + t, p);
    ctx.stroke();
  }

  const corners = [
    [pad, S - pad, 1, -1],
    [S - pad, S - pad, -1, -1],
    [pad, pad, 1, 1],
    [S - pad, pad, -1, 1],
  ];
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.78;
  for (const [cx, cy, sx, sy] of corners) {
    for (const deg of [30, 45, 60]) {
      const rad = (deg * Math.PI) / 180;
      const r1 = step * 1.15;
      const r2 = step * 2.35;
      ctx.beginPath();
      ctx.moveTo(cx + sx * Math.cos(rad) * r1, cy + sy * Math.sin(rad) * r1);
      ctx.lineTo(cx + sx * Math.cos(rad) * r2, cy + sy * Math.sin(rad) * r2);
      ctx.stroke();
    }
  }

  const mid = S * 0.5;
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(mid, mid, step * 0.65, 0, Math.PI * 2);
  ctx.moveTo(mid - step * 1.1, mid);
  ctx.lineTo(mid + step * 1.1, mid);
  ctx.moveTo(mid, mid - step * 1.1);
  ctx.lineTo(mid, mid + step * 1.1);
  ctx.stroke();

  return finalizeTexture(canvas, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}

export function createBrickTexture({
  colors = ["#a46c56", "#975f4a", "#b07860", "#8d5744"],
  mortar = "#6c655d",
  rows = 12,
  cols = 6,
  repeatX = 3,
  repeatY = 2,
  seed = 505,
} = {}) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext("2d");
  const rng = seeded(seed);
  const rowH = S / rows;
  const colW = S / cols;
  const gap = Math.max(2.5, Math.round(S / 135));

  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = rng() > 0.5 ? rgba(shiftHex(mortar, 18), 0.22) : rgba(shiftHex(mortar, -18), 0.24);
    ctx.fillRect(rng() * S, rng() * S, 2, 1.5);
  }

  const drawBrick = (x, y, w, h, b) => {
    ctx.save();
    roundRectPath(ctx, x, y + 1.5, w, h, 2.2);
    ctx.fillStyle = "rgba(34,26,22,0.3)";
    ctx.fill();

    roundRectPath(ctx, x, y, w, h, 2.2);
    ctx.fillStyle = b.col;
    ctx.fill();
    ctx.clip();

    if (b.weather > 0) {
      const wg = ctx.createLinearGradient(x, y, x + w, y + h);
      wg.addColorStop(0, "rgba(42,28,22,0)");
      wg.addColorStop(1, `rgba(42,28,22,${b.weather})`);
      ctx.fillStyle = wg;
      ctx.fillRect(x, y, w, h);
    }

    ctx.fillStyle = "rgba(255,232,208,0.28)";
    ctx.fillRect(x, y, w, 2.4);
    ctx.fillRect(x, y, 2.2, h);
    ctx.fillStyle = "rgba(46,26,18,0.34)";
    ctx.fillRect(x, y + h - 2.8, w, 2.8);

    for (const sp of b.grit) {
      ctx.fillStyle = sp.light ? "rgba(255,236,216,0.22)" : "rgba(48,28,20,0.24)";
      ctx.fillRect(x + sp.u * w, y + sp.v * h, sp.s, sp.s);
    }
    ctx.restore();
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = 0; c < cols; c++) {
      const baseCol = colors[Math.floor(rng() * colors.length)];
      const d = (rng() - 0.5) * 16;
      const brick = {
        col: shiftHex(baseCol, d, d * 0.85, d * 0.75),
        weather: rng() < 0.35 ? 0.14 + rng() * 0.16 : 0,
        grit: Array.from({ length: 10 }, () => ({
          u: 0.06 + rng() * 0.88,
          v: 0.1 + rng() * 0.8,
          s: 1.2 + rng() * 1.4,
          light: rng() > 0.55,
        })),
      };
      const x = c * colW + offset + gap * 0.5;
      const y = r * rowH + gap * 0.5;
      const w = colW - gap;
      const h = rowH - gap;
      drawBrick(x, y, w, h, brick);
      if (x + w > S) drawBrick(x - S, y, w, h, brick);
    }
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

function getSurface(w, h) {
  const m = makeCanvas(w, h);
  if (Array.isArray(m)) return { canvas: m[0], ctx: m[1] };
  const canvas = m.canvas || m;
  return { canvas, ctx: m.ctx || canvas.getContext("2d") };
}

export function createConcreteSlabTexture({
  colors = ["#c7c1b6", "#beb8ac", "#cfc9be"],
  joint = "#7d776d",
  grid = 2,
  repeatX = 4,
  repeatY = 3,
  seed = 606,
} = {}) {
  const S = 512;
  const { canvas, ctx } = getSurface(S, S);
  const rand = seeded(seed);
  const cell = S / grid;
  const gap = Math.max(3, Math.round(S * 0.008));

  ctx.fillStyle = joint;
  ctx.fillRect(0, 0, S, S);

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const x = gx * cell + gap * 0.5;
      const y = gy * cell + gap * 0.5;
      const w = cell - gap;
      const h = cell - gap;
      const base = colors[Math.floor(rand() * colors.length)];
      const tone = shiftHex(base, Math.round((rand() - 0.5) * 10), Math.round((rand() - 0.5) * 10), Math.round((rand() - 0.5) * 10));

      ctx.save();
      roundRectPath(ctx, x, y, w, h, 3);
      ctx.fillStyle = tone;
      ctx.fill();
      ctx.clip();

      for (let i = 0; i < 6; i++) {
        const bx = x + rand() * w;
        const by = y + rand() * h;
        const br = (0.18 + rand() * 0.32) * cell;
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
        const tint = rand() > 0.5 ? shiftHex(tone, 14, 14, 12) : shiftHex(tone, -16, -16, -14);
        g.addColorStop(0, rgba(tint, 0.16));
        g.addColorStop(1, rgba(tint, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
      }

      ctx.strokeStyle = rgba("#ffffff", 0.24);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 1, y + h - 2);
      ctx.lineTo(x + 1, y + 1);
      ctx.lineTo(x + w - 2, y + 1);
      ctx.stroke();

      ctx.strokeStyle = rgba(joint, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w - 1, y + 2);
      ctx.lineTo(x + w - 1, y + h - 1);
      ctx.lineTo(x + 2, y + h - 1);
      ctx.stroke();

      if (rand() < 0.45) {
        const corner = Math.floor(rand() * 4);
        let cx = corner % 2 === 0 ? x + 4 : x + w - 4;
        let cy = corner < 2 ? y + 4 : y + h - 4;
        const dx = corner % 2 === 0 ? 1 : -1;
        const dy = corner < 2 ? 1 : -1;
        const steps = 4 + Math.floor(rand() * 4);
        ctx.strokeStyle = rgba(joint, 0.55);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < steps; s++) {
          cx += dx * (6 + rand() * 14);
          cy += dy * (4 + rand() * 12) + (rand() - 0.5) * 6;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  for (let i = 0; i < 1600; i++) {
    const sx = rand() * S;
    const sy = rand() * S;
    const r = 0.6 + rand() * 1.4;
    ctx.fillStyle = rand() > 0.45 ? rgba("#ffffff", 0.08 + rand() * 0.1) : rgba(joint, 0.12 + rand() * 0.16);
    ctx.fillRect(sx, sy, r, r);
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createPropBlurTexture({ color = "#d6dde6" } = {}) {
  const S = 256;
  const { canvas, ctx } = getSurface(S, S);
  const c = S * 0.5;
  const R = S * 0.48;

  const base = ctx.createRadialGradient(c, c, R * 0.08, c, c, R);
  base.addColorStop(0, rgba(color, 0));
  base.addColorStop(0.14, rgba(color, 0.16));
  base.addColorStop(0.68, rgba(color, 0.24));
  base.addColorStop(0.88, rgba(color, 0.34));
  base.addColorStop(0.96, rgba(color, 0.12));
  base.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = "round";
  const arcs = [
    [0.26, 0.14, 0.9, 10, 0.14],
    [0.44, 0.35, 1.3, 14, 0.18],
    [0.62, 0.08, 1.15, 16, 0.2],
    [0.78, 0.52, 1.45, 12, 0.22],
    [0.9, 0.22, 1.05, 6, 0.28],
  ];
  for (const [rad, start, span, lw, alpha] of arcs) {
    for (let k = 0; k < 2; k++) {
      const a0 = start + k * Math.PI;
      ctx.strokeStyle = rgba(k === 0 ? shiftHex(color, 18, 18, 18) : color, alpha);
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(c, c, R * rad, a0, a0 + span);
      ctx.stroke();
    }
  }

  const rim = ctx.createRadialGradient(c, c, R * 0.84, c, c, R);
  rim.addColorStop(0, rgba("#ffffff", 0));
  rim.addColorStop(0.55, rgba("#ffffff", 0.2));
  rim.addColorStop(1, rgba("#ffffff", 0));
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(c, c, R, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}

let _contactShadowTex = null;

export function createContactShadowDecal({
  radiusX = 0.85,
  radiusZ = 0.65,
  opacity = 0.34,
  y = 0.015,
} = {}) {
  if (!_contactShadowTex) {
    const S = 256;
    const { canvas, ctx } = getSurface(S, S);
    const c = S * 0.5;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, "rgba(0,0,0,0.92)");
    g.addColorStop(0.32, "rgba(0,0,0,0.68)");
    g.addColorStop(0.64, "rgba(0,0,0,0.26)");
    g.addColorStop(0.86, "rgba(0,0,0,0.06)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    _contactShadowTex = finalizeTexture(canvas, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
  }

  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: _contactShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.name = "__contact_shadow";
  return mesh;
}

export function createPlaidFlannelTexture({
  base = "#b84a32",
  band = "rgba(58,31,26,0.44)",
  stripe = "rgba(24,14,12,0.52)",
  accent = "rgba(235,200,170,0.22)",
  repeatX = 2,
  repeatY = 2,
} = {}) {
  const S = 512;
  const { canvas, ctx } = getSurface(S, S);
  const half = S * 0.5;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  const drawCross = (offset, width, fill) => {
    ctx.fillStyle = fill;
    for (let i = 0; i < 2; i++) {
      const p = i * half + offset;
      ctx.fillRect(p, 0, width, S);
      ctx.fillRect(0, p, S, width);
    }
  };

  drawCross(0, 84, band);
  drawCross(14, 16, stripe);
  drawCross(54, 16, stripe);
  drawCross(148, 22, band);
  drawCross(156, 6, accent);
  drawCross(118, 4, accent);
  drawCross(196, 4, accent);

  ctx.lineWidth = 1;
  for (let i = -S; i < S * 2; i += 4) {
    ctx.strokeStyle = i % 8 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(0,0,0,0.04)";
  for (let i = 0; i < S; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }

  return finalizeTexture(canvas, { repeatX, repeatY });
}

export function createTigerCoatTexture({
  coat = "#e87d1e",
  stripe = "#1c1b1a",
  belly = "#f2efe9",
  includeBelly = true,
  seed = 777,
} = {}) {
  const S = 512;
  const { canvas, ctx } = getSurface(S, S);
  const rand = seeded(seed);

  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, shiftHex(coat, -16, -20, -10));
  bg.addColorStop(0.28, coat);
  bg.addColorStop(0.72, shiftHex(coat, 14, 12, 6));
  bg.addColorStop(1, shiftHex(coat, 24, 20, 12));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 650; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 8 + rand() * 18;
    const col = rand() > 0.5 ? shiftHex(coat, 20, 16, 8) : shiftHex(coat, -22, -22, -14);
    ctx.strokeStyle = rgba(col, 0.16);
    ctx.lineWidth = 1 + rand() * 1.4;
    for (const ox of [-S, 0, S]) {
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + len, y + (rand() - 0.5) * 3);
      ctx.stroke();
    }
  }

  const drawTaperStripe = (x0, y0, len, wTop, lean, curve) => {
    const segs = 12;
    for (const ox of [-S, 0, S]) {
      ctx.beginPath();
      const left = [];
      const right = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const cy = y0 + t * len;
        const cx = x0 + ox + lean * t + Math.sin(t * Math.PI) * curve;
        const hw = wTop * (1 - t * 0.94) * (0.85 + 0.15 * Math.sin(t * Math.PI * 3));
        left.push([cx - hw, cy]);
        right.push([cx + hw, cy]);
      }
      ctx.moveTo(left[0][0], left[0][1]);
      for (let s = 1; s <= segs; s++) ctx.lineTo(left[s][0], left[s][1]);
      for (let s = segs; s >= 0; s--) ctx.lineTo(right[s][0], right[s][1]);
      ctx.closePath();
      ctx.fillStyle = stripe;
      ctx.fill();
    }
  };

  const count = 14;
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.25 + rand() * 0.5) / count) * S;
    const len = S * (0.46 + rand() * 0.3);
    const wTop = 7 + rand() * 8;
    const lean = (rand() - 0.5) * 34;
    const curve = (rand() - 0.5) * 26;
    drawTaperStripe(x, -4, len, wTop, lean, curve);

    if (rand() < 0.48) {
      const fT = 0.28 + rand() * 0.26;
      const fx = x + lean * fT + Math.sin(fT * Math.PI) * curve;
      const fy = fT * len;
      const dir = rand() > 0.5 ? 1 : -1;
      drawTaperStripe(fx, fy, len * (0.34 + rand() * 0.22), wTop * 0.55, dir * (14 + rand() * 18), dir * 8);
    }
    if (rand() < 0.35) {
      drawTaperStripe(x + S / (count * 2), S * (0.18 + rand() * 0.2), S * (0.22 + rand() * 0.16), 4 + rand() * 4, (rand() - 0.5) * 18, 0);
    }
  }

  if (includeBelly) {
    const traceBelly = (offsetY) => {
      ctx.beginPath();
      ctx.moveTo(0, S);
      for (let x = 0; x <= S; x += 8) {
        const a = (x / S) * Math.PI * 2;
        const y = S * 0.78 + offsetY + Math.sin(a * 3) * 10 + Math.sin(a * 7 + 1.2) * 5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(S, S);
      ctx.closePath();
    };
    traceBelly(-10);
    ctx.fillStyle = rgba(belly, 0.38);
    ctx.fill();
    traceBelly(0);
    const bgBelly = ctx.createLinearGradient(0, S * 0.72, 0, S);
    bgBelly.addColorStop(0, rgba(belly, 0.85));
    bgBelly.addColorStop(0.35, belly);
    bgBelly.addColorStop(1, shiftHex(belly, -8, -8, -6));
    ctx.fillStyle = bgBelly;
    ctx.fill();
  }

  return finalizeTexture(canvas, { repeatX: 1, repeatY: 1 });
}

export function createTigerTailTexture({ coat = "#e87d1e", stripe = "#1c1b1a" } = {}) {
  const W = 512;
  const H = 128;
  const { canvas, ctx } = getSurface(W, H);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, shiftHex(coat, -14, -18, -10));
  grad.addColorStop(0.5, coat);
  grad.addColorStop(1, shiftHex(coat, 20, 18, 10));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const ringCount = 8;
  for (let i = 0; i < ringCount; i++) {
    const u = 0.075 + (i / (ringCount - 1)) * 0.695;
    const cx = u * W;
    const hw = W * (0.017 + (i / ringCount) * 0.008);
    const phase = i * 1.7;

    ctx.beginPath();
    for (let y = 0; y <= H; y += 8) {
      const a = (y / H) * Math.PI * 2;
      const wob = Math.sin(a * 2 + phase) * 2.5 + Math.sin(a * 4 - phase) * 1.2;
      if (y === 0) ctx.moveTo(cx - hw + wob, y);
      else ctx.lineTo(cx - hw + wob, y);
    }
    for (let y = H; y >= 0; y -= 8) {
      const a = (y / H) * Math.PI * 2;
      const wob = Math.sin(a * 2 + phase + 0.6) * 2.5 + Math.sin(a * 4 + phase) * 1.2;
      ctx.lineTo(cx + hw + wob, y);
    }
    ctx.closePath();
    ctx.fillStyle = stripe;
    ctx.fill();
  }

  const tipStart = W * 0.855;
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W, H);
  for (let y = H; y >= 0; y -= 8) {
    const a = (y / H) * Math.PI * 2;
    ctx.lineTo(tipStart + Math.sin(a * 3) * 3, y);
  }
  ctx.closePath();
  ctx.fillStyle = shiftHex(stripe, -10, -10, -10);
  ctx.fill();

  return finalizeTexture(canvas, { repeatX: 1, repeatY: 1, wrap: THREE.ClampToEdgeWrapping });
}
