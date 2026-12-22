import * as THREE from "three";

/**
 * Complete deterministic cinematic camera rig implementing all 22 moves
 * from skills/cinematic-skills/skills/shot-director/references/moves.md.
 *
 * All motion is a pure function of normalized shot progress u in [0, 1] and
 * shot-local time localT (seconds) — zero Math.random(), zero wall clocks.
 */

const EASINGS = {
  linear: (t) => t,
  "ease-in": (t) => t * t * t,
  "ease-out": (t) => 1 - Math.pow(1 - t, 3),
  smooth: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  snap: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/** Deterministic layered handheld drift (never unseeded Math.random). */
function handheldOffset(timeSec, strength) {
  if (!strength || strength === "none") return { x: 0, y: 0, roll: 0 };
  const amp = strength === "documentary" ? 0.14 : strength === "intense" ? 0.28 : 0.055;
  const x =
    Math.sin(timeSec * 3.1) * amp * 0.6 +
    Math.sin(timeSec * 7.3 + 1.2) * amp * 0.4;
  const y =
    Math.sin(timeSec * 2.4 + 0.5) * amp * 0.65 +
    Math.cos(timeSec * 6.1 + 2.1) * amp * 0.35;
  const roll = Math.sin(timeSec * 1.9 + 0.7) * degToRad(strength === "intense" ? 2.4 : 0.65);
  return { x, y, roll };
}

function evalSingleMove(moveName, u, base) {
  const { dist, centerY, baseFov } = base;
  let camPos = new THREE.Vector3(0, centerY + 0.85, dist);
  let target = new THREE.Vector3(0, centerY, 0);
  let fov = baseFov;
  let rollRad = 0;
  let whipIntensity = 0;

  switch (moveName) {
    // 1. Static / locked-off tripod
    case "static":
    case "locked-off":
      camPos.set(0, centerY + 0.8, dist);
      target.set(0, centerY, 0);
      break;

    // 2. Pan (rotation only, camera stays put)
    case "pan-right":
    case "pan-left": {
      const dir = moveName === "pan-right" ? 1 : -1;
      camPos.set(0, centerY + 0.85, dist);
      target.set(dir * (-2.2 + u * 4.4), centerY, 0);
      break;
    }

    // 3. Whip pan (fast horizontal snap + blur hint)
    case "whip-pan-right":
    case "whip-pan-left": {
      const dir = moveName === "whip-pan-right" ? 1 : -1;
      const w = EASINGS.snap(u);
      camPos.set(0, centerY + 0.85, dist);
      target.set(dir * (-3.8 + w * 3.8), centerY, 0);
      whipIntensity = u < 0.35 ? (1 - u / 0.35) * 0.85 : 0;
      break;
    }

    // 4. Tilt (vertical rotation only, camera stays put)
    case "tilt-up":
    case "tilt-down": {
      const dir = moveName === "tilt-up" ? 1 : -1;
      camPos.set(0, centerY + 0.55, dist);
      target.set(0, centerY + dir * (-1.35 + u * 1.65), 0);
      break;
    }

    // 5. Zoom (optical FOV change only, zero parallax)
    case "zoom-in":
      fov = baseFov * (1.0 - u * 0.36);
      break;
    case "zoom-out":
      fov = baseFov * (0.72 + u * 0.36);
      break;
    case "crash-zoom": {
      const z = EASINGS.snap(u);
      fov = baseFov * (1.12 - z * 0.45);
      break;
    }

    // 6. Rack focus (subtle framing hold; DOF hook exposed to post-processing)
    case "rack-focus":
      camPos.set(0.35, centerY + 0.78, dist * 0.96);
      target.set(0, centerY, 0);
      break;

    // 7. Push in / dolly in (real physical travel -> strong parallax)
    case "push-in":
    case "dolly-in": {
      const r = dist * (1.08 - u * 0.26);
      const ang = -0.18 + u * 0.22;
      camPos.set(Math.sin(ang) * r, centerY + 0.85, Math.cos(ang) * r);
      break;
    }
    case "push-low": {
      const r = dist * (1.06 - u * 0.24);
      const ang = u * 0.28;
      camPos.set(Math.sin(ang) * r, centerY - 0.35 + u * 0.25, Math.cos(ang) * r);
      break;
    }

    // 8. Pull out / pull back
    case "pull-out":
    case "pull-back": {
      const r = dist * (0.76 + u * 0.42);
      const ang = 0.22 - u * 0.38;
      camPos.set(Math.sin(ang) * r, centerY + 0.7 + u * 0.45, Math.cos(ang) * r);
      break;
    }

    // 9. Truck (lateral physical slide, lens stays parallel)
    case "truck-right":
    case "truck-left": {
      const dir = moveName === "truck-right" ? 1 : -1;
      const sx = dir * (-2.1 + u * 4.2);
      camPos.set(sx, centerY + 0.82, dist * 0.96);
      target.set(sx * 0.32, centerY, 0);
      break;
    }

    // 10. Pedestal (vertical lift/drop keeping lens level)
    case "pedestal-up":
    case "pedestal-down": {
      const dir = moveName === "pedestal-up" ? 1 : -1;
      const py = centerY + (dir > 0 ? -0.35 + u * 1.9 : 1.55 - u * 1.9);
      camPos.set(0, py, dist * 0.98);
      target.set(0, py - 0.08, 0);
      break;
    }

    // 11. Tracking (follow / lead)
    case "track-follow": {
      const ang = Math.PI * 0.65 - u * 0.55;
      camPos.set(Math.sin(ang) * dist * 0.95, centerY + 1.0, Math.cos(ang) * dist * 0.95);
      break;
    }
    case "track-lead": {
      const ang = -0.3 + u * 0.6;
      const r = dist * (0.85 + u * 0.2);
      camPos.set(Math.sin(ang) * r, centerY + 0.65, Math.cos(ang) * r);
      break;
    }

    // 12. Orbit (partial / half / full arc)
    case "orbit-right":
    case "orbit-half": {
      const ang = -0.8 + u * 1.6;
      camPos.set(Math.sin(ang) * dist * 0.96, centerY + 0.88 + Math.sin(u * Math.PI) * 0.35, Math.cos(ang) * dist * 0.96);
      break;
    }
    case "orbit-left": {
      const ang = 0.8 - u * 1.6;
      camPos.set(Math.sin(ang) * dist * 0.96, centerY + 0.88, Math.cos(ang) * dist * 0.96);
      break;
    }
    case "orbit-full": {
      const ang = u * Math.PI * 2;
      camPos.set(Math.sin(ang) * dist, centerY + 0.95, Math.cos(ang) * dist);
      break;
    }

    // 14. Gimbal follow (smooth inertia glide)
    case "gimbal-follow": {
      const ang = -0.45 + u * 0.9;
      const r = dist * (0.98 - Math.sin(u * Math.PI) * 0.14);
      camPos.set(Math.sin(ang) * r, centerY + 0.72 + Math.sin(u * Math.PI) * 0.22, Math.cos(ang) * r);
      break;
    }

    // 15. Crane / jib (height + distance swing along an arc)
    case "crane-up": {
      const ang = -0.2 + u * 0.38;
      const r = dist * (0.84 + u * 0.34);
      camPos.set(Math.sin(ang) * r, centerY - 0.15 + u * 3.1, Math.cos(ang) * r);
      break;
    }
    case "crane-down": {
      const ang = 0.25 - u * 0.28;
      const r = dist * (1.18 - u * 0.3);
      camPos.set(Math.sin(ang) * r, centerY + 3.0 - u * 2.35, Math.cos(ang) * r);
      break;
    }

    // 16. Drone / aerial
    case "drone-topdown": {
      const ang = u * 0.65;
      camPos.set(Math.sin(ang) * 1.4, centerY + dist * 0.92, Math.cos(ang) * 2.2);
      break;
    }
    case "drone-aerial": {
      const ang = -0.55 + u * 1.1;
      const r = dist * (1.28 - u * 0.24);
      camPos.set(Math.sin(ang) * r, centerY + 3.4 - u * 1.2, Math.cos(ang) * r);
      break;
    }

    // 17. POV (low eye-line angle)
    case "pov": {
      const r = dist * (0.78 - u * 0.14);
      camPos.set(Math.sin(u * 1.2) * 0.25, centerY + 0.18, r);
      target.set(Math.sin(u * 1.2) * 0.15, centerY + 0.1, 0);
      break;
    }

    // 18. FPV (fast banked curving flight)
    case "fpv": {
      const r = dist * (1.35 - u * 0.62);
      const ang = -0.75 + u * 1.05;
      camPos.set(Math.sin(ang) * r, centerY + 1.8 - u * 1.25, Math.cos(ang) * r);
      rollRad = Math.sin(u * Math.PI) * degToRad(14);
      fov = baseFov + 10;
      break;
    }

    // 19. Barrel roll
    case "barrel-roll":
      camPos.set(0, centerY + 0.85, dist);
      rollRad = u * degToRad(90);
      break;

    // 20. Dolly zoom (Vertigo effect: camera moves while FOV counter-zooms to hold subject height!)
    case "dolly-zoom":
    case "dolly-zoom-out": {
      const startR = dist * 0.72;
      const endR = dist * 1.38;
      const r = moveName === "dolly-zoom-out" ? startR + (endR - startR) * u : endR - (endR - startR) * u;
      // Preserve apparent vertical height at target distance
      const halfH = Math.tan(degToRad(baseFov) / 2) * dist;
      fov = (2 * Math.atan(halfH / Math.max(1.0, r)) * 180) / Math.PI;
      camPos.set(0, centerY + 0.78, r);
      break;
    }

    // 21. Long take (smooth multi-phase continuous arc)
    case "long-take": {
      const ang = -0.65 + u * 1.3;
      const r = dist * (1.12 - Math.sin(u * Math.PI) * 0.25);
      camPos.set(Math.sin(ang) * r, centerY + 0.55 + u * 0.9, Math.cos(ang) * r);
      break;
    }

    default: {
      const r = dist * (1.08 - u * 0.22);
      const ang = -0.18 + u * 0.24;
      camPos.set(Math.sin(ang) * r, centerY + 0.85, Math.cos(ang) * r);
      break;
    }
  }

  return { camPos, target, fov, rollRad, whipIntensity };
}

/**
 * Compute full camera state for the active shot at local time localT.
 */
export function evaluateCameraRig(shot, localT, shotDur, base) {
  const rawU = Math.max(0, Math.min(1, localT / Math.max(0.05, shotDur)));
  const easeFn = EASINGS[shot.easing || "smooth"] || EASINGS.smooth;
  const u = easeFn(rawU);

  let state;
  // 22. Combined move: staged sequence inside one continuous shot
  if (Array.isArray(shot.stages) && shot.stages.length > 0) {
    const stages = [...shot.stages].sort((a, b) => Number(a.at || 0) - Number(b.at || 0));
    let activeIdx = 0;
    for (let i = 0; i < stages.length; i++) {
      if (rawU >= Number(stages[i].at || 0)) activeIdx = i;
    }
    const cur = stages[activeIdx];
    const startAt = Number(cur.at || 0);
    const endAt = activeIdx + 1 < stages.length ? Number(stages[activeIdx + 1].at) : 1.0;
    const stageU = easeFn(Math.max(0, Math.min(1, (rawU - startAt) / Math.max(0.01, endAt - startAt))));
    state = evalSingleMove(cur.move || "dolly-in", stageU, base);
  } else {
    state = evalSingleMove(shot.camera || "dolly-in", u, base);
  }

  // Optional explicit lens / Dutch angle / roll overrides
  if (typeof shot.fovStart === "number" && typeof shot.fovEnd === "number") {
    state.fov = shot.fovStart + (shot.fovEnd - shot.fovStart) * u;
  }
  if (typeof shot.dutchDeg === "number") {
    state.rollRad += degToRad(shot.dutchDeg);
  }
  if (typeof shot.rollDeg === "number") {
    state.rollRad += degToRad(shot.rollDeg) * u;
  }
  if (Array.isArray(shot.targetOffset) && shot.targetOffset.length === 3) {
    state.target.x += Number(shot.targetOffset[0]) || 0;
    state.target.y += Number(shot.targetOffset[1]) || 0;
    state.target.z += Number(shot.targetOffset[2]) || 0;
  }

  // Optional deterministic handheld modifier
  const hh = handheldOffset(localT, shot.handheld || (shot.camera === "handheld" ? "restrained" : "none"));
  state.camPos.x += hh.x;
  state.camPos.y += hh.y;
  state.rollRad += hh.roll;

  return state;
}
