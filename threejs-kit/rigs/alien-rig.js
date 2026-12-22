import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Alien green character rig & disembodied overhead god-hand rig
 * matching the Alien Cat, Human Pet, & Escape-from-Aliens reference Shorts.
 * Limbs are embedded inside torso with shoulder caps so nothing floats.
 */

function part(geo, color, thickness = 0.028) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness, castShadow: true });
}

export function createAlienRig({ scale = 1.0, color = 0x7ba85a } = {}) {
  const root = new THREE.Group();
  const torso = part(new THREE.CapsuleGeometry(0.24, 0.72, 6, 14), color, 0.028);
  torso.position.y = 1.22;
  root.add(torso);

  // Oversized oval alien head + neck
  const neck = part(new THREE.CylinderGeometry(0.08, 0.095, 0.16, 10), color, 0.028);
  neck.position.y = 1.66;
  root.add(neck);

  const head = part(new THREE.SphereGeometry(0.41, 22, 16), color, 0.026);
  head.scale.set(0.95, 1.16, 0.92);
  head.position.y = 2.02;
  root.add(head);

  // Large slanted dark almond eyes
  const eyeGeo = new THREE.SphereGeometry(0.135, 14, 12);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b2128 });
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.scale.set(0.76, 1.22, 0.45);
    e.position.set(side * 0.155, 2.0, 0.35);
    e.rotation.z = side * -0.3;
    root.add(e);
  }

  for (const side of [-1, 1]) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.21, 1.5, 0);
    const cap = part(new THREE.SphereGeometry(0.082, 10, 8), color, 0.03);
    const arm = part(new THREE.CapsuleGeometry(0.065, 0.66, 6, 10), color, 0.032);
    arm.position.set(side * 0.03, -0.36, 0);
    armPivot.add(cap, arm);
    root.add(armPivot);

    const leg = part(new THREE.CapsuleGeometry(0.078, 0.72, 6, 10), color, 0.032);
    leg.position.set(side * 0.125, 0.46, 0);
    root.add(leg);
  }

  root.scale.setScalar(scale);
  return root;
}

export function createGiantHandRig({ color = 0x7ba85a, reachY = 3.2 } = {}) {
  const root = new THREE.Group();
  const arm = part(new THREE.CylinderGeometry(0.32, 0.28, 3.6, 12), color);
  arm.position.y = 2.1;
  root.add(arm);

  const palm = part(new THREE.SphereGeometry(0.46, 16, 12), color);
  palm.scale.set(1.0, 0.82, 0.72);
  palm.position.y = 0.25;
  root.add(palm);

  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = part(new THREE.CapsuleGeometry(0.085, 0.42, 4, 8), color, 0.04);
    f.position.set(-0.28 + i * 0.19, -0.22, 0.08);
    root.add(f);
    fingers.push(f);
  }

  root.position.y = reachY;
  root.userData = { fingers };
  return root;
}
