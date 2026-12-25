import * as THREE from "three";

/**
 * Shared cel-shaded ink-outline helpers matching all 15 analyzed codebruh Shorts.
 * Uses vertex-normal-extruded ShaderMaterial BackSide hulls (uniform width on thin
 * limbs/fingers/hair/noses, ZERO stretched scale-hull blobs!) supporting both
 * static Mesh and SkinnedMesh.
 */

export const CODEBRUH_INK_COLOR = 0x191413;

const gradientCache = new Map();
const noopRaycast = () => {};

const OUTLINE_VERT = /* glsl */ `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform float uThickness;
void main() {
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * uThickness;
  #include <project_vertex>
}`;

const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function getToonGradient(bands = 3) {
  const count = Math.max(2, Math.round(bands));
  if (gradientCache.has(count)) return gradientCache.get(count);

  const presets = { 2: [182, 255], 3: [158, 214, 255], 4: [144, 186, 224, 255] };
  const steps = presets[count] || Array.from(
    { length: count },
    (_, i) => Math.round(146 + (109 * i) / (count - 1))
  );
  const data = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    data.set([steps[i], steps[i], steps[i], 255], i * 4);
  }

  const tex = new THREE.DataTexture(data, count, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  gradientCache.set(count, tex);
  return tex;
}

export function createToonMaterial({
  color = 0xffffff,
  bands = 3,
  opacity = 1,
  xray = false,
  map = null,
  doubleSide = false,
} = {}) {
  const finalOpacity = xray ? Math.min(opacity, 0.30) : opacity;
  const transparent = xray || finalOpacity < 1;
  return new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getToonGradient(bands),
    opacity: finalOpacity,
    transparent,
    depthWrite: !transparent,
    side: doubleSide || transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function resolveExtrude(thickness, extrude) {
  if (typeof extrude === "number" && Number.isFinite(extrude)) return Math.max(0, extrude);
  if (!thickness || thickness <= 0) return 0;
  // Convert legacy scale ratios (~0.02..0.06) to uniform normal extrusion (~0.004..0.012m)
  return THREE.MathUtils.clamp(thickness * 0.22, 0.003, 0.02);
}

export function addInkOutline(
  mesh,
  {
    thickness = 0.032,
    extrude,
    color = CODEBRUH_INK_COLOR,
    creaseAngle = 28,
    hull = true,
    creases = false,
    castShadow = true,
  } = {}
) {
  if (!mesh?.isMesh || !mesh.geometry || mesh.userData?.isCodebruhOutline) return mesh;

  for (let i = mesh.children.length - 1; i >= 0; i--) {
    const child = mesh.children[i];
    if (child.userData?.isCodebruhOutline || child.name === "__ink_hull" || child.name === "__ink_edges") {
      if (child.isLineSegments) child.geometry.dispose();
      child.material?.dispose?.();
      mesh.remove(child);
    }
  }

  if (castShadow) mesh.castShadow = true;

  const dist = resolveExtrude(thickness, extrude);
  if (hull && dist > 0) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      uniforms: { uThickness: { value: dist }, uColor: { value: new THREE.Color(color) } },
      side: THREE.BackSide,
      depthWrite: true,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: 1.5,
      polygonOffsetUnits: 2,
    });
    let hullMesh;
    if (mesh.isSkinnedMesh) {
      hullMesh = new THREE.SkinnedMesh(mesh.geometry, mat);
      hullMesh.bindMode = mesh.bindMode;
      hullMesh.bind(mesh.skeleton, mesh.bindMatrix);
    } else {
      hullMesh = new THREE.Mesh(mesh.geometry, mat);
    }
    if (mesh.morphTargetInfluences) {
      hullMesh.morphTargetInfluences = mesh.morphTargetInfluences;
      hullMesh.morphTargetDictionary = mesh.morphTargetDictionary;
    }
    hullMesh.name = "__ink_hull";
    hullMesh.castShadow = false;
    hullMesh.receiveShadow = false;
    hullMesh.frustumCulled = mesh.frustumCulled;
    hullMesh.raycast = noopRaycast;
    hullMesh.userData.isCodebruhOutline = true;
    mesh.add(hullMesh);
  }

  if (creases && !mesh.isSkinnedMesh) {
    const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, creaseAngle);
    if (edgeGeo.attributes.position.count > 0) {
      const creaseLines = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.78, depthWrite: true })
      );
      creaseLines.name = "__ink_edges";
      creaseLines.castShadow = false;
      creaseLines.raycast = noopRaycast;
      creaseLines.userData.isCodebruhOutline = true;
      mesh.add(creaseLines);
    } else {
      edgeGeo.dispose();
    }
  }

  return mesh;
}

export function applyCodebruhStyle(
  root,
  {
    color = null,
    bands = 3,
    thickness = 0.032,
    extrude,
    inkColor = CODEBRUH_INK_COLOR,
    xray = false,
    preserveMap = true,
    creases = true,
  } = {}
) {
  if (!root) return root;
  const meshes = [];
  root.traverse((obj) => {
    if (
      !obj.isMesh ||
      obj.userData?.isCodebruhOutline ||
      obj.name === "__ink_hull" ||
      obj.name === "__ink_edges" ||
      obj.name === "__contact_shadow"
    ) {
      return;
    }
    meshes.push(obj);
  });

  for (const obj of meshes) {
    const orig = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const c = color !== null ? color : orig?.color?.getHex?.() ?? 0xdbeafe;
    const map = preserveMap && !xray ? orig?.map || null : null;
    obj.material = createToonMaterial({ color: c, bands, xray, map });
    addInkOutline(obj, { thickness, extrude, color: inkColor, hull: !xray, creases });
  }
  return root;
}
