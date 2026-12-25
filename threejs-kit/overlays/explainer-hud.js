const FONT_STACK = '"Inter", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
const INK = "#191413";
const INK_DARK = "#111827";
const GOLD = "#f4c542";
const RED = "#ef4444";
const GREEN = "#22c55e";
const SHADOW_FILTER = "drop-shadow(0 5px 0 rgba(25,20,19,0.95)) drop-shadow(0 10px 18px rgba(17,24,39,0.28))";

const POP_IN_SEC = 0.055;
const SETTLE_SEC = 0.065;
const FADE_OUT_SEC = 0.16;

const BADGE_TYPES = new Set([
  "red_x",
  "check",
  "question",
  "alert",
  "ffwd",
  "rewind_vhs",
  "counter",
  "pin_boxes",
]);

function safeNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(v, fallback = 0.5) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  if (Number.isNaN(n)) return fallback;
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function popScale(ageSec, overshoot = 1.09, startScale = 0.58) {
  if (ageSec <= 0) return startScale;
  if (ageSec < POP_IN_SEC) {
    const u = ageSec / POP_IN_SEC;
    const eased = 1 - (1 - u) * (1 - u);
    return startScale + (overshoot - startScale) * eased;
  }
  const settleT = ageSec - POP_IN_SEC;
  if (settleT < SETTLE_SEC) {
    const u = settleT / SETTLE_SEC;
    const eased = 1 - (1 - u) * (1 - u);
    return overshoot + (1 - overshoot) * eased;
  }
  return 1;
}

function popOpacity(ageSec) {
  if (ageSec <= 0) return 0.72;
  if (ageSec >= 0.03) return 1;
  return 0.72 + 0.28 * (ageSec / 0.03);
}

function captionMarkup(text) {
  if (!text) return "";
  return `<span style="margin-top:4px;font-family:${FONT_STACK};font-weight:800;font-size:20px;line-height:1.05;letter-spacing:0.02em;color:#ffffff;-webkit-text-stroke:5px ${INK};paint-order:stroke fill;white-space:nowrap;">${escapeHtml(text)}</span>`;
}

function buildBadgeMarkup(type, label) {
  const cleanLabel = label == null ? "" : String(label).trim();

  switch (type) {
    case "red_x":
      return (
        `<svg width="84" height="84" viewBox="0 0 88 88" aria-hidden="true" style="display:block;overflow:visible;">` +
        `<path d="M22 22 L66 66 M66 22 L22 66" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round" paint-order="stroke fill"/>` +
        `<path d="M22 22 L66 66 M66 22 L22 66" fill="none" stroke="${RED}" stroke-width="15" stroke-linecap="round"/>` +
        `<path d="M24 20 L42 38 M64 20 L46 38" fill="none" stroke="#fca5a5" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>` +
        `</svg>` +
        captionMarkup(cleanLabel)
      );

    case "check":
      return (
        `<svg width="88" height="84" viewBox="0 0 92 88" aria-hidden="true" style="display:block;overflow:visible;">` +
        `<path d="M18 47 L38 66 L74 22" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `<path d="M18 47 L38 66 L74 22" fill="none" stroke="${GREEN}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="M20 45 L37 61 L71 20" fill="none" stroke="#86efac" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>` +
        `</svg>` +
        captionMarkup(cleanLabel)
      );

    case "question":
      return (
        `<span style="display:block;font-family:${FONT_STACK};font-weight:800;font-size:78px;line-height:0.95;color:${GOLD};-webkit-text-stroke:11px ${INK};paint-order:stroke fill;transform:rotate(5deg);">?</span>` +
        captionMarkup(cleanLabel)
      );

    case "alert":
      return (
        `<svg width="92" height="84" viewBox="0 0 96 88" aria-hidden="true" style="display:block;overflow:visible;">` +
        `<path d="M48 9 L87 76 Q90 81 84 81 L12 81 Q6 81 9 76 Z" fill="${GOLD}" stroke="${INK}" stroke-width="8" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `<line x1="48" y1="30" x2="48" y2="54" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>` +
        `<circle cx="48" cy="67" r="5.2" fill="${INK}"/>` +
        `</svg>` +
        captionMarkup(cleanLabel)
      );

    case "ffwd": {
      const text = escapeHtml(cleanLabel || "2x");
      return (
        `<div style="display:inline-flex;align-items:center;gap:10px;padding:8px 16px;background:${INK_DARK};border:3.5px solid ${INK};border-radius:14px;color:#ffffff;font-family:${FONT_STACK};font-weight:800;font-size:24px;line-height:1;letter-spacing:0.03em;white-space:nowrap;">` +
        `<svg width="34" height="22" viewBox="0 0 36 24" aria-hidden="true" style="display:block;">` +
        `<polygon points="2,3 17,12 2,21" fill="${GOLD}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `<polygon points="18,3 33,12 18,21" fill="${GOLD}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `</svg>` +
        `<span style="-webkit-text-stroke:3px ${INK};paint-order:stroke fill;">${text}</span>` +
        `</div>`
      );
    }

    case "rewind_vhs": {
      const text = escapeHtml(cleanLabel || "REW");
      return (
        `<div style="display:inline-flex;align-items:center;gap:10px;padding:8px 16px;background:repeating-linear-gradient(0deg,rgba(255,255,255,0.06) 0 2px,transparent 2px 4px),${INK_DARK};border:3.5px solid ${INK};border-radius:12px;color:#ffffff;font-family:${FONT_STACK};font-weight:800;font-size:23px;line-height:1;letter-spacing:0.08em;text-transform:uppercase;white-space:nowrap;box-shadow:-2px 0 0 rgba(34,211,238,0.6),2px 0 0 rgba(239,68,68,0.6);">` +
        `<svg width="34" height="22" viewBox="0 0 36 24" aria-hidden="true" style="display:block;">` +
        `<polygon points="18,3 3,12 18,21" fill="#ffffff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `<polygon points="34,3 19,12 34,21" fill="#ffffff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke fill"/>` +
        `</svg>` +
        `<span style="text-shadow:-1.5px 0 #22d3ee,1.5px 0 ${RED};-webkit-text-stroke:3px ${INK};paint-order:stroke fill;">${text}</span>` +
        `</div>`
      );
    }

    case "counter": {
      const text = escapeHtml(cleanLabel || "0");
      return `<span style="display:inline-block;font-family:${FONT_STACK};font-weight:800;font-size:54px;line-height:1;font-variant-numeric:tabular-nums;color:${GOLD};-webkit-text-stroke:10px ${INK};paint-order:stroke fill;white-space:nowrap;">${text}</span>`;
    }

    case "pin_boxes": {
      const raw = cleanLabel || "0000";
      const chars = Array.from(raw).slice(0, 8);
      const boxes = chars
        .map((ch) => {
          const disp = ch === " " ? "&bull;" : escapeHtml(ch);
          return `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:54px;padding:0 8px;background:#ffffff;border:3.5px solid ${INK};border-radius:10px;box-shadow:0 4px 0 ${INK};color:${INK_DARK};font-family:${FONT_STACK};font-weight:800;font-size:30px;line-height:1;font-variant-numeric:tabular-nums;">${disp}</span>`;
        })
        .join("");
      return `<div style="display:inline-flex;align-items:center;gap:8px;">${boxes}</div>`;
    }

    default:
      return "";
  }
}

export function renderBadgeElement(
  el,
  type,
  { label = "", xPercent = 50, yPercent = 28, ageSec = 0 } = {}
) {
  if (!el) return;
  const key = typeof type === "string" ? type.trim() : "";
  const age = safeNum(ageSec, 0);

  if (!key || !BADGE_TYPES.has(key) || age < 0) {
    el.style.display = "none";
    return;
  }

  const x = safeNum(xPercent, 50);
  const y = safeNum(yPercent, 28);
  const overshoot = key === "ffwd" || key === "rewind_vhs" || key === "pin_boxes" ? 1.06 : 1.1;
  const scale = popScale(age, overshoot, 0.58);
  const opacity = popOpacity(age);

  const cacheKey = `${key}|${label == null ? "" : String(label)}`;
  if (el.dataset.hudBadgeKey !== cacheKey) {
    el.innerHTML = buildBadgeMarkup(key, label);
    el.dataset.hudBadgeKey = cacheKey;
  }

  const s = el.style;
  s.display = "inline-flex";
  s.flexDirection = "column";
  s.alignItems = "center";
  s.justifyContent = "center";
  s.position = "absolute";
  s.left = `${x}%`;
  s.top = `${y}%`;
  s.transformOrigin = "center center";
  s.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
  s.opacity = opacity.toFixed(3);
  s.pointerEvents = "none";
  s.userSelect = "none";
  s.fontFamily = FONT_STACK;
  s.fontWeight = "800";
  s.filter = SHADOW_FILTER;
  if (!s.zIndex) s.zIndex = "20";
}

export function drawAnalogGauge(
  ctx,
  { x = 100, y = 100, radius = 64, value = 0.5, label = "PSI" } = {}
) {
  if (!ctx) return;

  const cx = safeNum(x, 100);
  const cy = safeNum(y, 100);
  const r = Math.max(12, safeNum(radius, 64));
  const v = clamp01(value, 0.5);
  const lbl = label == null ? "" : String(label).trim();

  const startAngle = Math.PI * 0.75;
  const sweepAngle = Math.PI * 1.5;
  const endAngle = startAngle + sweepAngle;
  const faceR = r * 0.85;
  const zoneR = faceR * 0.77;
  const zoneWidth = Math.max(3, r * 0.13);

  ctx.save();

  // Subtle drop shadow ring
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.08, r * 1.01, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(17, 24, 39, 0.28)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.03, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(17, 24, 39, 0.16)";
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.stroke();

  // Thick #191413 outer rim
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  // Crisp white dial face
  ctx.beginPath();
  ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Subtle inner rim recess shadow
  ctx.beginPath();
  ctx.arc(cx, cy, faceR - r * 0.02, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(17, 24, 39, 0.12)";
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.stroke();

  // Colored green / yellow / red arc zones
  const zones = [
    [0, 0.55, GREEN],
    [0.55, 0.8, GOLD],
    [0.8, 1, RED],
  ];

  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.arc(cx, cy, zoneR, startAngle, endAngle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = zoneWidth + Math.max(2, r * 0.055);
  ctx.stroke();

  for (const [a, b, color] of zones) {
    ctx.beginPath();
    ctx.arc(cx, cy, zoneR, startAngle + a * sweepAngle, startAngle + b * sweepAngle);
    ctx.strokeStyle = color;
    ctx.lineWidth = zoneWidth;
    ctx.stroke();
  }

  // Major and minor tick marks
  const tickCount = 20;
  ctx.lineCap = "round";
  for (let i = 0; i <= tickCount; i++) {
    const t = i / tickCount;
    const ang = startAngle + t * sweepAngle;
    const isMajor = i % 5 === 0;
    const outerR = faceR * 0.9;
    const innerR = faceR * (isMajor ? 0.65 : 0.74);

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
    ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
    ctx.strokeStyle = INK;
    ctx.lineWidth = isMajor ? Math.max(2, r * 0.05) : Math.max(1.2, r * 0.024);
    ctx.stroke();
  }

  // Bold crisp dial label
  if (lbl) {
    const fontSize = Math.max(9, Math.round(r * 0.23));
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = INK_DARK;
    ctx.fillText(lbl, cx, cy + faceR * 0.5);
  }

  // Tapered indicator needle with rear counterbalance tail
  const needleAngle = startAngle + v * sweepAngle;
  const tipLen = faceR * 0.77;
  const tailLen = faceR * 0.26;
  const baseHalfW = Math.max(2.5, r * 0.068);
  const tailHalfW = Math.max(3, r * 0.088);

  const traceNeedle = () => {
    ctx.beginPath();
    ctx.moveTo(tipLen, 0);
    ctx.lineTo(0, -baseHalfW);
    ctx.lineTo(-tailLen, -tailHalfW);
    ctx.lineTo(-tailLen - r * 0.04, 0);
    ctx.lineTo(-tailLen, tailHalfW);
    ctx.lineTo(0, baseHalfW);
    ctx.closePath();
  };

  // Needle shadow
  ctx.save();
  ctx.translate(cx, cy + r * 0.045);
  ctx.rotate(needleAngle);
  traceNeedle();
  ctx.fillStyle = "rgba(17, 24, 39, 0.22)";
  ctx.fill();
  ctx.restore();

  // Needle body + crisp dark outline
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(needleAngle);
  traceNeedle();
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.8, r * 0.036);
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  // Center pivot cap with specular glint
  const capR = Math.max(4, r * 0.145);
  ctx.beginPath();
  ctx.arc(cx, cy, capR, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, capR * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = "#374151";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - capR * 0.3, cy - capR * 0.3, Math.max(1.4, capR * 0.26), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.fill();

  ctx.restore();
}

export function renderCalloutElement(
  el,
  { title, subtitle = "", ageSec = 0, durationSec = 1.6 } = {}
) {
  if (!el) return;

  const titleText = title == null ? "" : String(title).trim();
  const subText = subtitle == null ? "" : String(subtitle).trim();
  const age = safeNum(ageSec, 0);
  const dur = Math.max(POP_IN_SEC + FADE_OUT_SEC, safeNum(durationSec, 1.6));

  if ((!titleText && !subText) || age < 0 || age >= dur) {
    el.style.display = "none";
    return;
  }

  let scale = popScale(age, 1.05, 0.78);
  let opacity = popOpacity(age);

  const fadeStart = dur - FADE_OUT_SEC;
  if (age > fadeStart) {
    const u = Math.min(1, (age - fadeStart) / FADE_OUT_SEC);
    opacity = Math.max(0, 1 - u);
    scale *= 1 - 0.03 * u;
  }

  const cacheKey = `${titleText}|${subText}`;
  if (el.dataset.hudCalloutKey !== cacheKey) {
    const subHtml = subText
      ? `<span style="margin-left:10px;padding-left:10px;border-left:2.5px solid rgba(25,20,19,0.35);font-size:16px;font-weight:800;color:${INK};opacity:0.86;white-space:nowrap;">${escapeHtml(subText)}</span>`
      : "";
    el.innerHTML = `<span style="font-size:20px;font-weight:800;line-height:1.1;letter-spacing:0.01em;color:${INK_DARK};white-space:nowrap;">${escapeHtml(titleText)}</span>${subHtml}`;
    el.dataset.hudCalloutKey = cacheKey;
  }

  const s = el.style;
  s.display = "inline-flex";
  s.alignItems = "center";
  s.justifyContent = "center";
  s.position = "absolute";
  s.left = "50%";
  if (!s.top && !s.bottom) s.top = "12%";
  s.padding = "10px 20px";
  s.background = GOLD;
  s.border = `3.5px solid ${INK}`;
  s.borderRadius = "14px";
  s.boxShadow = `0 5px 0 ${INK}, 0 12px 24px rgba(17,24,39,0.28)`;
  s.fontFamily = FONT_STACK;
  s.fontWeight = "800";
  s.transformOrigin = "center center";
  s.transform = `translateX(-50%) scale(${scale.toFixed(4)})`;
  s.opacity = opacity.toFixed(3);
  s.pointerEvents = "none";
  s.userSelect = "none";
  if (!s.zIndex) s.zIndex = "25";
}
