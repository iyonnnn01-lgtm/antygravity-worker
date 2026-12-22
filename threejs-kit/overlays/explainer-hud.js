/**
 * Reusable DOM/Canvas2D explainer HUD helpers matching all 15 analyzed codebruh Shorts:
 * - Status badges: 'red_x', 'question', 'alert', 'ffwd', 'rewind_vhs', 'counter', 'pin_boxes'
 * - Analog dial gauge (grill thermometer / pressure gauge)
 */

const BADGE_TEMPLATES = {
  red_x: { html: "✖", color: "#ef4444", size: "64px" },
  question: { html: "?", color: "#facc15", size: "72px" },
  alert: { html: "!", color: "#f97316", size: "78px" },
  ffwd: { html: "▶▶", color: "#ffffff", size: "52px" },
  rewind_vhs: { html: "◀◀", color: "#ffffff", size: "52px" },
};

export function renderBadgeElement(el, type, { label = "", xPercent = 50, yPercent = 28, ageSec = 0 } = {}) {
  if (!el || !type) {
    if (el) el.style.display = "none";
    return;
  }
  let html = "";
  let color = "#ffffff";
  let size = "56px";

  if (type === "counter") {
    html = label || "×1";
    color = "#4ade80";
    size = "54px";
  } else if (type === "pin_boxes") {
    const digits = (label || "6").split("");
    el.innerHTML = Array.from({ length: 6 }, (_, i) => {
      const ch = digits[i] || "";
      return `<span style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:54px;margin:0 4px;border:4px solid #111827;border-radius:8px;background:${ch ? "#facc15" : "#f8fafc"};color:#111827;font-weight:800;font-size:32px;">${ch}</span>`;
    }).join("");
    el.style.cssText = `position:fixed;left:${xPercent}%;top:${yPercent}%;transform:translate(-50%,-50%);display:flex;pointer-events:none;`;
    return;
  } else {
    const tpl = BADGE_TEMPLATES[type] || BADGE_TEMPLATES.question;
    html = tpl.html;
    color = tpl.color;
    size = tpl.size;
  }

  const sp = Math.min(1, Math.max(0, ageSec / 0.2));
  const scale = sp < 0.6 ? (sp / 0.6) * 1.2 : 1.2 - ((sp - 0.6) / 0.4) * 0.2;
  el.textContent = html;
  el.style.cssText = `position:fixed;left:${xPercent}%;top:${yPercent}%;transform:translate(-50%,-50%) scale(${scale.toFixed(3)});font-family:Inter,system-ui,sans-serif;font-weight:800;font-size:${size};color:${color};-webkit-text-stroke:6px #111827;paint-order:stroke fill;text-shadow:0 5px 0 #111827;pointer-events:none;display:block;`;
}

export function drawAnalogGauge(ctx, { x = 100, y = 100, radius = 64, value = 0.5, label = "PSI" } = {}) {
  ctx.save();
  ctx.translate(x, y);
  // White dial + thick black rim
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  // Green / yellow / red arc zones
  const zones = [
    [Math.PI * 0.75, Math.PI * 1.25, "#22c55e"],
    [Math.PI * 1.25, Math.PI * 1.75, "#facc15"],
    [Math.PI * 1.75, Math.PI * 2.25, "#ef4444"],
  ];
  for (const [a0, a1, col] of zones) {
    ctx.beginPath();
    ctx.arc(0, 0, radius - 14, a0, a1);
    ctx.lineWidth = 10;
    ctx.strokeStyle = col;
    ctx.stroke();
  }
  // Needle
  const clamped = Math.max(0, Math.min(1, value));
  const ang = Math.PI * 0.75 + clamped * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(ang) * (radius - 18), Math.sin(ang) * (radius - 18));
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#111827";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();
  ctx.font = "800 14px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, 0, radius * 0.56);
  ctx.restore();
}
