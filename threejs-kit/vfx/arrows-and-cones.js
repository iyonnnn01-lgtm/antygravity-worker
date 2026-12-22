import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * 3D explainer arrows & tractor/sensor cones inspired by codebruh Drone, Alien & Storm shots.
 */

export function createCurvedArrow3D({ radius = 1.6, arcAngle = Math.PI * 1.15, direction = "ccw", color = 0x3aa8e8, tube = 0.085 } = {}) {
  const g = new THREE.Group();
  const mat = createToonMaterial({ color, bands: 2 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 48, arcAngle), mat);
  arc.rotation.x = Math.PI / 2;
  addInkOutline(arc, { hull: true, thickness: 0.045 });
  g.add(arc);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(tube * 2.5, tube * 5.2, 12), mat);
  const endAng = direction === "cw" ? 0 : arcAngle;
  tip.position.set(Math.cos(endAng) * radius, 0, Math.sin(endAng) * radius);
  tip.rotation.x = direction === "cw" ? -Math.PI / 2 : Math.PI / 2;
  tip.rotation.z = -endAng;
  addInkOutline(tip, { hull: true, thickness: 0.05 });
  g.add(tip);

  g.userData.update = (timeSec, spinSpeed = 1.4) => {
    g.rotation.y = (direction === "cw" ? -1 : 1) * timeSec * spinSpeed;
  };
  return g;
}

export function createForceArrow3D({ from = [0, 0, 0], to = [0, 2, 0], color = 0xf08a24, shaftRadius = 0.08 } = {}) {
  const vFrom = new THREE.Vector3(...from);
  const vTo = new THREE.Vector3(...to);
  const dir = vTo.clone().sub(vFrom);
  const len = Math.max(0.2, dir.length());
  const headLen = Math.min(len * 0.35, shaftRadius * 5.2);
  const shaftLen = Math.max(0.05, len - headLen);

  const g = new THREE.Group();
  const mat = createToonMaterial({ color, bands: 2 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 12), mat);
  shaft.position.y = shaftLen / 2;
  addInkOutline(shaft, { hull: true, thickness: 0.05 });
  const head = new THREE.Mesh(new THREE.ConeGeometry(shaftRadius * 2.4, headLen, 12), mat);
  head.position.y = shaftLen + headLen / 2;
  addInkOutline(head, { hull: true, thickness: 0.05 });
  g.add(shaft, head);

  g.position.copy(vFrom);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return g;
}

export function createBeamCone({ topRadius = 0.45, bottomRadius = 2.4, height = 6.5, color = 0xfacc15, rings = 3, opacity = 0.32 } = {}) {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, bottomRadius, height, 32, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  cone.position.y = -height / 2;
  g.add(cone);

  const ringEls = [];
  for (let i = 0; i < rings; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 8, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: Math.min(0.85, opacity * 2) })
    );
    r.rotation.x = Math.PI / 2;
    g.add(r);
    ringEls.push(r);
  }
  g.userData.update = (timeSec) => {
    ringEls.forEach((r, i) => {
      const u = ((timeSec * 0.55 + i / rings) % 1 + 1) % 1;
      const rad = topRadius + (bottomRadius - topRadius) * u;
      r.position.y = -height * u;
      r.scale.setScalar(rad);
    });
  };
  return g;
}
