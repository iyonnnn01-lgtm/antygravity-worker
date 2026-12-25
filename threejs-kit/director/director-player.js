import * as THREE from "three";
import { buildStageArchetype } from "../stages/stage-factory.js";
import { loadMocapCharacter } from "../rigs/mocap-character.js";
import { createContactShadowDecal } from "../shaders/procedural-textures.js";
import { renderBadgeElement, renderCalloutElement } from "../overlays/explainer-hud.js";
import { evaluateCameraRig } from "../camera-rig.js";

const Z_AXIS = new THREE.Vector3(0, 0, 1);

const TIME_PRESETS = {
  day: {
    skyHex: 0x8ec5fc,
    hemiSky: 0xdbeeff,
    hemiGround: 0x6b5d4d,
    hemiInt: 0.9,
    keyColor: 0xfff6e5,
    keyInt: 2.1,
    keyPos: [10, 16, 10],
    rimColor: 0xa7ccff,
    rimInt: 0.45,
    rimPos: [-9, 8, -10],
    exposure: 1.05,
  },
  sunset: {
    skyHex: 0xd97b54,
    hemiSky: 0xffb88c,
    hemiGround: 0x35293d,
    hemiInt: 0.78,
    keyColor: 0xff9d5c,
    keyInt: 2.0,
    keyPos: [14, 6.5, 8],
    rimColor: 0x7388ff,
    rimInt: 0.65,
    rimPos: [-10, 7, -9],
    exposure: 1.02,
  },
  dusk: {
    skyHex: 0x3a3b6e,
    hemiSky: 0x8f88c9,
    hemiGround: 0x241e30,
    hemiInt: 0.68,
    keyColor: 0xffa878,
    keyInt: 1.55,
    keyPos: [13, 5, 7],
    rimColor: 0x6ba8ff,
    rimInt: 0.7,
    rimPos: [-9, 7, -8],
    exposure: 1.0,
  },
  dawn: {
    skyHex: 0x9db7e0,
    hemiSky: 0xdde6ff,
    hemiGround: 0x4d4352,
    hemiInt: 0.82,
    keyColor: 0xffcfa3,
    keyInt: 1.75,
    keyPos: [-12, 7.5, 9],
    rimColor: 0xa6c8ff,
    rimInt: 0.5,
    rimPos: [9, 6, -9],
    exposure: 1.02,
  },
  night: {
    skyHex: 0x0b1020,
    hemiSky: 0x324a7d,
    hemiGround: 0x101420,
    hemiInt: 0.55,
    keyColor: 0x9ac0ff,
    keyInt: 1.25,
    keyPos: [8, 14, 9],
    rimColor: 0x5cc8ff,
    rimInt: 0.8,
    rimPos: [-9, 7, -8],
    exposure: 1.1,
  },
  studio: {
    skyHex: 0x1b202b,
    hemiSky: 0xf4f6fa,
    hemiGround: 0x4b505c,
    hemiInt: 0.95,
    keyColor: 0xffffff,
    keyInt: 2.0,
    keyPos: [7, 12, 9],
    rimColor: 0xdce8ff,
    rimInt: 0.65,
    rimPos: [-8, 7, -8],
    exposure: 1.05,
  },
};

function toVec3(input, out, fallback = [0, 0, 0]) {
  if (!input) return out.set(fallback[0], fallback[1], fallback[2]);
  if (Array.isArray(input)) {
    return out.set(
      Number(input[0] ?? fallback[0]),
      Number(input[1] ?? fallback[1]),
      Number(input[2] ?? fallback[2])
    );
  }
  return out.set(
    Number(input.x ?? fallback[0]),
    Number(input.y ?? fallback[1]),
    Number(input.z ?? fallback[2])
  );
}

function applyEase(u, ease = "easeInOut") {
  const t = Math.max(0, Math.min(1, u));
  switch (ease) {
    case "linear":
      return t;
    case "easeIn":
    case "in":
      return t * t;
    case "easeOut":
    case "out":
      return 1 - (1 - t) * (1 - t);
    case "smoothstep":
      return t * t * (3 - 2 * t);
    case "easeInOut":
    case "inOut":
    default:
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
}

function lerpAngle(a, b, u) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * u;
}

function splitCameraSegments(keyframes) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return [];
  const sorted = keyframes
    .map((kf, idx) => ({ ...kf, t: Number(kf.t ?? kf.time ?? kf.t0 ?? 0), _idx: idx }))
    .sort((a, b) => a.t - b.t || a._idx - b._idx);

  const segments = [];
  let current = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].cut === true) {
      segments.push({ startT: current[0].t, keyframes: current });
      current = [sorted[i]];
    } else {
      current.push(sorted[i]);
    }
  }
  segments.push({ startT: current[0].t, keyframes: current });
  return segments;
}

function normalizeTracks(actorSpec) {
  const raw = actorSpec.tracks || actorSpec.clips || actorSpec.animations || [];
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw
    .map((tr, idx) => {
      const t0 = Number(tr.t0 ?? tr.start ?? tr.t ?? 0);
      const t1 = tr.t1 ?? tr.end;
      return {
        ...tr,
        t0,
        t1: t1 != null ? Number(t1) : null,
        clip: tr.clip ?? tr.anim ?? tr.animation ?? tr.action ?? null,
        speed: tr.speed != null ? Number(tr.speed) : 1,
        fade: Number(tr.fade ?? tr.crossfade ?? tr.blendDur ?? 0.25),
        _idx: idx,
      };
    })
    .sort((a, b) => a.t0 - b.t0 || a._idx - b._idx);
}

function normalizeKeyframes(keyframes) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return [];
  return keyframes
    .map((kf, idx) => ({ ...kf, t: Number(kf.t ?? kf.time ?? kf.t0 ?? 0), _idx: idx }))
    .sort((a, b) => a.t - b.t || a._idx - b._idx);
}

function findActiveTimedItem(items, t) {
  if (!Array.isArray(items) || items.length === 0) return null;
  let match = null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const t0 = Number(item.t0 ?? item.start ?? item.startSec ?? item.t ?? 0);
    const hasEnd = item.t1 != null || item.end != null || item.endSec != null;
    const durationSec = Number(
      item.durationSec ??
        item.duration ??
        (hasEnd ? Number(item.t1 ?? item.end ?? item.endSec) - t0 : 3)
    );
    const t1 = hasEnd ? Number(item.t1 ?? item.end ?? item.endSec) : t0 + durationSec;
    if (t >= t0 && t <= t1) {
      match = { item, t0, t1, durationSec: Math.max(0.001, t1 - t0), ageSec: t - t0 };
    }
  }
  return match;
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === "function") {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      for (const key in m) {
        const val = m[key];
        if (val && typeof val === "object" && typeof val.dispose === "function" && val.isTexture) {
          val.dispose();
        }
      }
      if (typeof m.dispose === "function") m.dispose();
    }
  });
}

export async function mountDirectorScene(
  directorJson,
  { canvas, calloutEl, badgeEl, captionsEl, width, height, captions = [] } = {}
) {
  const cfg = directorJson || {};
  const viewW = Number(width || canvas?.width || 1280);
  const viewH = Number(height || canvas?.height || 720);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setSize(viewW, viewH, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const stageSpec =
    typeof cfg.stage === "string" ? { archetype: cfg.stage } : { ...(cfg.stage || {}) };
  const timeOfDay = String(cfg.timeOfDay ?? stageSpec.timeOfDay ?? "day").toLowerCase();
  const preset = TIME_PRESETS[timeOfDay] || TIME_PRESETS.day;
  renderer.toneMappingExposure = Number(cfg.exposure ?? preset.exposure);

  const stageArchetype = stageSpec.archetype || stageSpec.type || stageSpec.name || "studio";
  const stage = buildStageArchetype(stageArchetype, {
    ...stageSpec,
    timeOfDay,
    skyHex: cfg.skyHex ?? stageSpec.skyHex,
  });
  const groundY = Number(stage?.groundY ?? 0);
  if (stage?.group) scene.add(stage.group);

  const resolvedSkyHex = cfg.skyHex ?? stageSpec.skyHex ?? stage?.skyHex ?? preset.skyHex;
  scene.background = new THREE.Color(resolvedSkyHex);
  if (cfg.fog !== false) {
    const fogNear = Number(cfg.fog?.near ?? 24);
    const fogFar = Number(cfg.fog?.far ?? 95);
    scene.fog = new THREE.Fog(cfg.fog?.color ?? resolvedSkyHex, fogNear, fogFar);
  }

  const lightGroup = new THREE.Group();
  lightGroup.name = "director-lights";
  if (!cfg.disableDefaultLights) {
    const hemi = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiInt);
    lightGroup.add(hemi);

    const key = new THREE.DirectionalLight(preset.keyColor, preset.keyInt);
    key.position.set(preset.keyPos[0], preset.keyPos[1], preset.keyPos[2]);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 55;
    key.shadow.camera.left = -15;
    key.shadow.camera.right = 15;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -15;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    lightGroup.add(key);

    const rim = new THREE.DirectionalLight(preset.rimColor, preset.rimInt);
    rim.position.set(preset.rimPos[0], preset.rimPos[1], preset.rimPos[2]);
    lightGroup.add(rim);

    scene.add(lightGroup);
  }

  const baseFov = Number(cfg.camera?.fov ?? cfg.fov ?? 42);
  const camera = new THREE.PerspectiveCamera(baseFov, viewW / Math.max(1, viewH), 0.1, 200);
  camera.position.set(0, groundY + 1.8, 5.5);
  camera.lookAt(0, groundY + 1.2, 0);

  const loadedActors = [];
  const actorSpecs = Array.isArray(cfg.actors) ? cfg.actors : [];

  for (let i = 0; i < actorSpecs.length; i++) {
    const spec = actorSpecs[i];
    const rig = await loadMocapCharacter({ ...spec, url: spec?.url ?? (spec?.model ? (/^(?:https?:|\/|\.\.?\/)/.test(spec.model) ? spec.model : `../assets/characters/${spec.model}`) : undefined) });
    const basePos = toVec3(spec.pos ?? spec.position, new THREE.Vector3(0, 0, 0));
    const baseYaw = Number(spec.yaw ?? spec.rotY ?? spec.rotation?.[1] ?? spec.rot?.[1] ?? 0);
    const baseScale = Number(spec.scale ?? 1);

    rig.root.position.set(basePos.x, spec.absoluteY ? basePos.y : groundY + basePos.y, basePos.z);
    rig.root.rotation.y = baseYaw;
    if (Number.isFinite(baseScale) && baseScale !== 1) {
      rig.root.scale.setScalar(baseScale);
    }
    rig.root.visible = spec.visible !== false;
    scene.add(rig.root);

    let shadow = null;
    if (spec.contactShadow !== false) {
      shadow = createContactShadowDecal({
        radiusX: Number(spec.shadowRadiusX ?? 0.55) * baseScale,
        radiusZ: Number(spec.shadowRadiusZ ?? 0.55) * baseScale,
        opacity: Number(spec.shadowOpacity ?? 0.36),
        y: groundY + 0.008,
      });
      if (shadow) {
        shadow.position.set(rig.root.position.x, groundY + 0.008, rig.root.position.z);
        scene.add(shadow);
      }
    }

    loadedActors.push({
      id: spec.id ?? `actor_${i}`,
      spec,
      rig,
      root: rig.root,
      model: rig.model,
      mixer: rig.mixer,
      rightHand: rig.rightHand,
      leftHand: rig.leftHand,
      rightHandSocket: rig.rightHandSocket,
      leftHandSocket: rig.leftHandSocket,
      shadow,
      basePos,
      baseYaw,
      baseScale,
      tracks: normalizeTracks(spec),
      keyframes: normalizeKeyframes(spec.keyframes),
    });
  }

  const rawCameraKeyframes = cfg.cameraKeyframes ?? cfg.camera?.keyframes ?? [];
  const cameraSegments = splitCameraSegments(rawCameraKeyframes);
  const calloutItems = Array.isArray(cfg.callouts) ? cfg.callouts : [];
  const badgeItems = Array.isArray(cfg.badges) ? cfg.badges : [];
  const captionItems =
    Array.isArray(captions) && captions.length > 0
      ? captions
      : Array.isArray(cfg.captions)
        ? cfg.captions
        : [];
  const durationSec = Number(cfg.durationSec ?? cfg.duration ?? 10);

  const _tmpFrom = new THREE.Vector3();
  const _tmpTo = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _camTarget = new THREE.Vector3();
  const _rollQuat = new THREE.Quaternion();

  function evaluateActorTransform(entry, t, activeTr) {
    const { spec, root, basePos, baseYaw, baseScale, keyframes } = entry;

    if (keyframes.length > 0) {
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      for (let i = 0; i < keyframes.length; i++) {
        if (keyframes[i].t <= t) prev = keyframes[i];
        if (keyframes[i].t >= t) {
          next = keyframes[i];
          break;
        }
      }
      const span = next.t - prev.t;
      const u = span > 1e-6 ? applyEase((t - prev.t) / span, next.ease ?? prev.ease) : 0;
      toVec3(prev.pos ?? prev.position, _tmpFrom, [basePos.x, basePos.y, basePos.z]);
      toVec3(next.pos ?? next.position, _tmpTo, [_tmpFrom.x, _tmpFrom.y, _tmpFrom.z]);
      _tmpFrom.lerp(_tmpTo, u);
      root.position.set(_tmpFrom.x, spec.absoluteY ? _tmpFrom.y : groundY + _tmpFrom.y, _tmpFrom.z);

      const yA = Number(prev.yaw ?? prev.rotY ?? prev.rotation?.[1] ?? baseYaw);
      const yB = Number(next.yaw ?? next.rotY ?? next.rotation?.[1] ?? yA);
      root.rotation.y = lerpAngle(yA, yB, u);

      const sA = Number(prev.scale ?? baseScale);
      const sB = Number(next.scale ?? sA);
      root.scale.setScalar(sA + (sB - sA) * u);

      root.visible = (prev.visible ?? spec.visible) !== false;
      return;
    }

    if (activeTr) {
      const trDur =
        activeTr.t1 != null
          ? Math.max(1e-6, activeTr.t1 - activeTr.t0)
          : Math.max(1e-6, Number(activeTr.duration ?? activeTr.durationSec ?? 1));
      const u = applyEase((t - activeTr.t0) / trDur, activeTr.ease ?? activeTr.easing);

      if (activeTr.from || activeTr.to) {
        toVec3(activeTr.from ?? activeTr.pos, _tmpFrom, [basePos.x, basePos.y, basePos.z]);
        toVec3(activeTr.to ?? activeTr.from ?? activeTr.pos, _tmpTo, [
          _tmpFrom.x,
          _tmpFrom.y,
          _tmpFrom.z,
        ]);
        _tmpFrom.lerp(_tmpTo, u);
        root.position.set(
          _tmpFrom.x,
          spec.absoluteY ? _tmpFrom.y : groundY + _tmpFrom.y,
          _tmpFrom.z
        );
      } else if (activeTr.pos || activeTr.position) {
        toVec3(activeTr.pos ?? activeTr.position, _tmpFrom, [basePos.x, basePos.y, basePos.z]);
        root.position.set(
          _tmpFrom.x,
          spec.absoluteY ? _tmpFrom.y : groundY + _tmpFrom.y,
          _tmpFrom.z
        );
      }

      if (activeTr.fromYaw != null || activeTr.toYaw != null) {
        const yA = Number(activeTr.fromYaw ?? baseYaw);
        const yB = Number(activeTr.toYaw ?? yA);
        root.rotation.y = lerpAngle(yA, yB, u);
      } else if (activeTr.yaw != null || activeTr.rotY != null) {
        root.rotation.y = Number(activeTr.yaw ?? activeTr.rotY);
      }

      if (activeTr.visible != null) {
        root.visible = activeTr.visible !== false;
      }
    }
  }

  function updateActors(t) {
    for (let i = 0; i < loadedActors.length; i++) {
      const entry = loadedActors[i];
      const { rig, spec, tracks, shadow } = entry;

      let activeIdx = -1;
      for (let j = 0; j < tracks.length; j++) {
        if (tracks[j].t0 <= t) activeIdx = j;
        else break;
      }
      if (activeIdx === -1 && tracks.length > 0) activeIdx = 0;

      const activeTr = activeIdx >= 0 ? tracks[activeIdx] : null;
      const prevTr = activeIdx > 0 ? tracks[activeIdx - 1] : null;

      evaluateActorTransform(entry, t, activeTr);

      if (typeof rig.evaluateAnimation === "function") {
        if (activeTr) {
          const fadeDur = Math.max(0, activeTr.fade);
          const hasPrev = Boolean(prevTr && prevTr.clip && prevTr.clip !== activeTr.clip);
          const elapsed = Math.max(0, t - activeTr.t0);
          const blend = hasPrev && fadeDur > 0 ? Math.min(1, elapsed / fadeDur) : 1;

          rig.evaluateAnimation(t, {
            clip: activeTr.clip ?? spec.defaultClip ?? spec.clip ?? rig.clipNames?.[0] ?? null,
            prevClip: hasPrev && blend < 1 ? prevTr.clip : null,
            blend,
            speed: activeTr.speed,
            clipStart: activeTr.t0,
            prevClipStart: prevTr ? prevTr.t0 : 0,
          });
        } else {
          rig.evaluateAnimation(t, {
            clip: spec.defaultClip ?? spec.clip ?? rig.clipNames?.[0] ?? null,
            prevClip: null,
            blend: 1,
            speed: Number(spec.speed ?? 1),
            clipStart: 0,
            prevClipStart: 0,
          });
        }
      }

      if (shadow) {
        const lift = Math.max(0, rig.root.position.y - groundY);
        shadow.position.set(rig.root.position.x, groundY + 0.008, rig.root.position.z);
        const s = Math.max(0.45, 1 - lift * 0.25);
        shadow.scale.set(s, 1, s);
        shadow.visible = rig.root.visible;
      }
    }
  }

  function updateCamera(t) {
    let activeSegment = null;
    if (cameraSegments.length > 0) {
      activeSegment = cameraSegments[0];
      for (let i = cameraSegments.length - 1; i >= 0; i--) {
        if (t >= cameraSegments[i].startT) {
          activeSegment = cameraSegments[i];
          break;
        }
      }
    }

    const baseCam = typeof cfg.camera === "object" && cfg.camera ? cfg.camera : {};
    const segFirst = activeSegment?.keyframes?.[0];
    const rigSpec = {
      ...baseCam,
      camera: typeof cfg.camera === "string" ? cfg.camera : baseCam.camera,
      move: segFirst?.move ?? cfg.cameraMove ?? baseCam.move,
      ease: segFirst?.ease ?? segFirst?.easing ?? baseCam.ease ?? baseCam.easing,
      shake: segFirst?.shake ?? cfg.cameraShake ?? baseCam.shake,
      livingDrift: segFirst?.livingDrift ?? cfg.livingDrift ?? baseCam.livingDrift,
      spline: segFirst?.spline ?? cfg.cameraSpline ?? baseCam.spline,
      keyframes: activeSegment ? activeSegment.keyframes : undefined,
      duration: durationSec,
      durationSec,
    };

    const shotDur = (typeof durationSec === "number" && durationSec > 0) ? durationSec : (rigSpec?.durationSec ?? rigSpec?.duration ?? 5);
    const pose = evaluateCameraRig(rigSpec, t, shotDur, {
      camPos: rigSpec?.camPos ?? rigSpec?.pos ?? [0, groundY + 1.8, 5.5],
      target: rigSpec?.target ?? [0, groundY + 1.2, 0],
      fov: rigSpec?.fov ?? 45,
    });
    if (!pose) return;

    toVec3(pose.camPos ?? pose.pos ?? pose.position, _camPos, [0, groundY + 1.8, 5.5]);
    toVec3(pose.target ?? pose.lookAt, _camTarget, [0, groundY + 1.2, 0]);

    camera.position.copy(_camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(_camTarget);

    const rollRad = Number(
      pose.rollRad ??
        pose.roll ??
        (pose.rollDeg != null ? THREE.MathUtils.degToRad(pose.rollDeg) : null) ??
        baseCam.rollRad ??
        baseCam.roll ??
        0
    );
    if (rollRad) {
      _rollQuat.setFromAxisAngle(Z_AXIS, rollRad);
      camera.quaternion.multiply(_rollQuat);
    }

    const nextFov = Number(pose.fov ?? baseCam.fov ?? baseFov);
    if (Number.isFinite(nextFov) && Math.abs(nextFov - camera.fov) > 1e-4) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }

  function updateOverlays(t) {
    const activeCallout = findActiveTimedItem(calloutItems, t);

    if (calloutEl) {
      if (activeCallout) {
        const c = activeCallout.item;
        renderCalloutElement(calloutEl, {
          title: c.title ?? c.text ?? "",
          subtitle: c.subtitle ?? c.subtext ?? "",
          ageSec: activeCallout.ageSec,
          durationSec: activeCallout.durationSec,
        });
      } else {
        renderCalloutElement(calloutEl, {});
      }
    }

    if (badgeEl) {
      const badgeTypes = new Set(["red_x", "question", "alert", "counter", "check", ""]);
      const resolveBadge = (b) => {
        if (!b) return { type: "", label: "" };
        if (typeof b === "string") {
          return badgeTypes.has(b)
            ? { type: b, label: "" }
            : { type: "alert", label: b };
        }
        return {
          type: b.type ?? b.kind ?? b.badgeType ?? "alert",
          label: b.label ?? b.text ?? b.title ?? "",
          xPercent: b.xPercent ?? b.x,
          yPercent: b.yPercent ?? b.y,
        };
      };
      const activeBadge = findActiveTimedItem(badgeItems, t);
      if (activeBadge) {
        const { type, label, xPercent, yPercent } = resolveBadge(activeBadge.item);
        renderBadgeElement(badgeEl, type, {
          label,
          xPercent,
          yPercent,
          ageSec: activeBadge.ageSec,
        });
      } else if (activeCallout?.item?.badge) {
        const { type, label, xPercent, yPercent } = resolveBadge(activeCallout.item.badge);
        renderBadgeElement(badgeEl, type, {
          label,
          xPercent,
          yPercent,
          ageSec: activeCallout.ageSec,
        });
      } else if (cfg.badge) {
        const { type, label, xPercent, yPercent } = resolveBadge(cfg.badge);
        renderBadgeElement(badgeEl, type, {
          label,
          xPercent,
          yPercent,
          ageSec: t,
        });
      } else {
        renderBadgeElement(badgeEl, "", {});
      }
    }

    if (captionsEl) {
      const activeCaption = findActiveTimedItem(captionItems, t);
      const text = activeCaption ? (activeCaption.item.text ?? activeCaption.item.caption ?? "") : "";
      captionsEl.textContent = text;
      captionsEl.style.opacity = text ? "1" : "0";
    }
  }

  let disposed = false;

  function renderAt(timeSec = 0) {
    if (disposed) return;
    const t = Math.max(0, Number(timeSec) || 0);
    updateActors(t);
    updateCamera(t);
    updateOverlays(t);
    renderer.render(scene, camera);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    for (let i = 0; i < loadedActors.length; i++) {
      const entry = loadedActors[i];
      if (entry.shadow) {
        scene.remove(entry.shadow);
        disposeObject3D(entry.shadow);
      }
      if (entry.rig?.root) scene.remove(entry.rig.root);
      if (typeof entry.rig?.dispose === "function") {
        entry.rig.dispose();
      } else if (entry.rig?.root) {
        disposeObject3D(entry.rig.root);
      }
    }
    loadedActors.length = 0;

    if (stage?.group) {
      scene.remove(stage.group);
      disposeObject3D(stage.group);
    }
    scene.remove(lightGroup);
    disposeObject3D(scene);

    if (calloutEl) renderCalloutElement(calloutEl, {});
    if (badgeEl) renderBadgeElement(badgeEl, "", {});
    if (captionsEl) {
      captionsEl.textContent = "";
      captionsEl.style.opacity = "0";
    }

    renderer.dispose();
  }

  return { renderAt, scene, camera, renderer, loadedActors, dispose };
}
