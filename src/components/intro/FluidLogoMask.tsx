"use client";

import { createPortal, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { FluidField, type FluidSplat } from "./FluidField";
import { fluidMaskFragment, fluidVertex, hoverSmearFragment, sceneLensFragment } from "./fluidShaders";
import { createLogoDistanceSampler } from "./logoDistance";
import { fluidTuning } from "./fluidTuning";
import { CUTOUT_SCALE, cutoutIdle } from "./cutoutIdle";
import { hoverLook } from "./hoverLook";
import { restCutoutBlurPx, restPlateEdgePx } from "./restLook";
import { introEffects, subscribeIntroEffects } from "./introEffects";
import { sampleIntroPerf } from "./introPerf";

const zoomAt = (progress: number) => 1 + THREE.MathUtils.smoothstep(progress, .05, .4) * 24;
const materialPoint = (x: number, y: number, zoom: number) => ({ x: (x - .54) / zoom + .54, y: (y - .5) / zoom + .5 });

export function FluidLogoMask({ progressRef, onActive }: { progressRef: RefObject<number>; onActive: (active: boolean) => void }) {
  const sdf = useLoader(THREE.TextureLoader, "/brand/ob-contour-sdf.png");
  const { gl, size, invalidate } = useThree();
  const postScene = useMemo(() => new THREE.Scene(), []);
  const lensScene = useMemo(() => new THREE.Scene(), []);
  const smearScene = useMemo(() => new THREE.Scene(), []);
  const smearMaterial = useRef<THREE.ShaderMaterial>(null);
  const composite = useRef<THREE.WebGLRenderTarget | null>(null);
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
  const lastPointer = useRef(-Infinity); // pointer-only (the smear ignores scroll)
  const smearLevel = useRef(0); // eased 0..1 smear envelope
  const lastScroll = useRef(-Infinity);
  const scrollInput = useRef(0);
  const scrollTravel = useRef(0); // px scrolled since the last frame (for grain)
  const scrollSpeed = useRef(0); // smoothed px/s
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const previousZoom = useRef(1);
  const focus = useRef(new THREE.Vector2(.54, .5));
  const focusTarget = useRef(new THREE.Vector2(.54, .5));
  const distanceSampler = useRef<ReturnType<typeof createLogoDistanceSampler>>(null);
  const nextTrail = useRef(0);
  const trailAnchor = useRef(new THREE.Vector3(.54, .5, -100));
  const uniforms = useMemo(() => ({
    uSdf: { value: sdf }, uDye: { value: null as THREE.Texture | null }, uDeformation: { value: null as THREE.Texture | null },
    uVelocity: { value: null as THREE.Texture | null }, uVelocityTexel: { value: new THREE.Vector2(1, 1) },
    uScene: { value: null as THREE.Texture | null }, uSceneTexel: { value: new THREE.Vector2(1, 1) },
    uSize: { value: new THREE.Vector2(size.width, size.height) },
    uSdfTexel: { value: new THREE.Vector2(1 / sdf.image.width, 1 / sdf.image.height) },
    uTime: { value: 0 }, uFocus: { value: new THREE.Vector2(.54, .5) }, uFocusRadius: { value: Math.min(210, size.width * .48) },
    uTrails: { value: Array.from({ length: 8 }, () => new THREE.Vector3(.54, .5, -100)) },
    uZoom: { value: 1 }, uOpacity: { value: 1 }, uFade: { value: 1 },
    uIdle: { value: new THREE.Vector3(0, 0, 1) },
    uRefract: { value: 0 }, uRefractLimit: { value: 1 }, uExitWobble: { value: 0 }, uShapeFlow: { value: 0 }, uEdgeChroma: { value: 0 }, uScrollSpeed: { value: 0 }, uScrollGlow: { value: 0 },
    uLensBulge: { value: 0 }, uHoverBlur: { value: 0 }, uChroma: { value: 0 }, uEdgeSoft: { value: 0 },
    uHeatWidth: { value: 40 }, uHeatOpacity: { value: 0 }, uHeatBlur: { value: 1 }, uDither: { value: 0 },
    uScrollCalm: { value: 1 }, uColorRamp: { value: 2.5 },
    uSceneLens: { value: 0 }, uInnerBlur: { value: 0 }, uHeatReach: { value: 1 }, uScrollHeat: { value: 0 },
    uScrollNoise: { value: 0 }, uHeatGrain: { value: 0 },
    uSwell: { value: 0 }, uRestEdge: { value: 0 }, uTrailOpacity: { value: 0 }, uTrailReach: { value: 1 },
    uBaseBlur: { value: 0 }, uViewSize: { value: new THREE.Vector2(size.width, size.height) },
  }), [sdf, size.width, size.height]);

  // Demand frameloop only runs after invalidate — kick (and re-kick on toggle)
  // so restBlurAlways can keep the soft plate painted without waiting for scroll.
  useEffect(() => {
    const wake = () => {
      if (introEffects.restBlurAlways && introEffects.restBlur && progressRef.current < .98) invalidate();
    };
    wake();
    return subscribeIntroEffects(wake);
  }, [invalidate, progressRef]);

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
      if (!introEffects.fluidHover || event.pointerType === "touch" || failed.current || document.hidden || progressRef.current >= .46) return;
      if (event.target instanceof Element && event.target.closest("a, button, input, select, textarea, [data-intro-ignore]")) return;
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
      if (!distanceAt || Math.abs(distanceAt(x, y, rect.width, rect.height, zoom * CUTOUT_SCALE)) > reach) return;
      // Lay the stroke down continuously: one splat per pointer event left a
      // row of separate dye beads on fast moves, which printed as ribs in the
      // colour. Sub-steps every ~10px share the event's impulse.
      const travelPx = Math.hypot(dx * rect.width, dy * rect.height) * zoom;
      const steps = Math.min(6, Math.max(1, Math.ceil(travelPx / 10)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (pending.length >= 48) pending.shift();
        pending.push({ x: point.x - dx * (1 - t), y: point.y - dy * (1 - t), dx: dx / steps, dy: dy / steps, w: 1 / steps });
      }
      focusTarget.current.set(point.x, point.y);
      if (!active.current) focus.current.copy(focusTarget.current);
      lastInput.current = performance.now();
      lastPointer.current = lastInput.current;
      invalidate();
    };
    const visibility = () => { if (document.hidden) { previous = null; stop(); } };
    let scrollY = window.scrollY;
    const scroll = () => {
      scrollInput.current += window.scrollY - scrollY;
      scrollTravel.current += Math.abs(window.scrollY - scrollY);
      lastScroll.current = performance.now();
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
      composite.current?.dispose(); composite.current = null;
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
    // Scroll speed (px/s, decaying), for the colour glow/grain and edge smear.
    const step = Math.max(delta, 1 / 240);
    scrollSpeed.current = Math.max(scrollTravel.current / step, scrollSpeed.current * Math.exp(-step * 5));
    scrollTravel.current = 0;
    const scrollAmount = Math.min(1, scrollSpeed.current / 1400);
    // Keep rendering while the scroll smear decays, or it would freeze on screen.
    if (scrollAmount > .005 && progressRef.current < 1) invalidate();
    // Rest blur is demand-loop otherwise: without a continuous invalidate it only
    // appears on scroll/hover and then sticks as a stale sharp frame.
    if (introEffects.restBlurAlways && introEffects.restBlur && progressRef.current < .98) invalidate();
    // Perf meter: sample after we know whether this frame will run the fluid plate.
    const willComposite = !!(mesh.current?.visible || active.current || release.current > 0);
    sampleIntroPerf(delta, willComposite && introEffects.fluidHover);
    try {
      if (!plate || !shader || failed.current || document.hidden) return;
      if (progressRef.current >= .46) {
        plate.visible = false;
        field.current?.dispose(); field.current = null;
        queue.current.length = 0; scrollInput.current = 0;
        if (active.current) { active.current = false; onActive(false); }
        return;
      }
      if (!introEffects.fluidHover) {
        queue.current.length = 0; scrollInput.current = 0;
        plate.visible = false;
        if (active.current) { active.current = false; onActive(false); invalidate(); }
      } else {
        if (Math.abs(scrollInput.current) > .25) {
          const amount = THREE.MathUtils.clamp(scrollInput.current, -70, 70);
          scrollInput.current = 0;
          const sample = distanceSampler.current;
          let { x, y } = pointer.current ?? { x: .54, y: .5 };
          if (sample) {
            const hitZoom = zoom * CUTOUT_SCALE;
            for (let i = 0; i < 2; i++) {
              const d = sample(x, y, size.width, size.height, hitZoom);
              if (Math.abs(d) < 8) break;
              const nx = sample(x + 2 / size.width, y, size.width, size.height, hitZoom) - sample(x - 2 / size.width, y, size.width, size.height, hitZoom);
              const ny = sample(x, y + 2 / size.height, size.width, size.height, hitZoom) - sample(x, y - 2 / size.height, size.width, size.height, hitZoom);
              const length = Math.hypot(nx, ny);
              if (length < .001) break;
              x -= nx / length * d / size.width;
              y -= ny / length * d / size.height;
            }
            if (x >= 0 && x <= 1 && y >= 0 && y <= 1 && Math.abs(sample(x, y, size.width, size.height, hitZoom)) < 90 * zoom) {
              const point = materialPoint(x, y, zoom);
              const previous = materialPoint(x, y, oldZoom);
              if (queue.current.length >= 48) queue.current.shift();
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
        } else {
          const hasInput = queue.current.length > 0;
          let now = performance.now() / 1000;
          if (hasInput) lastInput.current = now * 1000;
          let age = now - lastInput.current / 1000;
          if (age >= fluidTuning.settleSeconds) {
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
          shader.uniforms.uVelocity.value = field.current.velocityTexture;
          (shader.uniforms.uVelocityTexel.value as THREE.Vector2).copy(field.current.velocityTexel);
          shader.uniforms.uTime.value = now;
          focus.current.lerp(focusTarget.current, 1 - Math.exp(-Math.min(delta, .05) * fluidTuning.focusFollow));
          shader.uniforms.uFocus.value.copy(focus.current);
          shader.uniforms.uZoom.value = zoom;
          const look = shader.uniforms, h = hoverLook;
          const warpScene = introEffects.sceneWarp;
          // Mask silhouette still gets the lens bulge; scene refraction/blur only
          // when sceneWarp is on (otherwise the cutout shows a clean 3D plate).
          look.uRefract.value = warpScene ? h.refraction : 0; look.uRefractLimit.value = h.refractionLimit;
          look.uLensBulge.value = h.lens;
          look.uHoverBlur.value = warpScene ? h.hoverBlur : 0; look.uChroma.value = warpScene ? h.chroma : 0;
          look.uEdgeSoft.value = h.edgeSoftness; look.uHeatWidth.value = h.heatWidth;
          look.uHeatOpacity.value = introEffects.heat ? h.heatOpacity : 0;
          look.uHeatBlur.value = h.heatBlur; look.uDither.value = h.dither;
          // Grain grows with scroll speed (hides banding while the colour moves).
          look.uScrollSpeed.value = scrollAmount; look.uScrollGlow.value = h.scrollGlow; look.uEdgeChroma.value = h.edgeChroma;
          look.uScrollNoise.value = scrollAmount * h.scrollNoise;
          look.uHeatGrain.value = h.heatGrain; look.uExitWobble.value = h.exitWobble; look.uShapeFlow.value = h.shapeFlow;
          look.uSwell.value = h.swell; look.uRestEdge.value = restPlateEdgePx();
          look.uBaseBlur.value = restCutoutBlurPx();
          look.uTrailOpacity.value = introEffects.heat ? h.trailOpacity : 0; look.uTrailReach.value = h.trailReach;
          look.uColorRamp.value = h.colorRamp;
          look.uScrollCalm.value = 1 - THREE.MathUtils.smoothstep(progressRef.current, .004, .05);
          look.uSceneLens.value = warpScene ? h.sceneLens : 0;
          look.uInnerBlur.value = warpScene ? h.innerBlur : 0; look.uHeatReach.value = h.heatReach;
          look.uScrollHeat.value = introEffects.heat ? h.scrollHeat * THREE.MathUtils.smoothstep(progressRef.current, 0, .3) : 0;
          // Same resting drift as the SVG (LogoHoverMask), so takeover is seamless.
          const idle = introEffects.idleDrift ? cutoutIdle(performance.now(), progressRef.current) : cutoutIdle(0, 0);
          (shader.uniforms.uIdle.value as THREE.Vector3).set(idle.x, idle.y, idle.scale);
          shader.uniforms.uOpacity.value = 1 - THREE.MathUtils.smoothstep(progressRef.current, .3, .46);
          // Ease out with a long gentle tail (smootherstep), not a linear-ish drop.
          shader.uniforms.uFade.value = 1 - THREE.MathUtils.smootherstep(age, fluidTuning.fadeStart, fluidTuning.settleSeconds);
          plate.visible = true;
          if (!active.current) { active.current = true; justActivated = true; onActive(true); }
          invalidate();
        }
      }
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
          const smear = smearMaterial.current;
          const su = shader.uniforms;
          // Smear: its own envelope (not the long colour tail); it stays on
          // through scrolling — only the bulge switches off there.
          // Eased envelope: builds up over smearIn while the pointer moves,
          // then releases slowly over smearOut once it stops (exponential, so
          // it glides out rather than cutting off).
          // Pointer movement OR scrolling keeps it alive (scroll no longer kills it).
          const inputAge = (performance.now() - Math.max(lastPointer.current, lastScroll.current)) / 1000;
          const target = inputAge < hoverLook.smearHold ? 1 : 0;
          const tau = target > smearLevel.current ? hoverLook.smearIn : hoverLook.smearOut;
          smearLevel.current += (target - smearLevel.current) * (1 - Math.exp(-Math.min(delta, .1) / Math.max(tau, .01)));
          const envelope = THREE.MathUtils.smoothstep(smearLevel.current, 0, 1);
          // Smear pulls the 3D scene with it — only when scene warp is wanted.
          const smearAmount = introEffects.hoverSmear && introEffects.sceneWarp
            ? hoverLook.hoverSmear * envelope * su.uOpacity.value : 0;
          if (smear && smearAmount > .002) {
            // Composite offscreen, then smear the whole image around the cursor.
            if (!composite.current || composite.current.width !== drawingSize.x || composite.current.height !== drawingSize.y) {
              composite.current?.dispose();
              composite.current = new THREE.WebGLRenderTarget(drawingSize.x, drawingSize.y, { depthBuffer: false });
            }
            gl.setRenderTarget(composite.current);
            gl.render(postScene, state.camera);
            gl.setRenderTarget(null);
            const m = smear.uniforms, f = su.uFocus.value as THREE.Vector2, z = su.uZoom.value as number;
            m.uComposite.value = composite.current.texture;
            (m.uTexel.value as THREE.Vector2).set(1 / drawingSize.x, 1 / drawingSize.y);
            (m.uFocus.value as THREE.Vector2).set((f.x - .54) * z + .54, (f.y - .5) * z + .5);
            (m.uSize.value as THREE.Vector2).set(size.width, size.height);
            m.uAmount.value = smearAmount;
            m.uRadius.value = (su.uFocusRadius.value as number) * z * hoverLook.smearRadius;
            m.uDispersion.value = hoverLook.smearDispersion;
            m.uFalloff.value = hoverLook.smearFalloff;
            gl.render(smearScene, state.camera);
          } else {
            gl.render(postScene, state.camera);
          }
          // Shader/texture warm-up must not consume the first visible wake.
          if (justActivated) lastInput.current = performance.now();
        } else if (lensOn && frame.current && lensMaterial.current) {
          const u = lensMaterial.current.uniforms;
          u.uScene.value = frame.current;
          u.uSceneTexel.value.set(1 / drawingSize.x, 1 / drawingSize.y);
          u.uBaseBlur.value = restCutoutBlurPx();
          (u.uViewSize.value as THREE.Vector2).set(size.width, size.height);
          gl.render(lensScene, state.camera);
        }
      }
    }
  }, 1);

  return <>{createPortal(<mesh frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial ref={lensMaterial} vertexShader={fluidVertex} fragmentShader={sceneLensFragment}
      uniforms={{ uScene: { value: null }, uSceneTexel: { value: new THREE.Vector2(1, 1) },
        uBaseBlur: { value: 0 }, uViewSize: { value: new THREE.Vector2(1, 1) } }}
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>, lensScene)}{createPortal(<mesh ref={mesh} visible={false} frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial ref={material} uniforms={uniforms} vertexShader={fluidVertex} fragmentShader={fluidMaskFragment}
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>, postScene)}{createPortal(<mesh frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
    <shaderMaterial ref={smearMaterial} vertexShader={fluidVertex} fragmentShader={hoverSmearFragment}
      uniforms={{ uComposite: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) }, uFocus: { value: new THREE.Vector2(.54, .5) },
        uSize: { value: new THREE.Vector2(1, 1) }, uAmount: { value: 0 }, uRadius: { value: 200 }, uDispersion: { value: 0 }, uFalloff: { value: 1 } }}
      depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>, smearScene)}</>;
}
