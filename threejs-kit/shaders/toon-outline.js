import * as THREE from "three";

/**
 * Shared cel-shaded ink-outline shader helpers matching all 15 analyzed codebruh Shorts.
 */

const gradCache = new Map();

export function getToonGradient(bands = 3) {
  if (gradCache.has(bands)) return gradCache.get(bands);
  const bytes = [];
  for (let i = 0; i < bands; i++) {
    const v = bands === 2 ? (i === 0 ? 150 : 255) : Math.round(132 + (i / (bands - 1)) * 123);
    bytes.push(v, v, v, 255);
  }
  const tex = new THREE.DataTexture(new Uint8Array(bytes), bands, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradCache.set(bands, tex);
  return tex;
}

export function createToonMaterial({ color = 0xffffff, bands = 3, opacity = 1, xray = false, map = null, doubleSide = false } = {}) {
  const effectiveOpacity = xray ? Math.min(opacity, 0.3) : opacity;
  const transparent = xray || effectiveOpacity < 1;
  return new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getToonGradient(bands),
    transparent,
    opacity: effectiveOpacity,
    depthWrite: !xray && effectiveOpacity >= 0.99,
    side: doubleSide || transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function addInkOutline(mesh, { thickness = 0.032, color = 0x1a1a1a, creaseAngle = 24, hull = true, creases = false } = {}) {
  if (!mesh || !mesh.geometry) return mesh;
  const oldHull = mesh.getObjectByName("__ink_hull");
  if (oldHull) mesh.remove(oldHull);
  const oldEdge = mesh.getObjectByName("__ink_edges");
  if (oldEdge) mesh.remove(oldEdge);

  if (hull) {
    const h = new THREE.Mesh(
      mesh.geometry,
      new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
    );
    h.name = "__ink_hull";
    h.scale.setScalar(1 + thickness);
    mesh.add(h);
  }
  if (creases) {
    const edges = new THREE.EdgesGeometry(mesh.geometry, creaseAngle);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.88 }));
    line.name = "__ink_edges";
    mesh.add(line);
  }
  return mesh;
}

export function applyCodebruhStyle(root, { color = null, bands = 3, thickness = 0.03, xray = false, preserveMap = true } = {}) {
  root.traverse((obj) => {
    if (!obj.isMesh || obj.name === "__ink_hull" || obj.name === "__ink_edges") return;
    const orig = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const c = color !== null ? color : orig?.color?.getHex?.() ?? 0xdbeafe;
    const map = preserveMap && !xray ? orig?.map || null : null;
    obj.material = createToonMaterial({ color: c, bands, xray, map });
    addInkOutline(obj, { thickness, hull: !xray, creases: true });
  });
  return root;
}
