import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { getToonGradient, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";

/**
 * Loads ANY Mixamo / GLTF rigged humanoid .glb character and restyles it to
 * codebruh 2-band cel-shading WITH animated skeletal ink outlines (SkinnedMesh BackSide hull
 * sharing the exact skeleton & bindMatrix — never freezes or breaks bone deformations!).
 *
 * Also supports:
 * - Deterministic AnimationMixer scrubbing + smooth crossfades across parallel shards
 * - Automatic Mixamo/Three.js hand-bone discovery for attaching prop tools
 * - Extra external Mixamo clip merging (e.g. Idle.glb, Walk.glb, Throw.glb, Panic.glb)
 */

const HAND_RIGHT_NAMES = ["mixamorigRightHand", "RightHand", "hand_r", "Hand_R", "R_Hand"];
const HAND_LEFT_NAMES  = ["mixamorigLeftHand",  "LeftHand",  "hand_l", "Hand_L", "L_Hand"];

function findBone(root, candidates) {
  let found = null;
  root.traverse((obj) => {
    if (found) return;
    if (candidates.some((c) => obj.name === c || obj.name.endsWith(c))) {
      found = obj;
    }
  });
  return found;
}

/**
 * Converts a rigged Mesh / SkinnedMesh into crisp 2-band codebruh toon shading
 * while preserving skeletal skinning & adding an animated BackSide ink hull!
 */
export function restyleRiggedMeshToCodebruh(
  root,
  {
    colorTint = null,
    inkColor = CODEBRUH_INK_COLOR,
    outlineScale = 0.018,
    bands = 2,
  } = {}
) {
  const gradient = getToonGradient(bands);
  const meshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && !obj.name.startsWith("__ink_")) meshes.push(obj);
  });

  for (const mesh of meshes) {
    const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const baseColor = colorTint !== null ? new THREE.Color(colorTint) : (orig?.color ? orig.color.clone() : new THREE.Color(0xdbeafe));
    const map = orig?.map || null;

    mesh.material = new THREE.MeshToonMaterial({
      color: map ? 0xffffff : baseColor,
      map,
      gradientMap: gradient,
      side: orig?.side ?? THREE.FrontSide,
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Animated ink outline that bends cleanly with the skeleton!
    const hullMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(inkColor) },
        uThickness: { value: outlineScale },
      },
      side: THREE.BackSide,
      vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        uniform float uThickness;
        void main() {
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          transformed += normalize(objectNormal) * uThickness;
          #include <skinning_vertex>
          #include <project_vertex>
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
        }
      `,
    });

    if (mesh.isSkinnedMesh) {
      const outline = new THREE.SkinnedMesh(mesh.geometry, hullMat);
      outline.name = `__ink_${mesh.name}`;
      outline.bind(mesh.skeleton, mesh.bindMatrix);
      outline.castShadow = false;
      outline.receiveShadow = false;
      outline.frustumCulled = false;
      mesh.parent?.add(outline);
    } else {
      const outline = new THREE.Mesh(mesh.geometry, hullMat);
      outline.name = `__ink_${mesh.name}`;
      outline.position.copy(mesh.position);
      outline.rotation.copy(mesh.rotation);
      outline.scale.copy(mesh.scale);
      outline.castShadow = false;
      mesh.parent?.add(outline);
    }
  }
  return root;
}

/**
 * Load a rigged humanoid .glb character with optional extra Mixamo clip URLs.
 */
export async function loadMocapCharacter({
  url,
  extraClipUrls = {},
  height = 1.75,
  colorTint = null,
  outlineScale = 0.014,
  faceForwardFlip = false,
} = {}) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const wrapper = new THREE.Group();
  const model = gltf.scene;
  if (faceForwardFlip) model.rotation.y = Math.PI;
  wrapper.add(model);

  // Normalize height cleanly to real-world meters (e.g. 1.75m = 5'9")
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrapper);
  const rawH = Math.max(0.01, box.max.y - box.min.y);
  const scale = height / rawH;
  wrapper.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(wrapper);
  model.position.y -= box2.min.y / scale;

  restyleRiggedMeshToCodebruh(model, { colorTint, outlineScale });

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();

  for (const clip of gltf.animations || []) {
    const key = clip.name.toLowerCase();
    actions.set(key, mixer.clipAction(clip));
    actions.set(clip.name, mixer.clipAction(clip));
  }

  // Merge external Mixamo clip .glb files (if user dropped any in assets/animations/)
  for (const [alias, clipUrl] of Object.entries(extraClipUrls)) {
    try {
      const cGltf = await loader.loadAsync(clipUrl);
      const clip = cGltf.animations?.[0];
      if (clip) {
        const act = mixer.clipAction(clip);
        actions.set(alias.toLowerCase(), act);
        actions.set(alias, act);
      }
    } catch {
      // Optional clip missing — gracefully continue with embedded clips
    }
  }

  const rightHand = findBone(model, HAND_RIGHT_NAMES);
  const leftHand = findBone(model, HAND_LEFT_NAMES);

  // Helper: find best matching clip case-insensitively
  function getAction(name) {
    if (!name) return null;
    if (actions.has(name)) return actions.get(name);
    const low = name.toLowerCase();
    if (actions.has(low)) return actions.get(low);
    for (const [k, act] of actions.entries()) {
      if (k.toLowerCase().includes(low)) return act;
    }
    return actions.values().next().value || null;
  }

  /**
   * 100% deterministic pose evaluator (safe for out-of-order multi-shard rendering!).
   * Supports smooth crossfade blending between prevClip and currClip!
   */
  function evaluateAnimation(timeSec, { clip = "idle", prevClip = null, blend = 1.0, speed = 1.0, clipStart = 0.0 } = {}) {
    mixer.stopAllAction();
    const curr = getAction(clip);
    const prev = prevClip && prevClip !== clip && blend < 0.999 ? getAction(prevClip) : null;

    if (curr) {
      curr.reset();
      curr.enabled = true;
      curr.setLoop(THREE.LoopRepeat, Infinity);
      curr.setEffectiveWeight(prev ? blend : 1.0);
      curr.time = Math.max(0, (timeSec - clipStart) * speed) % Math.max(0.01, curr.getClip().duration);
      curr.play();
    }
    if (prev) {
      prev.reset();
      prev.enabled = true;
      prev.setLoop(THREE.LoopRepeat, Infinity);
      prev.setEffectiveWeight(1.0 - blend);
      prev.time = Math.max(0, timeSec * speed) % Math.max(0.01, prev.getClip().duration);
      prev.play();
    }
    mixer.update(0);
    wrapper.updateMatrixWorld(true);
  }

  return {
    root: wrapper,
    model,
    mixer,
    actions,
    rightHand,
    leftHand,
    clipNames: [...new Set((gltf.animations || []).map((c) => c.name))],
    evaluateAnimation,
  };
}
