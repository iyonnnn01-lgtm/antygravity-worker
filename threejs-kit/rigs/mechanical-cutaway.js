import * as THREE from "three";
import { createToonMaterial } from "../shaders/toon-outline.js";

/**
 * Cutaway / X-Ray ghost shell & exploded-view controller
 * matching codebruh ATM, Storm Chaser, Container, Drone, & Grill explainers.
 */

export function createCutawayController(root, { xrayParts = [], explodedOffsets = {} } = {}) {
  const xrayTargets = [];
  const explodedTargets = [];

  root.traverse((obj) => {
    if (xrayParts.includes(obj.name) && obj.isMesh) {
      xrayTargets.push({ mesh: obj, originalMat: obj.material });
    }
    if (explodedOffsets[obj.name]) {
      explodedTargets.push({
        obj,
        basePos: obj.position.clone(),
        offset: new THREE.Vector3(...explodedOffsets[obj.name]),
      });
    }
  });

  return {
    /** Toggle X-ray ghost transparency (0 = solid, 1 = transparent shell). */
    setXRay(amount = 1) {
      const a = Math.max(0, Math.min(1, amount));
      for (const item of xrayTargets) {
        if (a <= 0.02) {
          item.mesh.material = item.originalMat;
        } else {
          const baseHex = item.originalMat?.color?.getHex?.() ?? 0x246bce;
          item.mesh.material = createToonMaterial({ color: baseHex, xray: true, opacity: 1 - a * 0.72 });
        }
      }
    },

    /** Interpolate exploded view separation (0 = assembled, 1 = fully exploded). */
    setExplode(amount = 0) {
      const a = Math.max(0, Math.min(1, amount));
      for (const item of explodedTargets) {
        item.obj.position.copy(item.basePos).addScaledVector(item.offset, a);
      }
    },
  };
}
