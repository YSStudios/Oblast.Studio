"use client";

/* eslint-disable react-hooks/immutability -- Three scene, renderer and texture properties are imperative R3F resources. */

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { LiquidMask, type LiquidMaskProps } from "./LiquidMask";
import { MaskTestPattern } from "./MaskTestPattern";
import { FluidLogoMask } from "./FluidLogoMask";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

// Matches the Blender HeroCamera framing after glTF Y-up conversion.
const TARGET = new THREE.Vector3(0, 0.85, 0);
const START_RADIUS = 15;
// Near-horizon framing so the HDRI sky (not its dark nadir) fills the frame.
const START_PHI = THREE.MathUtils.degToRad(72);
const START_THETA = THREE.MathUtils.degToRad(22);

const NEON = new THREE.Color("#b8ff0c");

/**
 * Visible sky as a dome (reliable) + HDR PMREM for reflections.
 * Avoids drei <Environment background /> which was clearing the sky.
 */
function Sky() {
  const jpg = useLoader(THREE.TextureLoader, "/media/intro/sky.jpg");
  const { gl, scene } = useThree();

  // UV clone for the dome — EquirectangularReflectionMapping on the shared
  // jpg breaks sphere UV sampling if reused as a mesh map.
  const domeMap = useMemo(() => {
    const t = jpg.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.UVMapping;
    t.needsUpdate = true;
    return t;
  }, [jpg]);

  useLayoutEffect(() => {
    jpg.colorSpace = THREE.SRGBColorSpace;
    jpg.mapping = THREE.EquirectangularReflectionMapping;
    jpg.needsUpdate = true;
    scene.background = jpg;
    scene.backgroundIntensity = 1.6;
    scene.backgroundRotation = new THREE.Euler(0, Math.PI * 0.85, 0);
    gl.setClearColor(0x6ea4d6, 1);

    let cancelled = false;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    const loader = new HDRLoader();
    loader.load("/media/intro/sky.hdr", (hdr) => {
      if (cancelled) {
        hdr.dispose();
        return;
      }
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(gl);
      envTarget = pmrem.fromEquirectangular(hdr);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 1.9;
      hdr.dispose();
      pmrem.dispose();
      gl.domElement.dispatchEvent(new Event("intro:invalidate"));
    }, undefined, () => { /* The JPG environment remains the fallback. */ });

    return () => {
      cancelled = true;
      if (scene.background === jpg) scene.background = null;
      if (envTarget && scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget?.dispose();
      domeMap.dispose();
    };
  }, [domeMap, gl, jpg, scene]);

  return (
    <mesh
      frustumCulled={false}
      renderOrder={-1000}
      rotation={[0, Math.PI * 0.85, 0]}
      scale={[-1, 1, 1]}
    >
      <sphereGeometry args={[200, 64, 32]} />
      <meshBasicMaterial
        map={domeMap}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        fog={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function SceneModel() {
  const { scene } = useGLTF("/media/intro/oblast-scene.glb", true);

  const content = useMemo(() => {
    const root = scene.clone(true);
    const keep: THREE.Object3D[] = [];

    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });

    for (const mesh of meshes) {
      const name = `${mesh.name} ${mesh.parent?.name ?? ""}`;

      if (/floor/i.test(name)) {
        mesh.visible = false;
        continue;
      }

      mesh.updateWorldMatrix(true, false);
      mesh.matrix.copy(mesh.matrixWorld);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.matrix.identity();
      mesh.matrixAutoUpdate = true;

      if (/neon/i.test(name)) {
        mesh.material = new THREE.MeshStandardMaterial({
          color: NEON,
          emissive: new THREE.Color("#c8ff18"),
          emissiveIntensity: 14,
          toneMapped: false,
          roughness: 0.25,
          metalness: 0,
        });
        keep.push(mesh);
        continue;
      }

      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((mat) => mat.clone());
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
      for (const mat of mats) {
        if (mat && "metalness" in mat) {
          const std = mat as THREE.MeshStandardMaterial;
          std.color = new THREE.Color(0.82, 0.84, 0.88);
          std.metalness = 1;
          std.roughness = 0.1;
          std.envMapIntensity = 2.2;
          std.needsUpdate = true;
        }
      }
      keep.push(mesh);
    }

    const group = new THREE.Group();
    for (const obj of keep) group.add(obj);
    return group;
  }, [scene]);

  useEffect(() => () => {
    // Geometry/textures belong to useGLTF's cache. Only these cloned materials
    // are owned by this scene instance (including the neon replacements).
    content.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const material of materials) material.dispose();
      }
    });
  }, [content]);

  return (
    <group>
      <primitive object={content} />
      <WaterFloor />
    </group>
  );
}

function WaterFloor() {
  // Keep the plane modest so the sky stays visible above the horizon.
  // MeshStandardMaterial only — MeshReflectorMaterial wiped the sky.
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
      <circleGeometry args={[14, 64]} />
      <meshStandardMaterial
        color="#071018"
        metalness={1}
        roughness={0.06}
        envMapIntensity={2.6}
      />
    </mesh>
  );
}

function CameraRig({ progressRef }: { progressRef: RefObject<number> }) {
  const spherical = useRef(new THREE.Spherical(START_RADIUS, START_PHI, START_THETA));
  const camPos = useRef(new THREE.Vector3());

  useFrame(({ camera }) => {
    const p = progressRef.current ?? 0;

    const zoomT = smoothstep(0.08, 0.42, p);
    const orbitT = smoothstep(0.38, 0.84, p);
    const settleT = smoothstep(0.8, 1, p);

    const radius = THREE.MathUtils.lerp(START_RADIUS, 12, zoomT);
    const radiusOrbit = THREE.MathUtils.lerp(radius, 13.5, orbitT * 0.5);
    const radiusFinal = THREE.MathUtils.lerp(radiusOrbit, 15.5, settleT);

    const phi = THREE.MathUtils.lerp(START_PHI, THREE.MathUtils.degToRad(68), zoomT);
    const theta = START_THETA + orbitT * Math.PI * 1.1 + settleT * 0.12;

    spherical.current.set(radiusFinal, phi, theta);
    camPos.current.setFromSpherical(spherical.current).add(TARGET);
    camera.position.copy(camPos.current);
    camera.lookAt(TARGET);
  });

  return null;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#cfe6ff", "#1a1e24", 0.45]} />
      <ambientLight intensity={0.22} />
      <directionalLight position={[4, 4.5, -3.5]} intensity={2.4} color="#fff6e8" />
      <directionalLight position={[-3.5, 3, 2]} intensity={0.8} color="#d8e8ff" />
      <directionalLight position={[0.5, 2.5, 4]} intensity={1.2} color="#e8fff0" />
      <pointLight position={[0, 2.8, 0]} intensity={18} distance={32} color="#c8ff40" />
    </>
  );
}

function SceneLifecycle({ onReady, onFailure, progressRef }: { onReady?: () => void; onFailure?: () => void; progressRef?: RefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const ready = useRef(false);
  useEffect(() => {
    // The scene stays mounted after the intro (so scrolling back up works),
    // but once it is scrolled fully past the stage is invisible: don't render.
    const wake = () => { if (!document.hidden && (progressRef?.current ?? 0) < 1) invalidate(); };
    const lost = (event: Event) => { event.preventDefault(); onFailure?.(); };
    window.addEventListener("scroll", wake, { passive: true });
    document.addEventListener("visibilitychange", wake);
    gl.domElement.addEventListener("intro:invalidate", wake);
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => {
      window.removeEventListener("scroll", wake);
      document.removeEventListener("visibilitychange", wake);
      gl.domElement.removeEventListener("intro:invalidate", wake);
      gl.domElement.removeEventListener("webglcontextlost", lost);
    };
  }, [gl, invalidate, onFailure, progressRef]);
  useFrame(() => {
    if (!ready.current) { ready.current = true; onReady?.(); }
  });
  return null;
}

type IntroSceneProps = {
  progressRef: RefObject<number>;
  className?: string;
  liquid?: Omit<LiquidMaskProps, "progressRef">;
  onReady?: () => void;
  onFailure?: () => void;
  testPattern?: boolean;
  liquidRun?: number;
  onFluidActive?: (active: boolean) => void;
};

export function IntroScene({ progressRef, className, liquid, onReady, onFailure, testPattern, liquidRun = 0, onFluidActive }: IntroSceneProps) {
  return (
    <Canvas
      className={className}
      dpr={[1, 1.5]}
      frameloop="demand"
      fallback={<div>Scene unavailable</div>}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.3;
        gl.setClearColor("#6ea4d6", 1);
      }}
      camera={{ fov: 35, near: 0.1, far: 900, position: [4.5, 9, 14.5] }}
    >
      <Suspense fallback={null}>
        <Sky />
        <SceneModel />
        <Lights />
        <CameraRig progressRef={progressRef} />
        <SceneLifecycle onReady={onReady} onFailure={onFailure} progressRef={progressRef} />
        {testPattern ? <MaskTestPattern /> : null}
        {liquid ? <LiquidMask key={liquidRun} {...liquid} progressRef={progressRef} /> : null}
        {onFluidActive ? <FluidLogoMask progressRef={progressRef} onActive={onFluidActive} /> : null}
      </Suspense>
    </Canvas>
  );
}

useGLTF.preload("/media/intro/oblast-scene.glb", true);
