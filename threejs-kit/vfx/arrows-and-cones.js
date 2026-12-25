import * as THREE from "three";
import { createToonMaterial, addInkOutline, CODEBRUH_INK_COLOR } from "../shaders/toon-outline.js";

const UP = new THREE.Vector3(0, 1, 0);

function makeToon(color) {
  const target = new THREE.Color(color);
  try {
    const mat = createToonMaterial(color);
    if (mat?.isMaterial) {
      const c = mat.color ?? mat.uniforms?.uColor?.value ?? mat.uniforms?.color?.value;
      if (c?.isColor && !c.equals(target)) {
        mat.dispose?.();
        const alt = createToonMaterial({ color });
        if (alt?.isMaterial) return alt;
      }
      return mat;
    }
  } catch {
    // Fallback to options-object signature below.
  }
  return createToonMaterial({ color });
}

function toVec3(v, fallback) {
  if (v?.isVector3) return v.clone();
  if (Array.isArray(v)) {
    return new THREE.Vector3(Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0);
  }
  return fallback.clone();
}

function createArrowheadGeometry(radius, length, overlap = 0, segments = 24) {
  const r = Math.max(radius, 1e-4);
  const h = Math.max(length, 1e-4);
  const bevelY = Math.min(r * 0.1, h * 0.12);
  const pts = [
    new THREE.Vector2(0, -overlap),
    new THREE.Vector2(r * 0.9, -overlap),
    new THREE.Vector2(r, bevelY - overlap),
    new THREE.Vector2(r * 0.025, h - overlap),
    new THREE.Vector2(0, h * 1.005 - overlap),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function createBeveledCylinderGeometry(radius, height, segments = 20) {
  const r = Math.max(radius, 1e-4);
  const h = Math.max(height, 1e-4);
  const b = Math.min(r * 0.14, h * 0.25);
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r - b, 0),
    new THREE.Vector2(r, b),
    new THREE.Vector2(r, h - b),
    new THREE.Vector2(r - b, h),
    new THREE.Vector2(0, h),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

export function createCurvedArrow3D({
  radius = 1.6,
  arcAngle = Math.PI * 1.15,
  direction = "ccw",
  color = 0x55a8d8,
  tube = 0.082,
} = {}) {
  const g = new THREE.Group();
  const pivot = new THREE.Group();
  const ringGroup = new THREE.Group();
  ringGroup.rotation.x = -Math.PI / 2;
  pivot.add(ringGroup);
  g.add(pivot);

  const safeRadius = Math.max(0.05, Number(radius) || 1.6);
  const safeTube = Math.max(0.01, Number(tube) || 0.082);
  const arc = THREE.MathUtils.clamp(Number(arcAngle) || Math.PI * 1.15, 0.12, Math.PI * 1.92);
  const dirSign = direction === "cw" ? -1 : 1;

  const mat = makeToon(color);
  const extrude = THREE.MathUtils.clamp(safeTube * 0.14, 0.008, 0.015);
  const outlineOpts = { extrude, color: CODEBRUH_INK_COLOR, castShadow: false };

  const tubularSegments = Math.max(24, Math.round((arc / (Math.PI * 2)) * 72));
  const torusMesh = new THREE.Mesh(
    new THREE.TorusGeometry(safeRadius, safeTube, 18, tubularSegments, arc),
    mat
  );
  torusMesh.castShadow = false;
  addInkOutline(torusMesh, outlineOpts);
  ringGroup.add(torusMesh);

  const capMesh = new THREE.Mesh(new THREE.SphereGeometry(safeTube, 16, 12), mat);
  capMesh.castShadow = false;
  addInkOutline(capMesh, outlineOpts);
  ringGroup.add(capMesh);

  const headRadius = safeTube * 2.25;
  const headLength = safeTube * 5.0;
  const headMesh = new THREE.Mesh(
    createArrowheadGeometry(headRadius, headLength, safeTube * 0.35, 24),
    mat
  );
  headMesh.castShadow = false;
  addInkOutline(headMesh, outlineOpts);
  ringGroup.add(headMesh);

  const endX = Math.cos(arc) * safeRadius;
  const endY = Math.sin(arc) * safeRadius;

  if (dirSign > 0) {
    capMesh.position.set(safeRadius, 0, 0);
    headMesh.position.set(endX, endY, 0);
    headMesh.rotation.z = arc;
  } else {
    capMesh.position.set(endX, endY, 0);
    headMesh.position.set(safeRadius, 0, 0);
    headMesh.rotation.z = Math.PI;
  }

  g.userData.update = (timeSec = 0, spinSpeed = 1.4, pulseAmp = 0.02) => {
    const t = Number(timeSec) || 0;
    pivot.rotation.y = dirSign * t * spinSpeed;
    const s = pulseAmp ? 1 + Math.sin(t * 2.4) * pulseAmp : 1;
    pivot.scale.setScalar(s);
  };

  return g;
}

export function createForceArrow3D({
  from = [0, 0, 0],
  to = [0, 2, 0],
  color = 0xe0863a,
  shaftRadius = 0.08,
} = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const start = toVec3(from, new THREE.Vector3(0, 0, 0));
  const end = toVec3(to, new THREE.Vector3(0, 2, 0));
  const delta = end.clone().sub(start);
  const rawLen = delta.length();
  const safeShaft = Math.max(0.008, Number(shaftRadius) || 0.08);

  const isDegenerate = !Number.isFinite(rawLen) || rawLen < 1e-4;
  const dir = isDegenerate ? UP.clone() : delta.divideScalar(rawLen);
  const len = isDegenerate ? 1e-3 : rawLen;

  g.position.copy(start);
  g.quaternion.setFromUnitVectors(UP, dir);
  if (isDegenerate) g.visible = false;

  const mat = makeToon(color);
  const extrude = THREE.MathUtils.clamp(safeShaft * 0.14, 0.008, 0.015);
  const outlineOpts = { extrude, color: CODEBRUH_INK_COLOR, castShadow: false };

  const idealHeadLen = safeShaft * 4.6;
  const headLen = Math.min(idealHeadLen, len * 0.65);
  const headScale = idealHeadLen > 0 ? Math.min(1, headLen / idealHeadLen) : 1;
  const headRadius = safeShaft * 2.25 * headScale;
  const shaftLen = Math.max(len - headLen, 0);

  if (shaftLen > 1e-4) {
    const effShaftR = Math.min(safeShaft, headRadius * 0.65);
    const shaftMesh = new THREE.Mesh(
      createBeveledCylinderGeometry(effShaftR, shaftLen + Math.min(headLen * 0.12, effShaftR * 0.5), 20),
      mat
    );
    shaftMesh.castShadow = false;
    addInkOutline(shaftMesh, outlineOpts);
    body.add(shaftMesh);

    const collarHeight = Math.min(effShaftR * 0.65, shaftLen * 0.35);
    if (collarHeight > 1e-4) {
      const collarRadius = Math.min(effShaftR * 1.38, headRadius * 0.86);
      const collarMesh = new THREE.Mesh(
        createBeveledCylinderGeometry(collarRadius, collarHeight, 22),
        mat
      );
      collarMesh.position.y = Math.max(0, shaftLen - collarHeight * 0.85);
      collarMesh.castShadow = false;
      addInkOutline(collarMesh, outlineOpts);
      body.add(collarMesh);
    }
  }

  const tipMesh = new THREE.Mesh(createArrowheadGeometry(headRadius, headLen, 0, 24), mat);
  tipMesh.position.y = shaftLen;
  tipMesh.castShadow = false;
  addInkOutline(tipMesh, outlineOpts);
  body.add(tipMesh);

  g.userData.length = rawLen;
  g.userData.update = (timeSec = 0, pulseSpeed = 0) => {
    if (!pulseSpeed) {
      body.position.y = 0;
      body.scale.set(1, 1, 1);
      return;
    }
    const wave = Math.sin((Number(timeSec) || 0) * pulseSpeed);
    body.position.y = wave * Math.min(len * 0.06, safeShaft * 1.1);
    const radial = 1 + wave * 0.035;
    body.scale.set(radial, 1 + wave * 0.02, radial);
  };

  return g;
}

export function createBeamCone({
  topRadius = 0.45,
  bottomRadius = 2.0,
  height = 9.0,
  color = 0x7fd4e8,
  rings = 3,
  opacity = 0.32,
} = {}) {
  const g = new THREE.Group();

  const rTop = Math.max(0.01, Number(topRadius) || 0.45);
  const rBot = Math.max(0.01, Number(bottomRadius) || 2.0);
  const h = Math.max(0.1, Number(height) || 9.0);
  const baseOpacity = THREE.MathUtils.clamp(Number(opacity) || 0.32, 0.01, 1.0);
  const ringCount = Math.max(0, Math.floor(Number(rings) || 0));
  const baseColor = new THREE.Color(color);

  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor.clone() },
      uOpacity: { value: baseOpacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float coreSoft = pow(ndv, 1.45);
        float edgeMask = smoothstep(0.0, 0.32, ndv);
        float fresnelGlow = pow(1.0 - ndv, 2.2) * edgeMask * 0.48;

        float bottomFade = smoothstep(0.0, 0.36, vUv.y);
        float topFade = smoothstep(1.0, 0.88, vUv.y);
        float heightDensity = mix(0.45, 1.0, pow(vUv.y, 0.65));
        float vFade = bottomFade * topFade * heightDensity;

        float driftPos = fract(vUv.y * 1.25 + uTime * 0.34);
        float shimmerBand = exp(-pow((driftPos - 0.5) * 5.0, 2.0));
        float ripple = 0.5 + 0.5 * sin(vUv.y * 14.0 + uTime * 2.2 + sin(vUv.x * 12.5663706 - uTime * 0.8) * 0.5);
        float shimmer = (shimmerBand * 0.42 + ripple * 0.08) * edgeMask;

        vec3 col = mix(uColor, vec3(1.0), clamp(fresnelGlow * 0.55 + shimmer * 0.5, 0.0, 0.65));
        float alpha = (coreSoft * 0.72 + fresnelGlow + shimmer * 0.32) * vFade * uOpacity;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });

  const _beamPivot = new THREE.Group(); _beamPivot.position.y = -h * 0.5; g.add(_beamPivot); g.add = (...objs) => { _beamPivot.add(...objs); return g; }; const coneMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 48, 1, true), beamMat);
  coneMesh.castShadow = false;
  coneMesh.receiveShadow = false;
  coneMesh.renderOrder = 2;
  g.add(coneMesh);

  const ringColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.38);
  const ringTube = THREE.MathUtils.clamp(Math.max(rTop, rBot) * 0.014, 0.012, 0.04);
  const ringGeo = new THREE.TorusGeometry(1, ringTube, 10, 48);
  ringGeo.rotateX(Math.PI / 2);

  const ringMeshes = [];
  for (let i = 0; i < ringCount; i++) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.castShadow = false;
    ringMesh.receiveShadow = false;
    ringMesh.renderOrder = 3;
    g.add(ringMesh);
    ringMeshes.push(ringMesh);
  }

  g.userData.update = (timeSec = 0) => {
    const t = Number(timeSec) || 0;
    beamMat.uniforms.uTime.value = t;

    if (ringCount === 0) return;
    const maxRingOpacity = Math.min(baseOpacity * 1.6, 0.72);
    for (let i = 0; i < ringCount; i++) {
      let frac = ((i / ringCount) - t * 0.28) % 1;
      if (frac < 0) frac += 1;

      const r = THREE.MathUtils.lerp(rBot, rTop, frac) * 0.96;
      const env =
        THREE.MathUtils.smoothstep(frac, 0.0, 0.22) *
        (1 - THREE.MathUtils.smoothstep(frac, 0.82, 1.0));

      const ring = ringMeshes[i];
      ring.position.y = (frac - 0.5) * h;
      ring.scale.set(r, 1, r);
      ring.material.opacity = env * maxRingOpacity;
    }
  };

  g.userData.update(0);
  return g;
}
