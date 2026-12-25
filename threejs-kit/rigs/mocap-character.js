import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  createToonMaterial,
  addInkOutline,
  CODEBRUH_INK_COLOR,
} from "../shaders/toon-outline.js";

const DEFAULT_BASE_COLOR = 0xd8d8dc;

const HAND_EXCLUDE_RE =
  /thumb|index|middle|ring|pinky|little|finger|digit|metacarpal|phalanx|tip|end$|_end|nub|socket|prop|weapon|ik|pole|target|twist|roll/;
const RIGHT_HAND_RE =
  /(^|[^a-z])(mixamorig\d*:?righthand|right[_.\-\s]?hand|hand[_.\-\s]?r|r[_.\-\s]?hand|rhand|bip\d*[_.\-\s]?r[_.\-\s]?hand)([^a-z]|$)/;
const LEFT_HAND_RE =
  /(^|[^a-z])(mixamorig\d*:?lefthand|left[_.\-\s]?hand|hand[_.\-\s]?l|l[_.\-\s]?hand|lhand|bip\d*[_.\-\s]?l[_.\-\s]?hand)([^a-z]|$)/;
const RIGHT_WRIST_RE =
  /(^|[^a-z])(mixamorig\d*:?rightwrist|right[_.\-\s]?wrist|wrist[_.\-\s]?r|r[_.\-\s]?wrist|rwrist)([^a-z]|$)/;
const LEFT_WRIST_RE =
  /(^|[^a-z])(mixamorig\d*:?leftwrist|left[_.\-\s]?wrist|wrist[_.\-\s]?l|l[_.\-\s]?wrist|lwrist)([^a-z]|$)/;

const DISPOSABLE_TEXTURE_KEYS = [
  "map",
  "alphaMap",
  "aoMap",
  "bumpMap",
  "displacementMap",
  "emissiveMap",
  "envMap",
  "lightMap",
  "metalnessMap",
  "normalMap",
  "roughnessMap",
  "specularMap",
];

function isOutlineMesh(obj) {
  return Boolean(
    obj?.userData?.isCodebruhOutline ||
      (typeof obj?.name === "string" && obj.name.includes("__ink_"))
  );
}

function normalizeClipKey(name) {
  return String(name ?? "").trim().toLowerCase();
}

function canonicalBoneKey(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/^mixamorig\d*:?/, "")
    .replace(/[^a-z0-9]/g, "");
}

function wrapClipTime(timeSec, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const mod = timeSec % duration;
  return mod < 0 ? mod + duration : mod;
}

function buildBoneLookup(root) {
  const lookup = new Map();
  root.traverse((obj) => {
    if (!obj.name) return;
    const key = canonicalBoneKey(obj.name);
    if (!key) return;
    if (!lookup.has(key) || obj.isBone) {
      lookup.set(key, obj.name);
    }
  });
  return lookup;
}

function remapClipTrackNames(clip, model, boneLookup) {
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const nodeName = parsed?.nodeName;
    if (!nodeName || model.getObjectByName(nodeName)) continue;
    const targetName = boneLookup.get(canonicalBoneKey(nodeName));
    if (targetName) {
      track.name = targetName + track.name.slice(nodeName.length);
    }
  }
  return clip;
}

function findHandBones(root) {
  let rightHand = null;
  let leftHand = null;
  let rightScore = -1;
  let leftScore = -1;

  root.traverse((obj) => {
    if (!obj.name || isOutlineMesh(obj)) return;
    const raw = obj.name.toLowerCase();
    if (HAND_EXCLUDE_RE.test(raw)) return;

    const boneBonus = obj.isBone ? 10 : 0;

    let rScore = -1;
    if (RIGHT_HAND_RE.test(raw)) rScore = 3 + boneBonus;
    else if (RIGHT_WRIST_RE.test(raw)) rScore = 2 + boneBonus;
    else if (
      raw.includes("hand") &&
      (/(^|[^a-z])(r|right)([^a-z]|$)/.test(raw) || /righthand|handr$/.test(raw))
    ) {
      rScore = 1 + boneBonus;
    }

    if (rScore > rightScore) {
      rightScore = rScore;
      rightHand = obj;
    }

    let lScore = -1;
    if (LEFT_HAND_RE.test(raw)) lScore = 3 + boneBonus;
    else if (LEFT_WRIST_RE.test(raw)) lScore = 2 + boneBonus;
    else if (
      raw.includes("hand") &&
      (/(^|[^a-z])(l|left)([^a-z]|$)/.test(raw) || /lefthand|handl$/.test(raw))
    ) {
      lScore = 1 + boneBonus;
    }

    if (lScore > leftScore) {
      leftScore = lScore;
      leftHand = obj;
    }
  });

  if (rightHand && rightHand === leftHand) {
    if (rightScore >= leftScore) leftHand = null;
    else rightHand = null;
  }

  return { rightHand, leftHand };
}

function attachSocket(bone, name) {
  if (!bone) return null;
  const existing = bone.children.find((c) => c.name === name);
  if (existing) return existing;
  const socket = new THREE.Group();
  socket.name = name;
  bone.add(socket);
  return socket;
}

export function restyleRiggedMeshToCodebruh(
  root,
  {
    colorTint = null,
    inkColor = CODEBRUH_INK_COLOR,
    outlineScale = 0.012,
    bands = 2,
  } = {}
) {
  if (!root) return root;

  const tint = colorTint != null ? new THREE.Color(colorTint) : null;
  const meshes = [];
  root.traverse((obj) => {
    if ((obj.isMesh || obj.isSkinnedMesh) && !isOutlineMesh(obj)) {
      meshes.push(obj);
    }
  });

  const materialCache = new Map();
  const convertMaterial = (mat) => {
    if (mat && materialCache.has(mat)) return materialCache.get(mat);

    const map = mat?.map ?? null;
    const baseColor = mat?.color
      ? mat.color.clone()
      : new THREE.Color(DEFAULT_BASE_COLOR);
    const color = map
      ? tint
        ? tint.clone()
        : 0xffffff
      : tint
        ? baseColor.multiply(tint)
        : baseColor;

    const toon = createToonMaterial({ color, map, bands });
    if (mat) {
      if (mat.side !== undefined) toon.side = mat.side;
      if (mat.transparent) {
        toon.transparent = true;
        if (mat.opacity !== undefined) toon.opacity = mat.opacity;
      }
      if (mat.alphaTest) toon.alphaTest = mat.alphaTest;
      if (mat.vertexColors) toon.vertexColors = true;
      if (mat.name) toon.name = mat.name;
      materialCache.set(mat, toon);
    }
    return toon;
  };

  for (const mesh of meshes) {
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(convertMaterial)
      : convertMaterial(mesh.material);

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.isSkinnedMesh) mesh.frustumCulled = false;

    if (outlineScale > 0) {
      if (!mesh.children.some(isOutlineMesh)) {
        addInkOutline(mesh, {
          extrude: outlineScale,
          color: inkColor,
          hull: true,
          castShadow: true,
        });
      }
      if (mesh.isSkinnedMesh) {
        for (const child of mesh.children) {
          if (isOutlineMesh(child)) child.frustumCulled = false;
        }
      }
    }
  }

  for (const oldMat of materialCache.keys()) {
    if (typeof oldMat.dispose === "function") oldMat.dispose();
  }

  return root;
}

export async function loadMocapCharacter({
  url,
  extraClipUrls = {},
  height = 1.75,
  colorTint = null,
  outlineScale = 0.01,
  faceForwardFlip = false,
  inkColor = CODEBRUH_INK_COLOR,
  bands = 2,
} = {}) {
  if (!url) {
    throw new Error("loadMocapCharacter requires a non-empty `url`.");
  }

  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;

  const root = new THREE.Group();
  root.name = "mocap_character_root";
  root.add(model);

  if (faceForwardFlip) {
    model.rotation.y += Math.PI;
  }

  const skinnedMeshes = [];
  model.traverse((obj) => {
    if (obj.isSkinnedMesh) skinnedMeshes.push(obj);
  });

  root.updateMatrixWorld(true);
  for (const sm of skinnedMeshes) {
    if (sm.skeleton) sm.skeleton.update();
  }

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (!box.isEmpty() && size.y > 1e-4 && Number.isFinite(height) && height > 0) {
    model.scale.multiplyScalar(height / size.y);
    root.updateMatrixWorld(true);
    for (const sm of skinnedMeshes) {
      if (sm.skeleton) sm.skeleton.update();
    }
    box.setFromObject(model);
  }

  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  }

  restyleRiggedMeshToCodebruh(model, {
    colorTint,
    inkColor,
    outlineScale,
    bands,
  });

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  const actionAliases = new Map();
  const boneLookup = buildBoneLookup(model);

  const registerClip = (rawClip, explicitName = null) => {
    if (!rawClip) return;
    const clip = remapClipTrackNames(rawClip.clone(), model, boneLookup);
    const key = normalizeClipKey(explicitName ?? clip.name);
    if (!key) return;
    clip.name = key;

    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.enabled = true;
    actions[key] = action;

    if (key.includes("|")) {
      const shortKey = key.split("|").pop().trim();
      if (shortKey && !actions[shortKey] && !actionAliases.has(shortKey)) {
        actionAliases.set(shortKey, action);
      }
    }
  };

  for (let i = 0; i < (gltf.animations?.length ?? 0); i++) {
    const clip = gltf.animations[i];
    registerClip(clip, clip.name || `clip_${i}`);
  }

  const extraEntries = Object.entries(extraClipUrls || {}).filter(([, u]) =>
    Boolean(u)
  );
  if (extraEntries.length > 0) {
    const loadedExtras = await Promise.all(
      extraEntries.map(async ([alias, clipUrl]) => {
        const extraGltf = await loader.loadAsync(clipUrl);
        return [alias, extraGltf.animations?.[0] ?? null];
      })
    );
    for (const [alias, clip] of loadedExtras) {
      if (clip) registerClip(clip, alias);
    }
  }

  const clipNames = Object.keys(actions);
  const fallbackAction = clipNames.length > 0 ? actions[clipNames[0]] : null;

  const { rightHand, leftHand } = findHandBones(model);
  const rightHandSocket = attachSocket(rightHand, "rightHandSocket");
  const leftHandSocket = attachSocket(leftHand, "leftHandSocket");

  const resolveAction = (name) => {
    if (name == null) return null;
    const key = normalizeClipKey(name);
    return actions[key] ?? actionAliases.get(key) ?? null;
  };

  function evaluateAnimation(
    timeSec,
    {
      clip = "idle",
      prevClip = null,
      blend = 1.0,
      speed = 1.0,
      clipStart = 0.0,
      prevClipStart = 0.0,
    } = {}
  ) {
    const curAction = resolveAction(clip) ?? fallbackAction;
    const prevAction = prevClip != null ? resolveAction(prevClip) : null;

    mixer.stopAllAction();

    if (curAction || prevAction) {
      const t = Number.isFinite(timeSec) ? timeSec : 0;
      const s = Number.isFinite(speed) ? speed : 1;
      const w = Math.max(0, Math.min(1, Number.isFinite(blend) ? blend : 1));
      const prevW = 1 - w;

      const activate = (action, startSec, weight) => {
        const dur = action.getClip().duration;
        const start = Number.isFinite(startSec) ? startSec : 0;
        const localTime = wrapClipTime((t - start) * s, dur);
        action.reset().play();
        action.setEffectiveTimeScale(1);
        action.setEffectiveWeight(weight);
        action.time = localTime;
      };

      if (prevAction && curAction && prevAction !== curAction && prevW > 1e-4) {
        activate(prevAction, prevClipStart, prevW);
        if (w > 1e-4) activate(curAction, clipStart, w);
      } else if (curAction) {
        activate(curAction, clipStart, 1);
      } else if (prevAction) {
        activate(prevAction, prevClipStart, 1);
      }

      mixer.update(0);
    }

    root.updateMatrixWorld(true);
    for (const sm of skinnedMeshes) {
      if (sm.skeleton) sm.skeleton.update();
    }
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    root.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          materials.add(m);
          for (const key of DISPOSABLE_TEXTURE_KEYS) {
            if (m[key]?.isTexture) textures.add(m[key]);
          }
          if (m.uniforms) {
            for (const u of Object.values(m.uniforms)) {
              if (u?.value?.isTexture) textures.add(u.value);
            }
          }
        }
      }
    });

    for (const tex of textures) tex.dispose();
    for (const mat of materials) mat.dispose();
    for (const geo of geometries) geo.dispose();

    if (root.parent) root.parent.remove(root);
  }

  return {
    root,
    model,
    mixer,
    actions,
    rightHand,
    leftHand,
    rightHandSocket,
    leftHandSocket,
    clipNames,
    evaluateAnimation,
    dispose,
  };
}
