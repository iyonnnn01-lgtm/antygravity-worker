import * as THREE from 'three';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const DEFAULT_BASE = Object.freeze({ dist: 8, centerY: 1.0, baseFov: 40 });

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const fin = (v, fb) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const lerp = (a, b, t) => a + (b - a) * t;

const EASE_FN = {
  linear: (t) => t,
  'ease-in': (t) => t * t * t,
  'ease-out': (t) => 1 - Math.pow(1 - t, 3),
  'ease-out-quart': (t) => 1 - Math.pow(1 - t, 4),
  smooth: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) * 0.5),
  'in-out-quint': (t) => (t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) * 0.5),
  snap: (t) => 1 - Math.pow(1 - t, 5),
};
EASE_FN.easeInOutCubic = EASE_FN.smooth;
EASE_FN.easeOutCubic = EASE_FN['ease-out'];
EASE_FN.easeIn = EASE_FN['ease-in'];
EASE_FN.easeOut = EASE_FN['ease-out'];
EASE_FN.easeOutQuart = EASE_FN['ease-out-quart'];
EASE_FN.easeInOutQuint = EASE_FN['in-out-quint'];
EASE_FN.inOutQuint = EASE_FN['in-out-quint'];
EASE_FN['ease-in-out'] = EASE_FN.smooth;
EASE_FN['ease-out-cubic'] = EASE_FN['ease-out'];
EASE_FN['ease-in-out-cubic'] = EASE_FN.smooth;

function easeOf(name, t) {
  const fn = (typeof name === 'function' ? name : EASE_FN[name]) || EASE_FN['in-out-quint'];
  return fn(clamp01(fin(t, 0)));
}

function toVec3(v, fx = 0, fy = 0, fz = 0) {
  if (!v) return new THREE.Vector3(fx, fy, fz);
  if (Array.isArray(v)) return new THREE.Vector3(fin(v[0], fx), fin(v[1], fy), fin(v[2], fz));
  return new THREE.Vector3(fin(v.x, fx), fin(v.y, fy), fin(v.z, fz));
}

function spherical(az, elev, r, origin) {
  const ce = Math.cos(elev);
  return new THREE.Vector3(
    origin.x + Math.sin(az) * ce * r,
    origin.y + Math.sin(elev) * r,
    origin.z + Math.cos(az) * ce * r,
  );
}

function camBasis(camPos, target) {
  const fwd = target.clone().sub(camPos);
  if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, -1);
  else fwd.normalize();
  const wUp = Math.abs(fwd.y) > 0.995 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(fwd, wUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
  return { fwd, right, up };
}

function catmullRomVec3(p0, p1, p2, p3, t, tension = 0.5) {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  const ax = (c) => {
    const m1 = tension * (p2[c] - p0[c]);
    const m2 = tension * (p3[c] - p1[c]);
    return h00 * p1[c] + h10 * m1 + h01 * p2[c] + h11 * m2;
  };
  return new THREE.Vector3(ax('x'), ax('y'), ax('z'));
}

function hashPhase(key) {
  const s = String(key ?? 'rig');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 6283) * 0.001;
}

function normalizeKeyframes(raw, shotDur, fallbackPos, fallbackLook, baseFov) {
  const rawList = raw.filter((k) => k && typeof k === 'object');
  if (!rawList.length) return [];
  const maxRawT = rawList.reduce((m, k, i) => {
    const tv = fin(k.t ?? k.at, rawList.length > 1 ? i / (rawList.length - 1) : 0);
    return tv > m ? tv : m;
  }, 0);
  const useSec = maxRawT > 1.0001;
  const items = rawList.map((k, idx) => {
    const rawT = fin(k.t ?? k.at, rawList.length > 1 ? idx / (rawList.length - 1) : 0);
    const t = clamp01(useSec ? rawT / shotDur : rawT);
    return { t, idx, k };
  });
  items.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.idx - b.idx));

  const dedup = [];
  for (const it of items) {
    if (dedup.length && Math.abs(it.t - dedup[dedup.length - 1].t) < 1e-6) {
      dedup[dedup.length - 1] = it;
    } else {
      dedup.push(it);
    }
  }

  let prevPos = fallbackPos;
  let prevLook = fallbackLook;
  let prevFov = baseFov;
  let prevRoll = 0;
  return dedup.map(({ t, k }) => {
    const pos = k.pos ? toVec3(k.pos, prevPos.x, prevPos.y, prevPos.z) : prevPos.clone();
    const lookAt = k.lookAt || k.target
      ? toVec3(k.lookAt ?? k.target, prevLook.x, prevLook.y, prevLook.z)
      : prevLook.clone();
    const fov = fin(k.fov, prevFov);
    const rollRad = k.rollRad !== undefined ? fin(k.rollRad, prevRoll) : fin(k.rollDeg, prevRoll * RAD) * DEG;
    prevPos = pos;
    prevLook = lookAt;
    prevFov = fov;
    prevRoll = rollRad;
    return { t, pos, lookAt, fov, rollRad, ease: k.ease };
  });
}

function evalKeyframes(shot, u, shotDur, defPos, defLook, baseFov) {
  const kfs = normalizeKeyframes(shot.keyframes, shotDur, defPos, defLook, baseFov);
  if (!kfs.length) return null;
  if (kfs.length === 1) {
    return { camPos: kfs[0].pos.clone(), target: kfs[0].lookAt.clone(), fov: kfs[0].fov, rollRad: kfs[0].rollRad, whipIntensity: 0 };
  }
  const useSpline = shot.spline === true && kfs.length >= 3;
  const evalU = useSpline && !kfs.some((k) => k.ease) ? easeOf(shot.ease ?? 'in-out-quint', u) : u;

  if (evalU <= kfs[0].t) {
    return { camPos: kfs[0].pos.clone(), target: kfs[0].lookAt.clone(), fov: kfs[0].fov, rollRad: kfs[0].rollRad, whipIntensity: 0 };
  }
  const last = kfs[kfs.length - 1];
  if (evalU >= last.t) {
    return { camPos: last.pos.clone(), target: last.lookAt.clone(), fov: last.fov, rollRad: last.rollRad, whipIntensity: 0 };
  }

  let seg = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (evalU >= kfs[i].t && evalU <= kfs[i + 1].t) { seg = i; break; }
  }
  const k0 = kfs[seg];
  const k1 = kfs[seg + 1];
  const span = Math.max(1e-6, k1.t - k0.t);
  const rawSegT = clamp01((evalU - k0.t) / span);
  const segEase = useSpline ? (k1.ease ?? k0.ease ?? 'linear') : (k1.ease ?? k0.ease ?? shot.ease ?? 'in-out-quint');
  const st = easeOf(segEase, rawSegT);

  let camPos;
  let target;
  if (useSpline) {
    const p0 = kfs[Math.max(0, seg - 1)];
    const p3 = kfs[Math.min(kfs.length - 1, seg + 2)];
    const tension = clamp(fin(shot.splineTension, 0.5), 0.1, 1.0);
    camPos = catmullRomVec3(p0.pos, k0.pos, k1.pos, p3.pos, st, tension);
    target = catmullRomVec3(p0.lookAt, k0.lookAt, k1.lookAt, p3.lookAt, st, tension);
  } else {
    camPos = new THREE.Vector3().lerpVectors(k0.pos, k1.pos, st);
    target = new THREE.Vector3().lerpVectors(k0.lookAt, k1.lookAt, st);
  }
  return {
    camPos,
    target,
    fov: lerp(k0.fov, k1.fov, st),
    rollRad: lerp(k0.rollRad, k1.rollRad, st),
    whipIntensity: 0,
  };
}

function evalMove(move, shot, u, e, t, dist, cy, az, elev, baseFov, origin) {
  const amt = fin(shot.amount, 1);
  let camPos = spherical(az, elev, dist, origin);
  let target = origin.clone();
  let fov = baseFov;
  let rollRad = 0;
  let whipIntensity = 0;

  const panLook = (yawRad, pitchRad = 0) => {
    const { fwd, right, up } = camBasis(camPos, origin);
    const d = Math.max(0.25, camPos.distanceTo(origin));
    const dir = fwd.clone()
      .addScaledVector(right, Math.tan(clamp(yawRad, -1.35, 1.35)))
      .addScaledVector(up, Math.tan(clamp(pitchRad, -1.2, 1.2)))
      .normalize();
    target = camPos.clone().addScaledVector(dir, d);
  };

  const dollyZoom = (d0, d1) => {
    const curD = lerp(d0, d1, e);
    const halfH = d0 * Math.tan(baseFov * 0.5 * DEG);
    camPos = spherical(az, elev, curD, origin);
    fov = clamp(2 * Math.atan(halfH / Math.max(0.05, curD)) * RAD, 12, 115);
  };

  switch (move) {
    case 'static':
    case 'locked-off':
      break;
    case 'pan-right':
    case 'pan-left': {
      const dir = move === 'pan-right' ? 1 : -1;
      panLook(dir * (e - 0.5) * 0.42 * amt);
      break;
    }
    case 'whip-pan-right':
    case 'whip-pan-left': {
      const dir = move === 'whip-pan-right' ? 1 : -1;
      const we = u < 0.5 ? 64 * Math.pow(u, 7) : 1 - Math.pow(-2 * u + 2, 7) * 0.5;
      panLook(dir * (we - 0.5) * 1.15 * amt);
      whipIntensity = clamp01(Math.pow(Math.sin(Math.PI * u), 3) * 1.35);
      break;
    }
    case 'tilt-up':
    case 'tilt-down': {
      const dir = move === 'tilt-up' ? 1 : -1;
      panLook(0, dir * (e - 0.5) * 0.34 * amt);
      break;
    }
    case 'zoom-in':
      fov = lerp(baseFov, baseFov * clamp(1 - 0.38 * amt, 0.3, 0.95), e);
      break;
    case 'zoom-out':
      fov = lerp(baseFov * 0.65, baseFov * (1 + 0.16 * amt), e);
      break;
    case 'crash-zoom': {
      const se = easeOf('snap', u);
      camPos = spherical(az, elev, lerp(dist * 1.05, dist * 0.92, se), origin);
      fov = lerp(baseFov * 1.1, baseFov * 0.45, se);
      whipIntensity = clamp01(Math.sin(Math.PI * u) * (1 - se) * 1.6);
      break;
    }
    case 'rack-focus': {
      const { right } = camBasis(camPos, origin);
      camPos = spherical(az, elev, lerp(dist, dist * 0.93, e), origin)
        .addScaledVector(right, (e - 0.5) * dist * 0.14 * amt);
      fov = lerp(baseFov, baseFov * 0.9, e);
      break;
    }
    case 'push-in':
    case 'dolly-in':
      camPos = spherical(az, elev, lerp(dist * 1.14, dist * (1 - 0.34 * amt), e), origin);
      break;
    case 'push-low': {
      const lowElev = lerp(0.06, -0.05, e);
      camPos = spherical(az, lowElev, lerp(dist * 1.15, dist * 0.62, e), origin);
      target.y += lerp(0.05, 0.28 * Math.max(0.5, cy), e);
      break;
    }
    case 'pull-out':
    case 'pull-back':
      camPos = spherical(az, lerp(elev, elev + 0.1 * amt, e), lerp(dist * 0.68, dist * (1 + 0.28 * amt), e), origin);
      break;
    case 'truck-right':
    case 'truck-left': {
      const dir = move === 'truck-right' ? 1 : -1;
      const { right } = camBasis(camPos, origin);
      const shift = dir * (e - 0.5) * dist * 0.46 * amt;
      camPos.addScaledVector(right, shift);
      target.addScaledVector(right, shift);
      break;
    }
    case 'pedestal-up':
    case 'pedestal-down': {
      const dir = move === 'pedestal-up' ? 1 : -1;
      const dy = dir * (e - 0.5) * dist * 0.32 * amt;
      camPos.y += dy;
      target.y += dy;
      break;
    }
    case 'track-follow': {
      const { right } = camBasis(camPos, origin);
      const span = dist * 0.55 * amt;
      camPos = spherical(az - 0.16, elev, dist * 0.94, origin).addScaledVector(right, (e - 0.56) * span);
      target = origin.clone().addScaledVector(right, (e - 0.48) * span);
      break;
    }
    case 'track-lead': {
      const { right } = camBasis(camPos, origin);
      const span = dist * 0.55 * amt;
      camPos = spherical(az + 0.32, elev, dist * 0.9, origin).addScaledVector(right, (e - 0.42) * span);
      target = origin.clone().addScaledVector(right, (e - 0.54) * span);
      break;
    }
    case 'orbit-right':
    case 'orbit-left': {
      const dir = move === 'orbit-right' ? 1 : -1;
      const arc = shot.arcDeg !== undefined ? fin(shot.arcDeg, 68) * DEG : Math.PI * 0.38 * amt;
      camPos = spherical(az + dir * (e - 0.5) * arc, elev, dist, origin);
      break;
    }
    case 'orbit-half':
      camPos = spherical(az + e * Math.PI, elev + Math.sin(e * Math.PI) * 0.08, dist, origin);
      break;
    case 'orbit-full':
      camPos = spherical(az + e * Math.PI * 2, elev + Math.sin(e * Math.PI * 2) * 0.05, dist, origin);
      break;
    case 'gimbal-follow': {
      const curAz = az + lerp(-0.18, 0.22, e);
      camPos = spherical(curAz, elev + Math.sin(t * 1.4) * 0.025, lerp(dist * 1.08, dist * 0.78, e), origin);
      rollRad = Math.sin(e * Math.PI) * 0.03 * amt;
      break;
    }
    case 'crane-up':
      camPos = spherical(az + lerp(-0.12, 0.12, e), lerp(0.05, 0.65, e), lerp(dist * 0.85, dist * 1.35, e), origin);
      break;
    case 'crane-down':
      camPos = spherical(az + lerp(0.12, -0.12, e), lerp(0.65, 0.08, e), lerp(dist * 1.35, dist * 0.8, e), origin);
      break;
    case 'drone-topdown':
      camPos = spherical(az + e * 0.38 * amt, lerp(1.42, 1.36, e), lerp(dist * 1.38, dist * 0.96, e), origin);
      break;
    case 'drone-aerial':
      camPos = spherical(az + lerp(-0.48, 0.48, e), lerp(0.56, 0.38, e), lerp(dist * 1.5, dist * 1.1, e), origin);
      fov = baseFov * 1.14;
      break;
    case 'pov': {
      const bob = Math.abs(Math.sin(t * Math.PI * 2.1)) * 0.045 * dist * amt;
      const sway = Math.sin(t * Math.PI * 1.05) * 0.03 * dist * amt;
      camPos = spherical(az, 0.02, lerp(dist * 0.92, dist * 0.44, e), origin);
      camPos.y += bob;
      camPos.x += sway;
      target.y += bob * 0.35;
      rollRad = Math.sin(t * Math.PI * 1.05) * 0.018 * amt;
      break;
    }
    case 'fpv': {
      const dive = Math.sin(e * Math.PI);
      camPos = spherical(az + lerp(-0.72, 0.56, e), lerp(0.58, 0.24, e) - dive * 0.32, lerp(dist * 1.35, dist * 0.88, e) - dive * dist * 0.36, origin);
      fov = baseFov * 1.24;
      rollRad = -Math.sin(e * Math.PI) * 0.28 * amt;
      break;
    }
    case 'barrel-roll':
      camPos = spherical(az, elev, lerp(dist * 1.08, dist * 0.74, e), origin);
      rollRad = e * Math.PI * 2 * amt;
      break;
    case 'dolly-zoom':
      dollyZoom(dist * 1.15, dist * 0.62);
      break;
    case 'dolly-zoom-out':
      dollyZoom(dist * 0.68, dist * 1.28);
      break;
    case 'long-take':
      camPos = spherical(az + lerp(-0.55, 0.55, e), 0.34 - Math.sin(e * Math.PI) * 0.22, lerp(dist * 1.26, dist * 0.74, e), origin);
      fov = lerp(baseFov * 1.05, baseFov * 0.94, e);
      break;
    case 'codebruh-opener-push':
      camPos = spherical(az + lerp(-0.22, 0.08, e), lerp(0.28, 0.12, e), lerp(dist * 1.28, dist * 0.72, e), origin);
      fov = lerp(baseFov * 1.08, baseFov * 0.94, e);
      break;
    case 'codebruh-reveal-pull':
      camPos = spherical(az + lerp(0.18, -0.28, e), lerp(0.08, 0.38, e), lerp(dist * 0.55, dist * 1.38, e), origin);
      fov = lerp(baseFov * 0.88, baseFov * 1.06, e);
      break;
    case 'codebruh-high-to-low':
      camPos = spherical(az + lerp(-0.3, 0.2, e), lerp(0.78, -0.04, e), lerp(dist * 1.18, dist * 0.74, e), origin);
      target.y += lerp(0, 0.18 * Math.max(0.5, cy), e);
      fov = lerp(baseFov * 1.05, baseFov * 0.92, e);
      break;
    case 'codebruh-track-follow': {
      const { right } = camBasis(camPos, origin);
      const span = dist * 0.76 * amt;
      camPos = spherical(az + lerp(-0.18, 0.18, e), lerp(elev, elev - 0.04, e), lerp(dist * 0.96, dist * 0.82, e), origin)
        .addScaledVector(right, (e - 0.5) * span);
      target = origin.clone().addScaledVector(right, (e - 0.46) * span * 0.82);
      rollRad = Math.sin(e * Math.PI) * 0.018 * amt;
      break;
    }
    case 'codebruh-macro-inspect':
      camPos = spherical(az + lerp(-0.35, 0.35, e), lerp(0.22, 0.14, e), lerp(dist * 0.44, dist * 0.38, e), origin);
      fov = lerp(baseFov * 0.75, baseFov * 0.68, e);
      break;
    default:
      break;
  }
  return { camPos, target, fov, rollRad, whipIntensity };
}

function evalStages(shot, safeT, safeDur, base) {
  const list = shot.stages.filter((s) => s && typeof s === 'object');
  if (!list.length) return null;
  const weights = list.map((s) => Math.max(1e-4, fin(s.dur ?? s.duration ?? s.weight, 1)));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const segs = [];
  let acc = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const d = (weights[i] / totalW) * safeDur;
    const t0 = s.tStart !== undefined ? fin(s.tStart, acc) : (s.start !== undefined ? fin(s.start, acc / safeDur) * safeDur : acc);
    const t1 = s.tEnd !== undefined ? fin(s.tEnd, t0 + d) : (s.end !== undefined ? fin(s.end, (acc + d) / safeDur) * safeDur : t0 + d);
    segs.push({ s, t0, dur: Math.max(1e-4, t1 - t0) });
    acc += d;
  }

  let idx = segs.length - 1;
  for (let i = 0; i < segs.length; i++) {
    if (safeT <= segs[i].t0 + segs[i].dur || i === segs.length - 1) { idx = i; break; }
  }
  const makeChild = (st) => ({
    ...shot, ...st, stages: null, livingDrift: false, handheld: 'none', shake: null,
    dutchDeg: 0, rollDeg: st.rollDeg ?? 0, targetOffset: null,
  });

  const cur = segs[idx];
  const curLocal = clamp(safeT - cur.t0, 0, cur.dur);
  const res = evaluateCameraRig(makeChild(cur.s), curLocal, cur.dur, base);

  const blendFrac = clamp(fin(cur.s.blend ?? shot.stageBlend, 0.12), 0, 0.45);
  if (idx > 0 && blendFrac > 0 && curLocal < cur.dur * blendFrac) {
    const prev = segs[idx - 1];
    const pRes = evaluateCameraRig(makeChild(prev.s), prev.dur, prev.dur, base);
    const b = easeOf('in-out-quint', curLocal / (cur.dur * blendFrac));
    res.camPos.lerpVectors(pRes.camPos, res.camPos, b);
    res.target.lerpVectors(pRes.target, res.target, b);
    res.fov = lerp(pRes.fov, res.fov, b);
    res.rollRad = lerp(pRes.rollRad, res.rollRad, b);
    res.whipIntensity = lerp(pRes.whipIntensity, res.whipIntensity, b);
  }
  return res;
}

const HANDHELD_PROFILES = {
  none: null,
  restrained: { pos: 0.008, rot: 0.004, freq: 0.85 },
  documentary: { pos: 0.02, rot: 0.011, freq: 1.25 },
  intense: { pos: 0.044, rot: 0.025, freq: 1.95 },
};

function applyModifiers(res, shot, t, dist) {
  const { right, up } = camBasis(res.camPos, res.target);
  const phase = fin(shot.seed, hashPhase(shot.id ?? shot.move ?? shot.camera));
  const move = shot.move ?? shot.camera ?? 'static';

  const driftEnabled = move === 'locked-off' ? shot.livingDrift === true : shot.livingDrift !== false;
  if (driftEnabled) {
    const scale = typeof shot.livingDrift === 'number' ? clamp(shot.livingDrift, 0, 2) : 1;
    const amp = dist * 0.0042 * scale;
    const dx = (Math.sin(t * 0.73 + phase) * 0.65 + Math.sin(t * 1.31 + phase * 1.7) * 0.35) * amp;
    const dy = (Math.cos(t * 0.59 + phase * 1.3) * 0.7 + Math.sin(t * 1.13 + phase * 0.5) * 0.3) * amp;
    res.camPos.addScaledVector(right, dx).addScaledVector(up, dy);
    res.target.addScaledVector(right, dx * 0.35).addScaledVector(up, dy * 0.35);
    res.rollRad += Math.sin(t * 0.47 + phase * 2.1) * 0.0014 * scale;
  }

  const hh = HANDHELD_PROFILES[shot.handheld ?? 'none'];
  if (hh) {
    const f = hh.freq;
    const nx = Math.sin(t * 1.93 * f + phase) * 0.5 + Math.sin(t * 3.71 * f + phase * 2.1) * 0.32 + Math.sin(t * 6.47 * f + 0.8) * 0.18;
    const ny = Math.cos(t * 1.67 * f + phase * 1.4) * 0.5 + Math.sin(t * 4.13 * f + 1.2) * 0.32 + Math.cos(t * 7.19 * f + phase) * 0.18;
    const nr = Math.sin(t * 2.29 * f + phase * 0.7) * 0.6 + Math.cos(t * 5.03 * f + 1.9) * 0.4;
    res.camPos.addScaledVector(right, nx * dist * hh.pos).addScaledVector(up, ny * dist * hh.pos);
    res.target.addScaledVector(right, nx * dist * hh.pos * 0.45).addScaledVector(up, ny * dist * hh.pos * 0.45);
    res.rollRad += nr * hh.rot;
  }

  if (shot.shake) {
    const shakes = Array.isArray(shot.shake) ? shot.shake : [shot.shake];
    for (const sh of shakes) {
      if (!sh || typeof sh !== 'object') continue;
      const dt = t - fin(sh.at, 0);
      if (dt < 0) continue;
      const amp = fin(sh.amp, 0.14);
      const decay = Math.max(0.01, fin(sh.decay, 7.5));
      const freq = Math.max(0.5, fin(sh.freq, 18));
      const env = amp * Math.exp(-decay * dt) * Math.min(1, dt * 60);
      if (env < 1e-5) continue;
      const w = dt * freq * Math.PI * 2;
      const sx = Math.sin(w + 0.4) * 0.75 + Math.sin(w * 1.63 + 1.9) * 0.25;
      const sy = Math.cos(w * 1.13 + 1.1) * 0.8 + Math.sin(w * 2.17 + 0.3) * 0.2;
      const sr = Math.sin(w * 0.87 + 2.3);
      res.camPos.addScaledVector(right, sx * env).addScaledVector(up, sy * env);
      res.target.addScaledVector(right, sx * env * 0.5).addScaledVector(up, sy * env * 0.5);
      res.rollRad += sr * env * 0.08;
    }
  }
}

export function evaluateCameraRig(shot = {}, localT = 0, shotDur = 1, base = DEFAULT_BASE) {
  const s = shot && typeof shot === 'object' ? shot : {};
  const b = base && typeof base === 'object' ? base : DEFAULT_BASE;
  const dist = Math.max(0.1, fin(s.dist, fin(b.dist, DEFAULT_BASE.dist)));
  const cy = fin(s.centerY, fin(b.centerY, DEFAULT_BASE.centerY));
  const baseFov = clamp(fin(s.baseFov, fin(b.baseFov, DEFAULT_BASE.baseFov)), 8, 125);
  const safeDur = fin(shotDur, 1);
  const safeT = fin(localT, 0);
  const lead = s.leadSec !== undefined
    ? Math.abs(fin(s.leadSec, 0))
    : (s.leadMs !== undefined ? Math.abs(fin(s.leadMs, 0)) * 0.001 : 0);

  const u = safeDur <= 0 ? 0 : clamp01((safeT + lead) / (safeDur + lead));
  const e = easeOf(s.ease ?? s.easing ?? 'in-out-quint', u);
  const az = s.azimuthDeg !== undefined ? fin(s.azimuthDeg, 0) * DEG : fin(s.azimuth ?? s.angle, 0);
  const elev = s.elevDeg !== undefined ? fin(s.elevDeg, 10) * DEG : fin(s.elev, 0.18);
  const origin = toVec3(s.target ?? s.lookAt, 0, cy, 0);

  let res = null;
  if (Array.isArray(s.stages) && s.stages.length > 0 && safeDur > 0) {
    res = evalStages(s, clamp(safeT, 0, safeDur), safeDur, { dist, centerY: cy, baseFov });
  } else if (Array.isArray(s.keyframes) && s.keyframes.length > 0) {
    res = evalKeyframes(s, u, Math.max(1e-4, safeDur), spherical(az, elev, dist, origin), origin, baseFov);
  }
  if (!res) {
    res = evalMove(s.move ?? s.camera ?? 'static', s, u, e, Math.max(0, safeT + lead), dist, cy, az, elev, baseFov, origin);
  }

  if (s.fovStart !== undefined || s.fovEnd !== undefined) {
    res.fov = lerp(fin(s.fovStart, res.fov), fin(s.fovEnd, res.fov), e);
  } else if (typeof s.fov === 'number' && Number.isFinite(s.fov) && !Array.isArray(s.keyframes)) {
    res.fov = s.fov;
  }

  if (s.targetOffset) {
    res.target.add(toVec3(s.targetOffset, 0, 0, 0));
  }
  res.rollRad += (fin(s.dutchDeg, 0) + fin(s.rollDeg, 0)) * DEG;

  applyModifiers(res, s, fin(s.globalT, safeT), dist);

  return {
    camPos: res.camPos,
    target: res.target,
    fov: clamp(fin(res.fov, baseFov), 8, 125),
    rollRad: fin(res.rollRad, 0),
    whipIntensity: clamp01(fin(res.whipIntensity, 0)),
  };
}
