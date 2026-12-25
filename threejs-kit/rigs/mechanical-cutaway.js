import * as THREE from "three";
import { createToonMaterial } from "../shaders/toon-outline.js";

const EPS = 1e-3;
const XRAY_MIN_OPACITY = 0.18;
const OUTLINE_HIDE_THRESHOLD = 0.85;
const SLICE_PAD = 0.01;
const XRAY_TINT = new THREE.Color(0x7dd3fc);
const FALLBACK_COLOR = new THREE.Color(0xb8d4e8);
const TMP_COLOR = new THREE.Color();

function toFinite(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(value) {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function isOutlineNode(obj, root) {
  let cur = obj;
  while (cur) {
    if (
      (cur.userData && cur.userData.isCodebruhOutline === true) ||
      cur.name === "__ink_hull" ||
      cur.name === "__ink_edges"
    ) {
      return true;
    }
    if (cur === root) break;
    cur = cur.parent;
  }
  return false;
}

function isHullNode(obj) {
  return (
    obj.name === "__ink_hull" ||
    Boolean(obj.userData && obj.userData.outlineType === "hull")
  );
}

function matchesXRay(obj, root, nameSet, objSet) {
  let cur = obj;
  while (cur) {
    if (objSet.has(cur) || (cur.name && nameSet.has(cur.name))) {
      return true;
    }
    if (cur === root) break;
    cur = cur.parent;
  }
  return false;
}

function extractColor(mat, target) {
  if (mat) {
    if (mat.color && mat.color.isColor) return target.copy(mat.color);
    const u = mat.uniforms;
    if (u) {
      if (u.uColor && u.uColor.value && u.uColor.value.isColor) {
        return target.copy(u.uColor.value);
      }
      if (u.color && u.color.value && u.color.value.isColor) {
        return target.copy(u.color.value);
      }
    }
  }
  return target.copy(FALLBACK_COLOR);
}

function getBaseOpacity(mat) {
  if (!mat) return 1;
  if (typeof mat.opacity === "number" && Number.isFinite(mat.opacity)) {
    return mat.opacity;
  }
  const u = mat.uniforms;
  if (u) {
    if (u.uOpacity && typeof u.uOpacity.value === "number" && Number.isFinite(u.uOpacity.value)) {
      return u.uOpacity.value;
    }
    if (u.opacity && typeof u.opacity.value === "number" && Number.isFinite(u.opacity.value)) {
      return u.opacity.value;
    }
  }
  return 1;
}

function applyMaterialOpacity(mat, opacity, depthWrite) {
  if (!mat) return;
  mat.transparent = true;
  mat.depthWrite = depthWrite;
  if ("opacity" in mat) mat.opacity = opacity;
  const u = mat.uniforms;
  if (u) {
    if (u.uOpacity && "value" in u.uOpacity) u.uOpacity.value = opacity;
    if (u.opacity && "value" in u.opacity) u.opacity.value = opacity;
  }
}

function createGhostMaterial(srcMat) {
  if (!srcMat) return null;
  extractColor(srcMat, TMP_COLOR).lerp(XRAY_TINT, 0.55);

  let mat = null;
  try {
    mat = createToonMaterial({
      color: TMP_COLOR.getHex(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  } catch {
    mat = null;
  }

  if (!mat || !mat.isMaterial) {
    mat = new THREE.MeshToonMaterial({
      color: TMP_COLOR.clone(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  mat.transparent = true;
  mat.depthWrite = false;
  mat.side = THREE.DoubleSide;
  if (mat.color && mat.color.isColor) mat.color.copy(TMP_COLOR);
  if (mat.emissive && mat.emissive.isColor) {
    mat.emissive.copy(XRAY_TINT);
    if ("emissiveIntensity" in mat) mat.emissiveIntensity = 0.22;
  }
  mat.userData = { ...(mat.userData || {}), isXRayGhost: true };
  return mat;
}

function parseOffset(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    return new THREE.Vector3(
      toFinite(raw[0], 0),
      toFinite(raw[1], 0),
      toFinite(raw[2], 0)
    );
  }
  if (typeof raw === "object") {
    return new THREE.Vector3(
      toFinite(raw.x, 0),
      toFinite(raw.y, 0),
      toFinite(raw.z, 0)
    );
  }
  return null;
}

export function createCutawayController(
  root,
  { xrayParts = [], explodedOffsets = {} } = {}
) {
  if (!root || typeof root.traverse !== "function") {
    const noop = () => {};
    return {
      setXRay: noop,
      setExplode: noop,
      setSlice: noop,
      reset: noop,
      dispose: noop,
    };
  }

  const xrayNameSet = new Set();
  const xrayObjSet = new Set();
  if (xrayParts && typeof xrayParts[Symbol.iterator] === "function") {
    for (const part of xrayParts) {
      if (typeof part === "string" && part.length > 0) {
        xrayNameSet.add(part);
      } else if (part && part.isObject3D) {
        xrayObjSet.add(part);
      }
    }
  }

  const offsetMap = new Map();
  if (explodedOffsets && typeof explodedOffsets === "object") {
    const keys = Object.keys(explodedOffsets);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const vec = parseOffset(explodedOffsets[key]);
      if (vec) offsetMap.set(key, vec);
    }
  }

  const xrayMeshes = [];
  const xrayOutlines = [];
  const explodeEntries = [];
  const ownedMaterials = new Set();
  const clipMaterialSet = new Set();
  const clipEntries = [];

  const slicePlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), Infinity);
  const slicePlanesArray = [slicePlane];
  const sliceBox = new THREE.Box3();
  let sliceBoundsReady = false;
  let sliceActive = false;
  let disposed = false;

  function registerClippable(mat) {
    if (!mat || !mat.isMaterial || clipMaterialSet.has(mat)) return;
    clipMaterialSet.add(mat);
    const origPlanes = mat.clippingPlanes;
    const activePlanes =
      Array.isArray(origPlanes) && origPlanes.length > 0
        ? origPlanes.concat(slicePlane)
        : slicePlanesArray;
    clipEntries.push({
      mat,
      origPlanes,
      origClipShadows: Boolean(mat.clipShadows),
      activePlanes,
    });
  }

  function registerMaterials(materialProp) {
    if (!materialProp) return;
    if (Array.isArray(materialProp)) {
      for (let i = 0; i < materialProp.length; i++) {
        registerClippable(materialProp[i]);
      }
    } else {
      registerClippable(materialProp);
    }
  }

  root.traverse((node) => {
    if (node.name && offsetMap.has(node.name)) {
      explodeEntries.push({
        object: node,
        basePos: node.position.clone(),
        offset: offsetMap.get(node.name),
      });
    }

    registerMaterials(node.material);

    const inXRay = matchesXRay(node, root, xrayNameSet, xrayObjSet);
    if (!inXRay) return;

    if (isOutlineNode(node, root)) {
      const origMat = node.material;
      let fadeMat = null;
      let fadeList = null;

      if (Array.isArray(origMat)) {
        fadeMat = new Array(origMat.length);
        fadeList = [];
        for (let i = 0; i < origMat.length; i++) {
          const m = origMat[i];
          if (m && typeof m.clone === "function") {
            const cloned = m.clone();
            ownedMaterials.add(cloned);
            registerClippable(cloned);
            fadeMat[i] = cloned;
            fadeList.push({ mat: cloned, baseOpacity: getBaseOpacity(m) });
          } else {
            fadeMat[i] = m;
          }
        }
      } else if (origMat && typeof origMat.clone === "function") {
        fadeMat = origMat.clone();
        ownedMaterials.add(fadeMat);
        registerClippable(fadeMat);
        fadeList = [{ mat: fadeMat, baseOpacity: getBaseOpacity(origMat) }];
      }

      xrayOutlines.push({
        object: node,
        isHull: isHullNode(node),
        origVisible: node.visible,
        origMaterial: origMat,
        fadeMaterial: fadeMat,
        fadeList,
      });
      return;
    }

    if (!node.isMesh || !node.material) return;

    const origMat = node.material;
    let ghostMat = null;
    let ghostList = null;

    if (Array.isArray(origMat)) {
      ghostMat = new Array(origMat.length);
      ghostList = [];
      for (let i = 0; i < origMat.length; i++) {
        const g = createGhostMaterial(origMat[i]);
        ghostMat[i] = g;
        if (g) {
          ownedMaterials.add(g);
          registerClippable(g);
          ghostList.push(g);
        }
      }
    } else {
      ghostMat = createGhostMaterial(origMat);
      if (ghostMat) {
        ownedMaterials.add(ghostMat);
        registerClippable(ghostMat);
        ghostList = [ghostMat];
      }
    }

    if (ghostList && ghostList.length > 0) {
      xrayMeshes.push({
        mesh: node,
        origMaterial: origMat,
        origRenderOrder: node.renderOrder,
        xrayMaterial: ghostMat,
        xrayList: ghostList,
      });
    }
  });

  function ensureSliceBounds() {
    if (sliceBoundsReady && !sliceBox.isEmpty()) return true;
    root.updateWorldMatrix(true, true);
    sliceBox.setFromObject(root);
    sliceBoundsReady = !sliceBox.isEmpty();
    return sliceBoundsReady;
  }

  function applySliceState(active) {
    if (sliceActive === active) return;
    sliceActive = active;
    for (let i = 0; i < clipEntries.length; i++) {
      const entry = clipEntries[i];
      if (active) {
        entry.mat.clippingPlanes = entry.activePlanes;
        entry.mat.clipShadows = true;
      } else {
        entry.mat.clippingPlanes = entry.origPlanes;
        entry.mat.clipShadows = entry.origClipShadows;
      }
    }
  }

  function setXRay(amount = 1) {
    if (disposed) return;
    const a = clamp01(toFinite(amount, 0));
    const active = a > EPS;

    const ghostOpacity = 1 - a * (1 - XRAY_MIN_OPACITY);
    for (let i = 0; i < xrayMeshes.length; i++) {
      const entry = xrayMeshes[i];
      if (!active) {
        entry.mesh.material = entry.origMaterial;
        entry.mesh.renderOrder = entry.origRenderOrder;
      } else {
        entry.mesh.material = entry.xrayMaterial;
        entry.mesh.renderOrder = entry.origRenderOrder + 1;
        const list = entry.xrayList;
        for (let j = 0; j < list.length; j++) {
          applyMaterialOpacity(list[j], ghostOpacity, false);
        }
      }
    }

    const linearFade = clamp01(1 - a / OUTLINE_HIDE_THRESHOLD);
    const hullFade = linearFade * linearFade;
    const outlineVisible = a < OUTLINE_HIDE_THRESHOLD;

    for (let i = 0; i < xrayOutlines.length; i++) {
      const entry = xrayOutlines[i];
      if (!active) {
        entry.object.visible = entry.origVisible;
        if (entry.origMaterial) entry.object.material = entry.origMaterial;
      } else {
        const show = entry.origVisible && outlineVisible;
        entry.object.visible = show;
        if (show && entry.fadeMaterial) {
          entry.object.material = entry.fadeMaterial;
          const list = entry.fadeList;
          const factor = entry.isHull ? hullFade : linearFade;
          if (list) {
            for (let j = 0; j < list.length; j++) {
              const item = list[j];
              applyMaterialOpacity(item.mat, item.baseOpacity * factor, false);
            }
          }
        }
      }
    }
  }

  function setExplode(amount = 0) {
    if (disposed) return;
    const t = toFinite(amount, 0);
    for (let i = 0; i < explodeEntries.length; i++) {
      const entry = explodeEntries[i];
      const b = entry.basePos;
      const o = entry.offset;
      entry.object.position.set(
        b.x + o.x * t,
        b.y + o.y * t,
        b.z + o.z * t
      );
    }
  }

  function setSlice(amount = 0, axis = "z") {
    if (disposed) return;
    const a = clamp01(toFinite(amount, 0));
    if (a <= EPS) {
      applySliceState(false);
      return;
    }

    if (!ensureSliceBounds()) return;

    let minVal = sliceBox.min.z;
    let maxVal = sliceBox.max.z;
    let positive = true;

    switch (typeof axis === "string" ? axis.toLowerCase() : "z") {
      case "x":
        slicePlane.normal.set(-1, 0, 0);
        minVal = sliceBox.min.x;
        maxVal = sliceBox.max.x;
        positive = true;
        break;
      case "-x":
        slicePlane.normal.set(1, 0, 0);
        minVal = sliceBox.min.x;
        maxVal = sliceBox.max.x;
        positive = false;
        break;
      case "y":
        slicePlane.normal.set(0, -1, 0);
        minVal = sliceBox.min.y;
        maxVal = sliceBox.max.y;
        positive = true;
        break;
      case "-y":
        slicePlane.normal.set(0, 1, 0);
        minVal = sliceBox.min.y;
        maxVal = sliceBox.max.y;
        positive = false;
        break;
      case "-z":
        slicePlane.normal.set(0, 0, 1);
        minVal = sliceBox.min.z;
        maxVal = sliceBox.max.z;
        positive = false;
        break;
      default:
        slicePlane.normal.set(0, 0, -1);
        minVal = sliceBox.min.z;
        maxVal = sliceBox.max.z;
        positive = true;
        break;
    }

    const lo = minVal - SLICE_PAD;
    const hi = maxVal + SLICE_PAD;
    slicePlane.constant = positive
      ? hi + (lo - hi) * a
      : -(lo + (hi - lo) * a);

    applySliceState(true);
  }

  function reset() {
    if (disposed) return;
    setXRay(0);
    setExplode(0);
    setSlice(0);
  }

  function dispose() {
    if (disposed) return;
    reset();
    disposed = true;
    for (const mat of ownedMaterials) {
      if (mat && typeof mat.dispose === "function") {
        mat.dispose();
      }
    }
    ownedMaterials.clear();
    clipMaterialSet.clear();
    xrayMeshes.length = 0;
    xrayOutlines.length = 0;
    explodeEntries.length = 0;
    clipEntries.length = 0;
  }

  return {
    setXRay,
    setExplode,
    setSlice,
    reset,
    dispose,
  };
}
