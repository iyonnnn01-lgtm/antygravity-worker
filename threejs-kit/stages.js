import * as THREE from "three";

/**
 * Modular cel-shaded explainer stages inspired by the 15 analyzed reference Shorts.
 * Anchors every 3D hero / Objaverse / Sketchfab GLB inside a grounded, bright world
 * instead of an empty dark void.
 */

function createToonGradient() {
  const data = new Uint8Array([
    130, 130, 130, 255,
    205, 205, 205, 255,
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

function withInkEdges(mesh, threshold = 20, opacity = 0.85) {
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
  return mesh;
}

function addFence(group, width = 20, z = -4.8, yBase = -1.2) {
  const slatCount = Math.floor(width / 0.72);
  const slatGeo = new THREE.BoxGeometry(0.62, 3.1, 0.14);
  for (let i = 0; i < slatCount; i++) {
    const x = -width / 2 + i * 0.72 + 0.36;
    const hVar = ((i * 7) % 3) * 0.08;
    const slat = withInkEdges(new THREE.Mesh(slatGeo, inkMat(i % 2 === 0 ? 0xc48a4f : 0xb87f47)));
    slat.position.set(x, yBase + 1.55 + hVar * 0.5, z);
    slat.scale.y = 1 + hVar * 0.15;
    group.add(slat);
  }
  const railGeo = new THREE.BoxGeometry(width, 0.22, 0.22);
  const railTop = withInkEdges(new THREE.Mesh(railGeo, inkMat(0xa56f3a)));
  railTop.position.set(0, yBase + 2.45, z + 0.1);
  group.add(railTop);
  const railBot = withInkEdges(new THREE.Mesh(railGeo, inkMat(0xa56f3a)));
  railBot.position.set(0, yBase + 0.85, z + 0.1);
  group.add(railBot);
}

export function buildStage(stageName = "backyard-day") {
  const group = new THREE.Group();
  let skyHex = 0x7fc4f5;
  let groundY = -1.2;

  switch (stageName) {
    case "workshop-desk": {
      skyHex = 0x9bd0f2;
      groundY = -1.1;
      // Back wall
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(36, 24), inkMat(0xd6cfc2));
      wall.position.set(0, 4, -6.5);
      group.add(wall);
      // Warm wooden plank tabletop
      for (let i = -3; i <= 3; i++) {
        const plank = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(20, 0.36, 1.35), inkMat(i % 2 === 0 ? 0xb68456 : 0xa6764a)));
        plank.position.set(0, groundY - 0.18, i * 1.42);
        group.add(plank);
      }
      break;
    }

    case "cutaway-pool": {
      skyHex = 0x7fc4f5;
      groundY = -1.2;
      addFence(group, 22, -5.5, 0.2);
      // Lawn strip behind pool
      const lawn = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 6), inkMat(0x68a33e)));
      lawn.position.set(0, -0.05, -4.5);
      group.add(lawn);
      // Sliced soil cross-section front wall
      const soil = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(22, 4.2, 5.2), inkMat(0x8c6239)));
      soil.position.set(0, -3.3, -1.2);
      group.add(soil);
      // Translucent cutaway pool water cube
      const water = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.5, 4.4), inkMat(0x3ea0d6, 0.52)), 25, 0.55);
      water.position.set(0, -0.45, -0.6);
      group.add(water);
      // Bottom pebbles/liner
      const floor = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.28, 4.8), inkMat(0x64748b)));
      floor.position.set(0, -1.8, -0.6);
      group.add(floor);
      break;
    }

    case "street-evening": {
      skyHex = 0x2f4361;
      groundY = -1.2;
      // Teal storefront wall
      const wall = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(22, 10, 1.0), inkMat(0x1f6e73)));
      wall.position.set(0, 3.8, -5.2);
      group.add(wall);
      // Brick upper trim
      const upper = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(22, 3.2, 1.15), inkMat(0xb86442)));
      upper.position.set(0, 7.6, -5.1);
      group.add(upper);
      // Sidewalk tiles
      for (let x = -4; x <= 4; x++) {
        for (let z = -2; z <= 1; z++) {
          const tile = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 2.1), inkMat((x + z) % 2 === 0 ? 0xc2b9a8 : 0xb5ac9c)));
          tile.position.set(x * 2.15, groundY - 0.12, z * 2.15 - 0.8);
          group.add(tile);
        }
      }
      // Asphalt road stripe in foreground
      const road = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 0.22, 5.5), inkMat(0x374151)));
      road.position.set(0, groundY - 0.15, 5.2);
      group.add(road);
      const line = new THREE.Mesh(new THREE.BoxGeometry(24, 0.04, 0.18), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      line.position.set(0, groundY - 0.02, 4.1);
      group.add(line);
      break;
    }

    case "backyard-day":
    default: {
      skyHex = 0x7fc4f5;
      groundY = -1.2;
      // Wide bright green lawn (fills wider 60° FOV shots cleanly)
      const lawn = new THREE.Mesh(new THREE.PlaneGeometry(72, 72), inkMat(0x68a33e));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.y = groundY;
      group.add(lawn);
      // Warm stone patio walkway (leaves visible green lawn framing left & right in wide 9:16 shots!)
      const groutBase = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.04, 22.0), inkMat(0x7c6148));
      groutBase.position.set(0, groundY + 0.02, 6.2);
      group.add(groutBase);
      const tileGeo = new THREE.BoxGeometry(1.9, 0.08, 1.4);
      for (let gx = -2; gx <= 2; gx++) {
        const stagger = (gx % 2 === 0 ? 0 : 0.45);
        for (let gz = -1; gz <= 10; gz++) {
          const shade = ((gx + gz) % 2 === 0) ? 0xc09b72 : 0xb38e66;
          const tile = withInkEdges(new THREE.Mesh(tileGeo, inkMat(shade)), 30, 0.65);
          tile.position.set(gx * 1.94, groundY + 0.04, gz * 1.44 + stagger - 0.4);
          group.add(tile);
        }
      }
      // Subtle backyard props (reeds left, stepping patch & wooden fence wider for open framing)
      for (let i = 0; i < 4; i++) {
        const stalk = withInkEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.2 + (i % 2) * 0.6, 8), inkMat(0x558b2f)), 30, 0.7);
        stalk.position.set(-5.8 + i * 0.24, groundY + 1.1, -3.4 + (i % 2) * 0.18);
        stalk.rotation.z = (i - 1.5) * 0.05;
        group.add(stalk);
      }
      // Wooden fence (wider span for 60° FOV)
      addFence(group, 34, -4.8, groundY);
      // Neighbor house silhouette behind fence
      const house = withInkEdges(new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.5, 4), inkMat(0xd4a373)));
      house.position.set(-4.2, groundY + 3.4, -8.2);
      group.add(house);
      const roof = withInkEdges(new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.3, 4), inkMat(0x9a4834)));
      roof.position.set(-4.2, groundY + 6.75, -8.2);
      roof.rotation.y = Math.PI / 4;
      group.add(roof);
      // Stylized tree puff
      const trunk = withInkEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 10), inkMat(0x7c5333)));
      trunk.position.set(5.2, groundY + 2.2, -6.8);
      group.add(trunk);
      const crown = withInkEdges(new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 12), inkMat(0x558b2f)), 32, 0.55);
      crown.position.set(5.2, groundY + 4.3, -6.8);
      group.add(crown);
      break;
    }
  }

  return { group, skyHex, groundY };
}
