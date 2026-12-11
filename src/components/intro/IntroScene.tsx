"use client";

/* eslint-disable react-hooks/immutability -- Three scene, renderer and texture properties are imperative R3F resources. */

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { FluidLogoMask } from "./FluidLogoMask";
import { LiquidPath } from "./LiquidPath";
import { cameraT, flightAt, type FlightState } from "./introPath";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

// Sky drift: equirect u per second (the map wraps seamlessly horizontally).
const SKY_DRIFT = 0.0055;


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
    t.wrapS = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }, [jpg]);

  // Moving sky: the map drifts sideways and its clouds flow with a slow,
  // liquid UV warp. Only the visible dome animates; reflections stay static.
  const skyTime = useMemo(() => ({ value: 0 }), []);
  const domeMaterial = useMemo(() => {
    const material = new THREE.MeshBasicMaterial({
      map: domeMap, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSkyTime = skyTime;
      shader.fragmentShader = `uniform float uSkyTime;\n${shader.fragmentShader}`.replace(
        "#include <map_fragment>",
        `vec2 skyUv = vMapUv;
        skyUv += vec2(
          sin(skyUv.y * 19.0 + uSkyTime * 0.33) + sin(skyUv.x * 41.0 - uSkyTime * 0.21) * 0.6,
          cos(skyUv.x * 27.0 + uSkyTime * 0.27) + sin(skyUv.y * 33.0 + uSkyTime * 0.18) * 0.5
        ) * 0.0022;
        // Lift the sky so every direction shows moving clouds (no ground, no
        // horizon line). Near-natural proportions across the view band; only
        // the never-seen bottom of the dome is squeezed just above the horizon.
        skyUv.y = skyUv.y >= 0.38
          ? 0.52 + (skyUv.y - 0.38) * (0.46 / 0.62)
          : 0.5 + 0.02 * (skyUv.y / 0.38);
        diffuseColor *= texture2D(map, skyUv);`,
      );
    };
    return material;
  }, [domeMap, skyTime]);

  useFrame(() => {
    const t = performance.now() / 1000;
    skyTime.value = t;
    domeMap.offset.x = (t * SKY_DRIFT) % 1;
  });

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
      domeMaterial.dispose();
    };
  }, [domeMap, domeMaterial, gl, jpg, scene]);

  // Keep the dome centred on the camera so the sky reads as infinitely far
  // away however long the flight is.
  const dome = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => { dome.current?.position.copy(camera.position); });

  return (
    <mesh
      ref={dome}
      frustumCulled={false}
      renderOrder={-1000}
      rotation={[0, Math.PI * 0.85, 0]}
      scale={[-1, 1, 1]}
    >
      <sphereGeometry args={[200, 64, 32]} />
      <primitive object={domeMaterial} attach="material" />
    </mesh>
  );
}

function SceneModel({ progressRef }: { progressRef: RefObject<number> }) {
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

      // Neon accent tubes are dropped: the chrome logo stands on its own.
      if (/neon/i.test(name)) continue;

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
    // are owned by this scene instance .
    content.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const material of materials) material.dispose();
      }
    });
  }, [content]);

  // The logo stays hidden for the whole flight and materialises only as the
  // camera arrives (fades in while rising slightly into place).
  const logo = useRef<THREE.Group>(null);
  const materials = useMemo(() => {
    const list: THREE.Material[] = [];
    content.traverse((obj) => {
      if (obj instanceof THREE.Mesh) list.push(...(Array.isArray(obj.material) ? obj.material : [obj.material]));
    });
    return list;
  }, [content]);
  useFrame(() => {
    const group = logo.current;
    if (!group) return;
    const s = cameraT(progressRef.current ?? 0);
    const reveal = THREE.MathUtils.smoothstep(s, 0.93, 0.995);
    group.visible = reveal > 0.001;
    group.position.y = (1 - reveal) * -0.35;
    for (const m of materials) {
      const fading = reveal < 0.999;
      if (m.transparent !== fading) { m.transparent = fading; m.needsUpdate = true; }
      m.opacity = reveal;
    }
  });

  return (
    <group ref={logo} visible={false}>
      <primitive object={content} />
    </group>
  );
}

function CameraRig({ progressRef }: { progressRef: RefObject<number> }) {
  const flight = useRef<FlightState>({
    position: new THREE.Vector3(), look: new THREE.Vector3(), head: 0, headZ: 0, underline: 0,
  });

  // Straight forward glide; no pans. Turns onto the logo only as it lands.
  useFrame(({ camera }) => {
    const f = flightAt(progressRef.current ?? 0, flight.current);
    camera.position.copy(f.position);
    camera.lookAt(f.look);
  });

  return null;
}

/** The sky and liquid path move on their own: keep the demand loop ticking. */
function IntroClock({ progressRef }: { progressRef: RefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    if (!document.hidden && (progressRef.current ?? 0) < 0.98) invalidate();
  });
  return null;
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#cfe6ff", "#1a1e24", 0.45]} />
      <ambientLight intensity={0.22} />
      <directionalLight position={[4, 4.5, -3.5]} intensity={2.4} color="#fff6e8" />
      <directionalLight position={[-3.5, 3, 2]} intensity={0.8} color="#d8e8ff" />
      <directionalLight position={[0.5, 2.5, 4]} intensity={1.2} color="#e8fff0" />
      <pointLight position={[0, 2.8, 2]} intensity={10} distance={32} color="#fff1e6" />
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
  onReady?: () => void;
  onFailure?: () => void;
  onFluidActive?: (active: boolean) => void;
};

export function IntroScene({ progressRef, className, onReady, onFailure, onFluidActive }: IntroSceneProps) {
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
      camera={{ fov: 35, near: 0.1, far: 900, position: [0, 2.3, 140] }}
    >
      <Suspense fallback={null}>
        <Sky />
        <SceneModel progressRef={progressRef} />
        <Lights />
        <LiquidPath progressRef={progressRef} />
        <CameraRig progressRef={progressRef} />
        <IntroClock progressRef={progressRef} />
        <SceneLifecycle onReady={onReady} onFailure={onFailure} progressRef={progressRef} />
        {onFluidActive ? <FluidLogoMask progressRef={progressRef} onActive={onFluidActive} /> : null}
      </Suspense>
    </Canvas>
  );
}

useGLTF.preload("/media/intro/oblast-scene.glb", true);
