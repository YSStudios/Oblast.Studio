"use client";

/* eslint-disable react-hooks/immutability -- Three uniforms and object transforms are imperative R3F resources. */

import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { BRANCHES, CARD_H, CARD_W, MAIN_CURVE, UNDERLINE_CURVES, branchReveal, flightAt, type FlightState } from "./introPath";

const PATH_RADIUS = 0.11;
const BRANCH_RADIUS = 0.06;
const CARD_PAD = 1.3; // card plane size relative to the image, room for the smear

// Chrome liquid: a physical metal with a faint iridescent film (pink/teal
// sheen like polished chrome), reflecting the sky environment. The shader
// patch adds the travelling ripples, a fat meniscus behind the growing tip,
// and cuts the tube off at the tip. TubeGeometry places each vertex at
// centre + normal * radius; uv.x runs 0..1 along the tube.
type TubeUniforms = { uTime: { value: number }; uHead: { value: number }; uRadius: { value: number }; uBulb: { value: number } };

function chromeSurface() {
  return new THREE.MeshPhysicalMaterial({
    transparent: true,
    depthWrite: false,
    color: new THREE.Color(0.96, 0.9, 0.95),
    metalness: 1,
    roughness: 0.09,
    envMapIntensity: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 1,
    iridescenceIOR: 1.45,
    iridescenceThicknessMinimum: 240,
    iridescenceThicknessMaximum: 720,
  });
}

/** Hand-painted equirect reflection map for the chrome. */
function chromeStudio() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#f4f6ff");
  sky.addColorStop(0.18, "#aab4cc");
  sky.addColorStop(0.36, "#2a2c36");
  sky.addColorStop(0.47, "#fff4f8"); // bright horizon line
  sky.addColorStop(0.5, "#1a1a22");
  sky.addColorStop(0.58, "#3a2230"); // rose
  sky.addColorStop(0.66, "#12161a");
  sky.addColorStop(0.74, "#1d3a3c"); // teal
  sky.addColorStop(0.86, "#08080b");
  sky.addColorStop(1, "#4a4a52");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Soft-box panels: the long specular streaks along the tube.
  const panel = (x: number, y: number, pw: number, ph: number, color: string) => {
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, pw, ph);
  };
  panel(w * 0.08, h * 0.2, w * 0.1, h * 0.22, "#ffffff");
  panel(w * 0.42, h * 0.12, w * 0.06, h * 0.3, "#ffe8f2");
  panel(w * 0.7, h * 0.24, w * 0.14, h * 0.16, "#e8fbff");
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function tubeMaterial(radius: number, bulb: number) {
  const u: TubeUniforms = { uTime: { value: 0 }, uHead: { value: 0 }, uRadius: { value: radius }, uBulb: { value: bulb } };
  const material = chromeSurface();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = `uniform float uTime;
uniform float uHead;
uniform float uRadius;
uniform float uBulb;
varying float vAlong;
${shader.vertexShader}`.replace("#include <begin_vertex>", `
      float along = uv.x;
      float behind = max(uHead - along, 0.0);
      float ripple = sin(along * 170.0 - uTime * 4.2) * 0.06 + sin(along * 61.0 + uTime * 2.4) * 0.055;
      float bulbSwell = uBulb * exp(-behind * 80.0);
      vec3 transformed = position + normal * uRadius * (ripple + bulbSwell);
      vAlong = along;`);
    shader.fragmentShader = `uniform float uHead;
varying float vAlong;
${shader.fragmentShader}`.replace("void main() {", `void main() {
      if (vAlong > uHead) discard;`).replace("#include <dithering_fragment>", `#include <dithering_fragment>
      // Glass: see-through where the surface faces you, solid bright chrome
      // at the grazing edges (fresnel), like a clear blown-glass tube.
      float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      float rim = pow(1.0 - facing, 2.4);
      gl_FragColor.rgb = gl_FragColor.rgb * mix(0.55, 1.0, rim) + rim * 0.2;
      gl_FragColor.a = mix(0.04, 0.95, rim);`);
  };
  return { material, u };
}

// Card plane: curved like a display, with a gentle shear so it leans like an off-axis panel, plus a soft
// curl that bends the sheet while it materialises or while you scroll.
const cardVertex = /* glsl */ `
  uniform float uSkew;
  uniform float uScroll;
  uniform float uReveal;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += p.y * uSkew;
    // Scroll stretches the sheet sideways (anamorphic), slightly squashing it.
    p.x *= 1.0 + 0.2 * uScroll;
    p.y *= 1.0 - 0.06 * uScroll;
    // Curved display: edges wrap toward the viewer like a curved monitor.
    p.z += p.x * p.x * 0.085;
    float bend = 0.1 * (1.0 - uReveal) + 0.38 * uScroll;
    p.z -= p.x * p.x * bend * 0.2 + sin(p.y * 1.6 + uTime * 1.6) * bend * 0.25;
    p.y += sin(p.x * 1.8 - uTime * 1.2) * bend * 0.12;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

// Hologram card. The image materialises through a soft noise dissolve with
// its streaks collapsing inward, then settles into a washed, translucent hologram with no border at all:
// strong barrel distortion, the picture smeared out in long streaks toward
// the edges, a noise-warped boundary and a wide feathered fade. Smear and
// warp swell with scroll speed (uScroll). The plane is padded (uPad) so the
// streaks have room to spill well past the image frame.
const cardFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uReveal;
  uniform float uTime;
  uniform float uFade;
  uniform float uAspect;
  uniform float uPad;
  uniform float uScroll;
  varying vec2 vUv;

  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.6 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 - 1.3) * 0.1; }

  void main() {
    vec2 p = (vUv - 0.5) * uPad;          // image space: image spans -0.5..0.5
    vec2 c = vec2(p.x * uAspect, p.y);    // aspect-correct
    float unsettled = 1.0 - uReveal;
    float t = uTime;
    float energy = 1.0 + 2.6 * uScroll + 3.0 * unsettled; // scroll / spawn stir it up

    // Warped, living boundary (the cutout's liquid edge).
    vec2 flow = vec2(fbm(c * 2.6 + vec2(t * 0.22, -t * 0.17)), fbm(c * 2.6 + vec2(-t * 0.19, t * 0.25) + 7.1)) - 0.5;
    float d = roundedBox(c + flow * 0.05 * energy, vec2(0.5 * uAspect, 0.5), 0.1);
    d += (fbm(c * 6.0 - t * 0.35) - 0.5) * 0.04 * energy;

    // Materialise: a soft noise dissolve (no shape), streaks collapsing in.
    float grain = fbm(vec2(c.x * 2.2, c.y * 6.0) + t * 0.15);
    float blob = smoothstep(grain - 0.25, grain + 0.05, uReveal * 1.3 - 0.15);

    // Strong barrel distortion: the middle swells, the rim is pulled in.
    vec2 dir = normalize(p + 1e-5);
    float r2 = dot(p, p);
    // Lens deepens while scrolling, and the picture stretches sideways inside it.
    vec2 q = p * (0.78 - 0.1 * uScroll + (0.62 + 0.75 * uScroll) * r2);
    q.x *= 1.0 - 0.24 * uScroll;
    float edgeBand = smoothstep(-0.32, 0.04, d);
    q += flow * (0.04 + 0.05 * uScroll) * edgeBand;

    // Long smear streaks: mostly outward and sideways, longer at the edge
    // and while scrolling. Clamped samples keep dragging the border pixels.
    vec2 smearDir = normalize(dir * 0.55 + vec2(sign(p.x + 1e-5), 0.0) * (0.8 + 0.8 * uScroll) + flow * 1.4);
    // While scrolling the smear also runs through the middle, not just the rim.
    float smearLen = (0.01 + 0.09 * edgeBand) * energy + 0.11 * uScroll;
    vec3 color = vec3(0.0);
    float wsum = 0.0;
    for (int i = 0; i < 10; i++) {
      float k = float(i) / 9.0;
      float w = 1.0 - k * 0.8;
      color += texture2D(uMap, clamp(q + 0.5 - smearDir * smearLen * k, 0.003, 0.997)).rgb * w;
      wsum += w;
    }
    color /= wsum;

    // Washed hologram: lifted, slightly desaturated, light haze toward the edge.
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(color, vec3(luma), 0.18);
    color = color * 0.92 + 0.08;
    color += smoothstep(-0.25, 0.1, d) * 0.12;
    color *= 0.975 + 0.025 * sin(vUv.y * 420.0 - t * 6.0);
    // Sink into the sky: a faint sky tint, stronger while moving.
    color = mix(color, color * 0.8 + vec3(0.52, 0.62, 0.82) * 0.28, 0.12 + 0.3 * uScroll);

    // No border: a wide feather from well inside out into torn wisps.
    // Feathered edge that stays on the image; streaks only spill out while
    // scrolling (or while it materialises).
    float body = 1.0 - smoothstep(-0.2 - 0.14 * uScroll, 0.03 + 0.06 * uScroll, d);
    float spill = clamp(uScroll * 1.4 + unsettled, 0.0, 1.0);
    float wisps = smoothstep(0.45, 0.8, fbm(vec2(c.x * 3.0, c.y * 14.0) + smearDir * t * 0.5)) * (1.0 - smoothstep(0.0, 0.14, d));
    // See-through display: brighter content holds more, dark areas let the sky in.
    float glass = mix(0.38, 0.72, smoothstep(0.1, 0.8, luma));
    float alpha = max(body * glass, wisps * 0.25 * spill * smoothstep(-0.08, 0.04, d));
    float flicker = 0.97 + 0.03 * sin(t * 21.0) * sin(t * 7.3);
    alpha *= blob * uFade * flicker * (1.0 - 0.3 * uScroll);
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const easeOutBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export function LiquidPath({ progressRef }: { progressRef: RefObject<number> }) {
  const textures = useLoader(THREE.TextureLoader, BRANCHES.map((b) => b.image));
  // Chrome reads as chrome through contrast: reflect a dark studio with hard
  // light bands (and a faint pink/teal film) rather than the soft bright sky,
  // which washed it to white.
  const studio = useMemo(() => chromeStudio(), []);
  useEffect(() => () => studio.dispose(), [studio]);

  const built = useMemo(() => {
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const keep = <T extends THREE.BufferGeometry | THREE.Material>(x: T) => {
      if (x instanceof THREE.Material) materials.push(x); else geometries.push(x as THREE.BufferGeometry);
      return x;
    };
    const keepTube = (t: ReturnType<typeof tubeMaterial>) => { keep(t.material); return t; };
    const main = {
      geometry: keep(new THREE.TubeGeometry(MAIN_CURVE, 900, PATH_RADIUS, 14, false)),
      ...keepTube(tubeMaterial(PATH_RADIUS, 0.9)),
    };
    const underlines = UNDERLINE_CURVES.map((curve) => ({
      geometry: keep(new THREE.TubeGeometry(curve, 160, PATH_RADIUS * 0.85, 12, false)),
      ...keepTube(tubeMaterial(PATH_RADIUS * 0.85, 0.8)),
    }));
    const headGeometry = keep(new THREE.SphereGeometry(PATH_RADIUS * 2.1, 24, 16));
    const chrome = keep(chromeSurface());
    const cardGeometry = keep(new THREE.PlaneGeometry(CARD_W * CARD_PAD, CARD_H * CARD_PAD, 56, 40));

    const branches = BRANCHES.map((b, i) => {
      const texture = textures[i];
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return {
        ...b,
        geometry: keep(new THREE.TubeGeometry(b.curve, 160, BRANCH_RADIUS, 10, false)),
        ...keepTube(tubeMaterial(BRANCH_RADIUS, 1.4)),
        tip: b.curve.getPointAt(1),
        tilt: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, -b.side * 0.38, b.side * 0.06)),
        cardMaterial: keep(new THREE.ShaderMaterial({
          vertexShader: cardVertex,
          fragmentShader: cardFragment,
          uniforms: {
            uMap: { value: texture }, uReveal: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 },
            uAspect: { value: CARD_W / CARD_H }, uPad: { value: CARD_PAD }, uScroll: { value: 0 }, uSkew: { value: b.side * -0.12 },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        })),
      };
    });

    return { main, underlines, headGeometry, chrome, cardGeometry, branches, geometries, materials };
  }, [textures]);

  useEffect(() => {
    for (const m of built.materials) {
      if (m instanceof THREE.MeshPhysicalMaterial) { m.envMap = studio; m.needsUpdate = true; }
    }
  }, [built, studio]);

  useEffect(() => () => {
    for (const g of built.geometries) g.dispose();
    for (const m of built.materials) m.dispose();
  }, [built]);

  const head = useRef<THREE.Mesh>(null);
  const nodes = useRef<(THREE.Mesh | null)[]>([]);
  const tips = useRef<(THREE.Mesh | null)[]>([]);
  const cards = useRef<(THREE.Mesh | null)[]>([]);
  const flight = useMemo<FlightState>(() => ({
    position: new THREE.Vector3(), look: new THREE.Vector3(), head: 0, headZ: 0, underline: 0,
  }), []);
  const toCard = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);

  // Smoothed scroll speed (0..1): rises at once, settles over ~half a second.
  const scroll = useRef({ y: 0, level: 0, primed: false });

  useFrame(({ camera }, delta) => {
    const sc = scroll.current;
    const y = window.scrollY;
    if (!sc.primed) { sc.y = y; sc.primed = true; }
    const dt = Math.max(delta, 1 / 240);
    const speed = Math.min(1, Math.abs(y - sc.y) / dt / 2200);
    sc.y = y;
    sc.level = Math.max(speed, sc.level * Math.exp(-dt * 2.2));
    const p = progressRef.current ?? 0;
    const t = performance.now() / 1000;
    flightAt(p, flight);
    const { main, underlines } = built;
    main.u.uHead.value = flight.head;
    main.u.uTime.value = t;
    // Meniscus relaxes as the path reaches the logo and splits.
    main.u.uBulb.value = 0.9 * (1 - THREE.MathUtils.smoothstep(flight.head, 0.97, 1));
    for (const u of underlines) {
      u.u.uHead.value = flight.underline;
      u.u.uTime.value = t;
      u.u.uBulb.value = 0.8 * (1 - THREE.MathUtils.smoothstep(flight.underline, 0.9, 1));
    }

    const blob = head.current;
    if (blob) {
      const size = THREE.MathUtils.smoothstep(flight.head, 0, 0.01) * (1 - THREE.MathUtils.smoothstep(flight.head, 0.97, 1));
      blob.visible = size > 0.001;
      if (blob.visible) {
        MAIN_CURVE.getPointAt(Math.min(flight.head, 1), blob.position);
        const wob = 1 + Math.sin(t * 7.3) * 0.12;
        blob.scale.set(size * wob, size / wob, size * wob);
      }
    }

    camera.getWorldDirection(forward);
    built.branches.forEach((branch, i) => {
      const r = branchReveal(branch, flight.headZ);
      const node = nodes.current[i];
      if (node) {
        const s = r.node > 0 ? easeOutBack(r.node) : 0;
        node.visible = s > 0.001;
        node.scale.setScalar(s * 0.8 * (1 + Math.sin(t * 3 + i) * 0.08));
      }
      branch.u.uHead.value = r.branch;
      branch.u.uTime.value = t;
      branch.u.uBulb.value = 1.4 * (1 - THREE.MathUtils.smoothstep(r.branch, 0.9, 1));
      // The branch "lands" under its image with a small pop.
      const landed = THREE.MathUtils.clamp((r.branch - 0.85) / 0.15, 0, 1);
      const tip = tips.current[i];
      if (tip) {
        tip.visible = landed > 0;
        tip.scale.setScalar(easeOutBack(landed) * 0.7);
      }
      const card = cards.current[i];
      if (card) {
        card.visible = r.card > 0;
        // Face the camera, then lean in toward the path like an off-axis panel.
        card.quaternion.copy(camera.quaternion).multiply(branch.tilt);
        card.scale.setScalar(0.82 + 0.18 * easeOutBack(r.card));
        // Fade cards the camera is flying past so they never fill the lens.
        const ahead = toCard.subVectors(branch.card, camera.position).dot(forward);
        branch.cardMaterial.uniforms.uFade.value = THREE.MathUtils.smoothstep(ahead, 2, 6);
      }
      branch.cardMaterial.uniforms.uReveal.value = r.card;
      branch.cardMaterial.uniforms.uScroll.value = sc.level;
      branch.cardMaterial.uniforms.uTime.value = t;
    });
  });

  return (
    <group>
      <mesh geometry={built.main.geometry} material={built.main.material} frustumCulled={false} />
      {built.underlines.map((u, i) => (
        <mesh key={i} geometry={u.geometry} material={u.material} frustumCulled={false} />
      ))}
      <mesh ref={head} geometry={built.headGeometry} material={built.chrome} visible={false} />
      {built.branches.map((branch, i) => (
        <group key={branch.image}>
          <mesh ref={(m) => { nodes.current[i] = m; }} position={branch.junction} geometry={built.headGeometry}
            material={built.chrome} visible={false} />
          <mesh geometry={branch.geometry} material={branch.material} frustumCulled={false} />
          <mesh ref={(m) => { tips.current[i] = m; }} position={branch.tip} geometry={built.headGeometry}
            material={built.chrome} visible={false} />
          <mesh ref={(m) => { cards.current[i] = m; }} position={branch.card} geometry={built.cardGeometry}
            material={branch.cardMaterial} visible={false} renderOrder={10} />
        </group>
      ))}
    </group>
  );
}
