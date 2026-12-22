import * as THREE from "three";
import { createToonMaterial, addInkOutline } from "../shaders/toon-outline.js";

/**
 * Alien green character rig & disembodied overhead god-hand rig
 * matching the Alien Cat, Human Pet, & Escape-from-Aliens reference Shorts.
 */

function part(geo, color, thickness = 0.045) {
  const m = new THREE.Mesh(geo, createToonMaterial({ color, bands: 3 }));
  return addInkOutline(m, { hull: true, thickness });
}

export function createAlienRig({ scale = 1.0, color = 0x67c23a } = {}) {
  const root = new THREE.Group();
  const torso = part(new THREE.CapsuleGeometry(0.24, 0.72, 6, 12), color);
  torso.position.y = 1.2;
  root.add(torso);

  // Oversized oval alien head
  const head = part(new THREE.SphereGeometry(0.42, 20, 16), color);
  head.scale.set(0.95, 1.18, 0.92);
  head.position.y = 2.02;
  root.add(head);

  // Large slanted black almond eyes
  const eyeGeo = new THREE.SphereGeometry(0.14, 14, 12);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.scale.set(0.75, 1.25, 0.45);
    e.position.set(side * 0.16, 2.0, 0.36);
    e.rotation.z = side * -0.32;
    root.add(e);
  }

  for (const side of [-1, 1]) {
    const arm = part(new THREE.CapsuleGeometry(0.065, 0.72, 5, 10), color, 0.055);
    arm.position.set(side * 0.35, 1.2, 0);
    root.add(arm);
    const leg = part(new THREE.CapsuleGeometry(0.075, 0.78, 5, 10), color, 0.055);
    leg.position.set(side * 0.14, 0.44, 0);
    root.add(leg);
  }

  root.scale.setScalar(scale);
  return root;
}

export function createGiantHandRig({ color = 0x67c23a, reachY = 3.2 } = {}) {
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
    const f = part(new THREE.CapsuleGeometry(0.085, 0.42, 4, 8), color, 0.06);
    f.position.set(-0.28 + i * 0.19, -0.22, 0.08);
    root.add(f);
    fingers.push(f);
  }

  root.position.y = reachY;
  root.userData = { fingers };
  return root;
}
