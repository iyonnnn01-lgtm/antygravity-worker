import * as THREE from "three";

/**
 * Transform any imported 3D asset (Objaverse / Sketchfab GLB) or built-in hero
 * into the unified visual style of the reference video.
 *
 * Supported styleMode values:
 * - "codebruh-toon"   : bright 3-band cel-shaded explainer + crisp black ink outlines (DEFAULT)
 * - "toon-outline"    : cel-shaded explainer look + dark edge outlines
 * - "clay-matte"      : soft matte diorama / pastel clay aesthetic
 * - "pbr-studio"      : glossy studio PBR with RoomEnvironment/HDR reflections
 * - "neon-cyber"      : dark metallic body + glowing emissive rim & wireframe
 * - "silhouette-glow" : dramatic backlit silhouette with glowing contour edges
 */

function createToonGradient(bright = false) {
  const data = bright
    ? new Uint8Array([
        135, 135, 135, 255,
        208, 208, 208, 255,
        255, 255, 255, 255,
      ])
    : new Uint8Array([
        72, 72, 72, 255,
        155, 155, 155, 255,
        255, 255, 255, 255,
      ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const sharedToonGradient = createToonGradient(false);
const brightToonGradient = createToonGradient(true);

function blendColor(baseColor, accentColor, weight) {
  const c = new THREE.Color(baseColor || 0xffffff);
  c.lerp(new THREE.Color(accentColor), weight);
  return c;
}

function addEdgeOutline(mesh, colorHex, opacity = 0.88, thresholdAngle = 22) {
  if (!mesh.geometry) return;
  const old = mesh.getObjectByName("__style_outline");
  if (old) mesh.remove(old);
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: opacity < 1,
      opacity,
    })
  );
  line.name = "__style_outline";
  mesh.add(line);
}

function addInkHull(mesh, scaleFactor = 1.032, colorHex = 0x111827) {
  if (!mesh.geometry) return;
  const old = mesh.getObjectByName("__ink_hull");
  if (old) mesh.remove(old);
  const hull = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.BackSide,
    })
  );
  hull.name = "__ink_hull";
  hull.scale.setScalar(scaleFactor);
  mesh.add(hull);
}

export function applyReferenceStyle(root, options = {}) {
  const {
    styleMode = "codebruh-toon",
    accentHex = "#f38112",
    secondaryHex = "#0f569a",
    preserveColorWeight = 0.55,
  } = options;

  const accent = new THREE.Color(accentHex);
  const secondary = new THREE.Color(secondaryHex);
  const overrideWeight = Math.min(1, Math.max(0, 1 - preserveColorWeight));

  root.traverse((obj) => {
    if (!obj.isMesh || obj.name === "__style_outline" || obj.name === "__ink_hull") return;

    const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const origColor = origMat && origMat.color ? origMat.color : new THREE.Color(0xdbeafe);
    const origMap = preserveColorWeight > 0.05 && origMat ? origMat.map || null : null;
    const tinted = blendColor(origColor, accent, overrideWeight);

    const oldOutline = obj.getObjectByName("__style_outline");
    if (oldOutline) obj.remove(oldOutline);
    const oldHull = obj.getObjectByName("__ink_hull");
    if (oldHull) obj.remove(oldHull);

    switch (styleMode) {
      case "codebruh-toon":
        obj.material = new THREE.MeshToonMaterial({
          color: tinted,
          map: origMap,
          gradientMap: brightToonGradient,
        });
        // Dual ink technique: back-face silhouette hull + crisp internal crease lines
        addInkHull(obj, 1.032, 0x111827);
        addEdgeOutline(obj, 0x111827, 0.78, 28);
        break;

      case "toon-outline":
        obj.material = new THREE.MeshToonMaterial({
          color: tinted,
          map: origMap,
          gradientMap: sharedToonGradient,
        });
        addEdgeOutline(obj, 0x0b1120, 0.88, 24);
        break;

      case "clay-matte":
        obj.material = new THREE.MeshStandardMaterial({
          color: blendColor(tinted, 0xf8fafc, 0.25),
          map: origMap,
          roughness: 0.92,
          metalness: 0.02,
        });
        break;

      case "neon-cyber":
        obj.material = new THREE.MeshPhysicalMaterial({
          color: blendColor(0x0b1120, accent, 0.18),
          metalness: 0.82,
          roughness: 0.18,
          clearcoat: 1.0,
          emissive: secondary,
          emissiveIntensity: 0.25,
        });
        addEdgeOutline(obj, accent.getHex(), 0.78, 18);
        break;

      case "silhouette-glow":
        obj.material = new THREE.MeshBasicMaterial({
          color: 0x050814,
        });
        addEdgeOutline(obj, accent.getHex(), 0.95, 16);
        break;

      case "pbr-studio":
      default:
        obj.material = new THREE.MeshPhysicalMaterial({
          color: tinted,
          map: origMap,
          metalness: 0.55,
          roughness: 0.24,
          clearcoat: 0.75,
          clearcoatRoughness: 0.14,
          emissive: accent,
          emissiveIntensity: 0.12,
        });
        break;
    }
  });
}
