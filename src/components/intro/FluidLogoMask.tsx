"use client";

import { createPortal, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { FluidField, type FluidSplat } from "./FluidField";
import { fluidMaskFragment, fluidVertex, sceneLensFragment } from "./fluidShaders";
import { createLogoDistanceSampler } from "./logoDistance";
import { fluidTuning } from "./fluidTuning";
import { cutoutIdle } from "./cutoutIdle";

const SETTLE_SECONDS = fluidTuning.settleSeconds;
// Scene lens: barrel strength and top/bottom blur radius (UV units).
const LENS_K = .18;
const LENS_BLUR = .018;
const zoomAt = (progress: number) => 1 + THREE.MathUtils.smoothstep(progress, .05, .4) * 24;
const materialPoint = (x: number, y: number, zoom: number) => ({ x: (x - .54) / zoom + .54, y: (y - .5) / zoom + .5 });

export function FluidLogoMask({ progressRef, onActive }: { progressRef: RefObject<number>; onActive: (active: boolean) => void }) {
  const sdf = useLoader(THREE.TextureLoader, "/brand/ob-contour-sdf.png");
  const { gl, size, invalidate } = useThree();
  const postScene = useMemo(() => new THREE.Scene(), []);
  const lensScene = useMemo(() => new THREE.Scene(), []);
  const lensMaterial = useRef<THREE.ShaderMaterial>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const field = useRef<FluidField | null>(null);
  const frame = useRef<THREE.FramebufferTexture | null>(null);
  const drawingSize = useMemo(() => new THREE.Vector2(), []);
  const queue = useRef<FluidSplat[]>([]);
  const active = useRef(false);
  const release = useRef(0); // frames left compositing after the fluid settles
  const failed = useRef(false);
  const lastInput = useRef(-Infinity);
  const scrollInput = useRef(0);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const previousZoom = useRef(1);
  const focus = useRef(new THREE.Vector2(.54, .5));
  const focusTarget = useRef(new THREE.Vector2(.54, .5));
  const distanceSampler = useRef<ReturnType<typeof createLogoDistanceSampler>>(null);
  const nextTrail = useRef(0);
  const trailAnchor = useRef(new THREE.Vector3(.54, .5, -100));
  const uniforms = useMemo(() => ({
    uSdf: { value: sdf }, uDye: { value: null as THREE.Texture | null }, uDeformation: { value: null as THREE.Texture | null },
    uScene: { value: null as THREE.Texture | null }, uSceneTexel: { value: new THREE.Vector2(1, 1) },
    uSize: { value: new THREE.Vector2(size.width, size.height) },
    uSdfTexel: { value: new THREE.Vector2(1 / sdf.image.width, 1 / sdf.image.height) },
    uTime: { value: 0 }, uFocus: { value: new THREE.Vector2(.54, .5) }, uFocusRadius: { value: Math.min(210, size.width * .48) },
    uTrails: { value: Array.from({ length: 8 }, () => new THREE.Vector3(.54, .5, -100)) },
    uZoom: { value: 1 }, uOpacity: { value: 1 }, uFade: { value: 1 },
    uIdle: { value: new THREE.Vector3(0, 0, 1) },
    uAspect: { value: size.width / size.height }, uLensK: { value: LENS_K }, uLensBlur: { value: LENS_BLUR },
  }), [sdf, size.width, size.height]);

  useLayoutEffect(() => {
    const pending = queue.current;
    const distanceAt = createLogoDistanceSampler(sdf.image);
    distanceSampler.current = distanceAt;
    const stop = () => {
      pending.length = 0;
      lastInput.current = -Infinity;
      scrollInput.current = 0;
      if (mesh.current) mesh.current.visible = false;
      if (active.current) { active.current = false; onActive(false); invalidate(); }
      field.current?.reset();
    };
    let previous: { x: number; y: number } | null = null;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || failed.current || document.hidden || progressRef.current >= .46) return;
      if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea")) return;
      const rect = gl.domElement.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = 1 - (event.clientY - rect.top) / rect.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) { previous = null; return; }
      pointer.current = { x, y };
      const zoom = zoomAt(progressRef.current);
      const point = materialPoint(x, y, zoom);
      const fresh = performance.now() - lastInput.current < 500;
      const dx = previous && fresh ? point.x - previous.x : 0;
      const dy = previous && fresh ? point.y - previous.y : 0;
      previous = point;
      const reach = (active.current ? Math.min(175, rect.width * .38) : Math.min(90, rect.width * .2)) * zoom;
      if (!distanceAt || Math.abs(distanceAt(x, y, rect.width, rect.height, zoom)) > reach) return;
      if (pending.length >= 12) pending.shift();
      pending.push({ ...point, dx, dy });
      focusTarget.current.set(point.x, point.y);
      if (!active.current) focus.current.copy(focusTarget.current);
      lastInput.current = performance.now();
      invalidate();
    };
    const visibility = () => { if (document.hidden) { previous = null; stop(); } };
    let scrollY = window.scrollY;
    const scroll = () => {
      scrollInput.current += window.scrollY - scrollY;
      scrollY = window.scrollY;
      // Intro scrolled fully past: nothing visible to update.
      if (progressRef.current >= 1) return;
      invalidate();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("visibilitychange", visibility);
      if (active.current) onActive(false);
      active.current = false;
      pending.length = 0;
      scrollInput.current = 0;
      distanceSampler.current = null;
      field.current?.dispose(); field.current = null;
      frame.current?.dispose(); frame.current = null;
    };
  }, [gl, size.width, size.height, progressRef, invalidate, onActive, sdf]);

  // Own rendering so the scene is drawn only once. While active, copy its
  // display-ready framebuffer on the GPU and apply the spectral shape mask.
  // This preserves existing exposure/color and never reads pixels back to JS.
  useFrame((state, delta) => {
    const plate = mesh.current;
    const shader = material.current;
    const zoom = zoomAt(progressRef.current);
    const oldZoom = previousZoom.current;
    let justActivated = false;
    previousZoom.current = zoom;
    try {
      if (!plate || !shader || failed.current || document.hidden) return;
      if (progressRef.current >= .46) {
        plate.visible = false;
        field.current?.dispose(); field.current = null;
        queue.current.length = 0; scrollInput.current = 0;
        if (active.current) { active.current = false; onActive(false); }
        return;
      }
      if (Math.abs(scrollInput.current) > .25) {
        const amount = THREE.MathUtils.clamp(scrollInput.current, -70, 70);
        scrollInput.current = 0;
        const sample = distanceSampler.current;
        let { x, y } = pointer.current ?? { x: .54, y: .5 };
        if (sample) {
          for (let i = 0; i < 2; i++) {
            const d = sample(x, y, size.width, size.height, zoom);
            if (Math.abs(d) < 8) break;
            const nx = sample(x + 2 / size.width, y, size.width, size.height, zoom) - sample(x - 2 / size.width, y, size.width, size.height, zoom);
            const ny = sample(x, y + 2 / size.height, size.width, size.height, zoom) - sample(x, y - 2 / size.height, size.width, size.height, zoom);
            const length = Math.hypot(nx, ny);
            if (length < .001) break;
            x -= nx / length * d / size.width;
            y -= ny / length * d / size.height;
          }
          if (x >= 0 && x <= 1 && y >= 0 && y <= 1 && Math.abs(sample(x, y, size.width, size.height, zoom)) < 90 * zoom) {
            const point = materialPoint(x, y, zoom);
            const previous = materialPoint(x, y, oldZoom);
            if (queue.current.length >= 12) queue.current.shift();
            queue.current.push({ ...point,
              dx: (point.x - previous.x) * .8 + (x - .54) * amount / size.height * .15 / zoom,
              dy: (point.y - previous.y) * .8 - amount / size.height * .18 / zoom });
            focusTarget.current.set(point.x, point.y);
            if (!active.current) focus.current.copy(focusTarget.current);
            lastInput.current = performance.now();
          }
        }
      }
      if (!active.current && queue.current.length === 0) {
        // Handover to the resting SVG: keep compositing (fluid fully faded, so
        // identical to the rest shape) for a few frames until React has shown
        // the SVG again — otherwise the bare scene flashes full-screen.
        if (release.current > 0) {
          release.current--;
          if (release.current === 0) { plate.visible = false; field.current?.reset(); } else invalidate();
        }
        return;
      }
      const hasInput = queue.current.length > 0;
      let now = performance.now() / 1000;
      if (hasInput) lastInput.current = now * 1000;
      let age = now - lastInput.current / 1000;
      if (age >= SETTLE_SECONDS) {
        // Plate stays visible: the release frames above finish the handover.
        active.current = false;
        release.current = 3;
        shader.uniforms.uFade.value = 0;
        onActive(false);
        invalidate();
        return;
      }
      field.current ??= new FluidField(gl, size.width, size.height);
      field.current.step(Math.min(delta, 1 / 30) * fluidTuning.simulationSpeed, queue.current);
      now = performance.now() / 1000;
      if (hasInput) lastInput.current = now * 1000;
      age = now - lastInput.current / 1000;
      // Keep several narrow wake footprints in mask coordinates. They stretch
      // with the logo and dissipate independently instead of following only
      // the newest pointer position.
      for (const point of queue.current) {
        const anchor = trailAnchor.current;
        if (Math.hypot((point.x - anchor.x) * size.width, (point.y - anchor.y) * size.height) > 22 || now - anchor.z > .075) {
          shader.uniforms.uTrails.value[nextTrail.current++ % 8].set(point.x, point.y, now);
          anchor.set(point.x, point.y, now);
        }
      }
      queue.current.length = 0;
      shader.uniforms.uDye.value = field.current.texture;
      shader.uniforms.uDeformation.value = field.current.deformationTexture;
      shader.uniforms.uTime.value = now;
      focus.current.lerp(focusTarget.current, 1 - Math.exp(-Math.min(delta, .05) * fluidTuning.focusFollow));
      shader.uniforms.uFocus.value.copy(focus.current);
      shader.uniforms.uZoom.value = zoom;
      // Same resting drift as the SVG (LogoHoverMask), so takeover is seamless.
      const idle = cutoutIdle(performance.now(), progressRef.current);
      (shader.uniforms.uIdle.value as THREE.Vector3).set(idle.x, idle.y, idle.scale);
      shader.uniforms.uOpacity.value = 1 - THREE.MathUtils.smoothstep(progressRef.current, .3, .46);
      shader.uniforms.uFade.value = 1 - THREE.MathUtils.smoothstep(age, fluidTuning.fadeStart, SETTLE_SECONDS);
      plate.visible = true;
      if (!active.current) { active.current = true; justActivated = true; onActive(true); }
      invalidate();
    } catch (error) {
      console.warn("[Intro] Fluid hover unavailable; retaining the original SVG mask.", error);
      failed.current = true;
      if (plate) plate.visible = false;
      active.current = false;
      field.current?.dispose(); field.current = null;
      onActive(false);
    } finally {
      if (!document.hidden && !gl.getContext().isContextLost()) {
        gl.setRenderTarget(null);
        gl.render(state.scene, state.camera);
        const compositing = !!(plate?.visible && shader && (active.current || release.current > 0));
        // The scene is lens-distorted whenever it is visible; past the intro it isn't.
        const lensOn = progressRef.current < .98;
        if (compositing || lensOn) {
          gl.getDrawingBufferSize(drawingSize);
          if (!frame.current || frame.current.image.width !== drawingSize.x || frame.current.image.height !== drawingSize.y) {
            frame.current?.dispose();
            const texture = new THREE.FramebufferTexture(drawingSize.x, drawingSize.y);
            texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter;
            texture.colorSpace = THREE.NoColorSpace;
            frame.current = texture;
          }
          gl.copyFramebufferToTexture(frame.current);
        }
        if (compositing && shader && frame.current) {
          shader.uniforms.uScene.value = frame.current;
          shader.uniforms.uSceneTexel.value.set(1 / drawingSize.x, 1 / drawingSize.y);
          shader.uniforms.uAspect.value = size.width / size.height;
          gl.render(postScene, state.camera);
          // Shader/texture warm-up must not consume the first visible wake.
          if (justActivated) lastInput.current = performance.now();
        } else if (lensOn && frame.current && lensMaterial.current) {
          const u = lensMaterial.current.uniforms;
          u.uScene.value = frame.current;
          u.uSceneTexel.value.set(1 / drawingSize.x, 1 / drawingSize.y);
          u.uAspect.value = size.width / size.height;
          gl.render(lensScene, state.camera);
        }
      }
    }
  }, 1);

  return <>{createPortal(<mesh frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial ref={lensMaterial} vertexShader={fluidVertex} fragmentShader={sceneLensFragment}
      uniforms={{ uScene: { value: null }, uSceneTexel: { value: new THREE.Vector2(1, 1) },
        uAspect: { value: 1 }, uLensK: { value: LENS_K }, uLensBlur: { value: LENS_BLUR } }}
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>, lensScene)}{createPortal(<mesh ref={mesh} visible={false} frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial ref={material} uniforms={uniforms} vertexShader={fluidVertex} fragmentShader={fluidMaskFragment}
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>, postScene)}</>;
}
