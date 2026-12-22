import * as THREE from "three";

/**
 * Transform any imported 3D asset (Objaverse / Sketchfab GLB) or built-in hero
 * into the unified visual style of the reference video.
 *
 * Supported styleMode values:
 * - "pbr-studio"      : glossy studio PBR with RoomEnvironment/HDR reflections
 * - "toon-outline"    : cel-shaded explainer look + crisp dark edge outlines
 * - "clay-matte"      : soft matte diorama / pastel clay aesthetic
 * - "neon-cyber"      : dark metallic body + glowing emissive rim & wireframe
 * - "silhouette-glow" : dramatic backlit silhouette with glowing contour edges
 */

function createToonGradient() {
  const data = new Uint8Array([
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

const sharedToonGradient = createToonGradient();

function blendColor(baseColor, accentColor, weight) {
  const c = new THREE.Color(baseColor || 0xffffff);
  c.lerp(new THREE.Color(accentColor), weight);
  return c;
}

function addEdgeOutline(mesh, colorHex, opacity = 0.72, thresholdAngle = 22) {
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

export function applyReferenceStyle(root, options = {}) {
  const {
    styleMode = "pbr-studio",
    accentHex = "#22d3ee",
    secondaryHex = "#6366f1",
    preserveColorWeight = 0.35, // 0 = full palette override, 1 = keep original color
  } = options;

  const accent = new THREE.Color(accentHex);
  const secondary = new THREE.Color(secondaryHex);
  const overrideWeight = Math.min(1, Math.max(0, 1 - preserveColorWeight));

  root.traverse((obj) => {
    if (!obj.isMesh || obj.name === "__style_outline") return;

    const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const origColor = origMat && origMat.color ? origMat.color : new THREE.Color(0xdbeafe);
    const origMap = preserveColorWeight > 0.05 && origMat ? origMat.map || null : null;
    const tinted = blendColor(origColor, accent, overrideWeight);

    // Clear previous outline before re-applying style
    const oldOutline = obj.getObjectByName("__style_outline");
    if (oldOutline) obj.remove(oldOutline);

    switch (styleMode) {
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
