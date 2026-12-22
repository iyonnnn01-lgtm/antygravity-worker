import * as THREE from "three";

/**
 * Modular cel-shaded explainer stages inspired by the 15 analyzed reference Shorts
 * and upgraded after gemini-neon (high) visual QA critique:
 * - High-contrast consistent black ink outlines on EVERY asset (house, roof, bush, fence, props)
 * - Environmental storytelling clutter (windows/trim, multi-lobe bush, patio bowl, ramp, deck, pot, grass tufts)
 * - Subtle per-tile tonal variation (breaks repetitive grid look)
 * - Grounded diagonal composition friendly to 38°-42° FOV high-3/4 codebruh cameras
 */

function createToonGradient() {
  const data = new Uint8Array([
    132, 132, 132, 255,
    206, 206, 206, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const toonGrad = createToonGradient();

function inkMat(hex, opacity = 1) {
  return new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: toonGrad,
    transparent: opacity < 1,
    opacity,
    side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function addInkHull(mesh, scaleFactor = 1.028, colorHex = 0x111827) {
  if (!mesh.geometry) return mesh;
  const hull = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.BackSide })
  );
  hull.name = "__ink_hull";
  hull.scale.setScalar(scaleFactor);
  mesh.add(hull);
  return mesh;
}

function withInkEdges(mesh, threshold = 20, opacity = 0.9, hullScale = 0) {
  if (!mesh.geometry) return mesh;
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({
      color: 0x111827,
      transparent: opacity < 1,
      opacity,
    })
  );
  mesh.add(line);
  if (hullScale > 1.0) {
    addInkHull(mesh, hullScale, 0x111827);
  }
  return mesh;
}

function jitterHex(baseHex, amount) {
  const c = new THREE.Color(baseHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = Math.max(0.1, Math.min(0.92, hsl.l + amount));
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c.getHex();
}

function addFence(group, width = 34, z = -4.8, yBase = -1.2) {
  const slatCount = Math.floor(width / 0.72);
  const slatGeo = new THREE.BoxGeometry(0.64, 3.3, 0.14);
  for (let i = 0; i < slatCount; i++) {
    const x = -width / 2 + i * 0.72 + 0.36;
    const hVar = ((i * 7) % 3) * 0.06;
    const shade = jitterHex(0xc48a4f, ((i * 13) % 5 - 2) * 0.025);
    const slat = withInkEdges(new THREE.Mesh(slatGeo, inkMat(shade)), 20, 0.92);
    slat.position.set(x, yBase + 1.65 + hVar * 0.5, z);
    slat.scale.y = 1 + hVar * 0.12;
    group.add(slat);
  }
  const railGeo = new THREE.BoxGeometry(width, 0.24, 0.22);
  for (const ry of [0.85, 2.55]) {
    const rail = withInkEdges(new THREE.Mesh(railGeo, inkMat(0xa56f3a)), 20, 0.92);
    rail.position.set(0, yBase + ry, z + 0.1);
    group.add(rail);
  }
}

function addDetailedHouse(group, x, z, yBase) {
  const h = new THREE.Group();
  h.position.set(x, yBase, z);
  const walls = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 4.6), inkMat(0xdcb486)), 18, 0.95);
  walls.position.y = 2.6;
  h.add(walls);

  // Roof + fascia trim
  const trim = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.3, 5.1), inkMat(0xf5f0e6)), 18, 0.95);
  trim.position.y = 5.2;
  h.add(trim);
  const roof = withInkEdges(new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.7, 4), inkMat(0x9a4834)), 18, 0.95);
  roof.position.y = 6.65;
  roof.rotation.y = Math.PI / 4;
  h.add(roof);

  // Window with blue glass + white frame + crossbars
  const frame = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.55, 0.2), inkMat(0xf5f0e6)), 18, 0.95);
  frame.position.set(0.6, 3.05, 2.32);
  h.add(frame);
  const glass = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.18, 0.24), inkMat(0x6bb8e8)), 18, 0.95);
  glass.position.set(0.6, 3.05, 2.33);
  h.add(glass);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.28), inkMat(0xf5f0e6));
  barH.position.set(0.6, 3.05, 2.34);
  h.add(barH);
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.28), inkMat(0xf5f0e6));
  barV.position.set(0.6, 3.05, 2.34);
  h.add(barV);

  group.add(h);
}

function addMultiLobeBush(group, x, z, yBase, scale = 1.0) {
  const bush = new THREE.Group();
  bush.position.set(x, yBase, z);
  const trunk = addInkHull(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 10), inkMat(0x7c5333)), 1.05);
  trunk.position.y = 1.1;
  bush.add(trunk);
  const lobes = [
    [0, 3.1, 0, 1.75, 0x558b2f],
    [-1.15, 2.55, 0.35, 1.15, 0x629e38],
    [1.1, 2.6, -0.25, 1.25, 0x4b7c29],
    [0.2, 3.9, 0.2, 1.05, 0x6cb03e],
  ];
  for (const [lx, ly, lz, r, col] of lobes) {
    const puff = addInkHull(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), inkMat(col)), 1.038);
    puff.position.set(lx, ly, lz);
    bush.add(puff);
  }
  bush.scale.setScalar(scale);
  group.add(bush);
}

function addBackyardStoryProps(group, yBase) {
  // Grounded AO strip along fence base
  const fenceAO = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 1.1),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.16, depthWrite: false })
  );
  fenceAO.rotation.x = -Math.PI / 2;
  fenceAO.position.set(0, yBase + 0.015, -4.4);
  group.add(fenceAO);

  // Cute round blue pet bowl (storytelling prop right next to hero)
  const bowl = new THREE.Group();
  bowl.position.set(1.95, yBase + 0.08, -0.75);
  const rim = addInkHull(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.32, 20), inkMat(0x0f569a)), 1.045);
  rim.position.y = 0.16;
  bowl.add(rim);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 20), inkMat(0x52b6e8));
  water.position.y = 0.31;
  bowl.add(water);
  group.add(bowl);

  // Low wooden kiddie-pool / ramp box behind left
  const deck = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, 12.0), inkMat(0xb67b43)), 18, 0.92);
  deck.position.set(5.4, yBase + 0.17, 1.2);
  group.add(deck);
  const pot = addInkHull(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.38, 0.72, 16), inkMat(0xbd5332)), 1.045);
  pot.position.set(4.5, yBase + 0.7, -2.5);
  group.add(pot);
  const plant = addInkHull(new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), inkMat(0x4d8a2d)), 1.05);
  plant.scale.set(0.95, 1.25, 0.95);
  plant.position.set(4.5, yBase + 1.45, -2.5);
  group.add(plant);

  // Grass tufts & tall reeds cleanly on the left lawn edge (NOT clipping fence)
  const reedBase = [
    [-4.3, -2.4, 1.85],
    [-4.05, -2.2, 2.25],
    [-3.82, -2.5, 1.75],
  ];
  for (const [rx, rz, rh] of reedBase) {
    const stalk = addInkHull(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, rh, 8), inkMat(0x558b2f)), 1.15);
    stalk.position.set(rx, yBase + rh / 2, rz);
    group.add(stalk);
    const tip = addInkHull(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.24, 4, 8), inkMat(0x6d4c33)), 1.1);
    tip.position.set(rx, yBase + rh - 0.18, rz);
    group.add(tip);
  }
}

export function buildStage(stageName = "backyard-day") {
  const group = new THREE.Group();
  let skyHex = 0x7fc4f5;
  let groundY = -1.2;

  switch (stageName) {
    case "workshop-desk": {
      skyHex = 0x9bd0f2;
      groundY = -1.1;
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(36, 24), inkMat(0xd6cfc2));
      wall.position.set(0, 4, -6.5);
      group.add(wall);
      for (let i = -3; i <= 3; i++) {
        const shade = jitterHex(0xb68456, (i % 3 - 1) * 0.03);
        const plank = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(20, 0.36, 1.35), inkMat(shade)), 20, 0.92);
        plank.position.set(0, groundY - 0.18, i * 1.42);
        group.add(plank);
      }
      break;
    }

    case "cutaway-pool": {
      skyHex = 0x7fc4f5;
      groundY = -1.2;
      addFence(group, 26, -5.5, 0.2);
      const lawn = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(28, 0.5, 6), inkMat(0x68a33e)), 18, 0.9);
      lawn.position.set(0, -0.05, -4.5);
      group.add(lawn);
      const soil = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(24, 4.2, 5.2), inkMat(0x8c6239)), 18, 0.92);
      soil.position.set(0, -3.3, -1.2);
      group.add(soil);
      const water = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(12.0, 2.5, 4.4), inkMat(0x3ea0d6, 0.52)), 25, 0.65);
      water.position.set(0, -0.45, -0.6);
      group.add(water);
      const floor = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.28, 4.8), inkMat(0x64748b)), 18, 0.9);
      floor.position.set(0, -1.8, -0.6);
      group.add(floor);
      break;
    }

    case "street-evening": {
      skyHex = 0x2f4361;
      groundY = -1.2;
      const wall = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 10, 1.0), inkMat(0x1f6e73)), 18, 0.92);
      wall.position.set(0, 3.8, -5.2);
      group.add(wall);
      const upper = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 3.2, 1.15), inkMat(0xb86442)), 18, 0.92);
      upper.position.set(0, 7.6, -5.1);
      group.add(upper);
      for (let x = -5; x <= 5; x++) {
        for (let z = -2; z <= 2; z++) {
          const shade = jitterHex(0xc2b9a8, ((x * 7 + z * 11) % 5 - 2) * 0.025);
          const tile = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 2.1), inkMat(shade)), 20, 0.72);
          tile.position.set(x * 2.15, groundY - 0.12, z * 2.15 - 0.8);
          group.add(tile);
        }
      }
      const road = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(30, 0.22, 6.0), inkMat(0x374151)), 18, 0.9);
      road.position.set(0, groundY - 0.15, 6.4);
      group.add(road);
      const line = new THREE.Mesh(new THREE.BoxGeometry(28, 0.04, 0.18), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      line.position.set(0, groundY - 0.02, 5.1);
      group.add(line);
      break;
    }

    case "backyard-day":
    default: {
      skyHex = 0x7fc4f5;
      groundY = -1.2;
      // Wide bright green lawn
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), inkMat(0x68a33e));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      group.add(lawn);

      // Subtle warm stone patio walkway with per-tile tonal variation & softer grout outlines
      const groutBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.04, 22.0), inkMat(0x8d6e4f));
      groutBase.position.set(0.25, groundY + 0.02, 5.8);
      group.add(groutBase);
      const tileGeo = new THREE.BoxGeometry(1.58, 0.08, 1.16);
      for (let gx = -2; gx <= 2; gx++) {
        const stagger = gx % 2 === 0 ? 0 : 0.42;
        for (let gz = -2; gz <= 10; gz++) {
          const jitter = (((gx * 17 + gz * 31) % 7) - 3) * 0.018;
          const shade = jitterHex(0xc29e74, jitter);
          const tile = withInkEdges(new THREE.Mesh(tileGeo, inkMat(shade)), 25, 0.42);
          tile.position.set(gx * 1.63 + 0.25, groundY + 0.04, gz * 1.21 + stagger - 0.6);
          group.add(tile);
        }
      }

      addFence(group, 36, -4.8, groundY);
      addDetailedHouse(group, -5.0, -8.4, groundY);
      addMultiLobeBush(group, 5.8, -7.2, groundY, 1.05);
      addBackyardStoryProps(group, groundY);
      break;
    }
  }

  return { group, skyHex, groundY };
}
