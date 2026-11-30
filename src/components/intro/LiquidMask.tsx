"use client";

/* eslint-disable react-hooks/immutability -- R3F owns mutable Three uniforms and playback refs outside React rendering. */

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { liquidEnvelope, modeIndex, type LiquidSettings } from "./liquidPresets";
import { liquidFragment, liquidVertex } from "./liquidShader";

export type LiquidPlayback = { time: number; playing: boolean };
export type LiquidMaskProps = {
  settings: LiquidSettings;
  progressRef: RefObject<number>;
  onDone?: () => void;
  onStart?: () => void;
  playback?: RefObject<LiquidPlayback>;
  debug?: number;
  split?: boolean;
  background?: string;
};

/** Transient coverage plate in the existing scene, above all geometry. */
export function LiquidMask({ settings, progressRef, onDone, onStart, playback, debug = 0, split = false, background = "#ffffff" }: LiquidMaskProps) {
  const logo = useLoader(THREE.TextureLoader, "/brand/ob-symbol-sdf.png");
  const { size, invalidate, gl } = useThree();
  const material = useRef<THREE.ShaderMaterial>(null);
  const elapsed = useRef(0);
  const done = useRef(false);
  const started = useRef(false);
  const nextSplat = useRef(0);
  const uniforms = useMemo(() => ({
    uSize: { value: new THREE.Vector2() }, uTime: { value: 0 },
    uProgress: { value: 0 }, uEnergy: { value: 0 }, uBand: { value: 64 },
    uAmplitude: { value: 26 }, uRadius: { value: 18 }, uMode: { value: 0 },
    uShape: { value: 0 }, uNoiseScale: { value: 85 }, uZoom: { value: 1 },
    uOpacity: { value: 1 }, uLogo: { value: logo }, uDebug: { value: 0 },
    uSplit: { value: 0 }, uImpulse: { value: 20 }, uDecay: { value: .24 },
    uBackground: { value: new THREE.Color(background) },
    uSplats: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
  }), [logo, background]);

  useEffect(() => {
    // R3F 9.8 copies each uniform record. Mutate the mounted material's
    // uniforms, not the initialization object (vectors/arrays alone are shared).
    const u = material.current?.uniforms as typeof uniforms | undefined;
    if (!u) return;
    logo.colorSpace = THREE.NoColorSpace;
    logo.minFilter = THREE.LinearFilter;
    logo.magFilter = THREE.LinearFilter;
    logo.generateMipmaps = false;
    u.uSize.value.set(size.width, size.height);
    u.uBand.value = settings.band;
    u.uAmplitude.value = settings.amplitude;
    u.uRadius.value = settings.radius;
    u.uMode.value = modeIndex(settings.mode);
    u.uShape.value = ["rounded", "rectangle", "logo"].indexOf(settings.shape);
    u.uNoiseScale.value = settings.noiseScale;
    u.uImpulse.value = settings.impulse;
    u.uDecay.value = settings.decay;
    u.uDebug.value = debug;
    u.uSplit.value = split ? 1 : 0;
    invalidate();
  }, [logo, size, settings, uniforms, invalidate, debug, split]);

  useEffect(() => {
    if (settings.mode !== "wake") return;
    const canvas = gl.domElement;
    let lastX = 0, lastY = 0, lastTime = 0;
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = rect.height / 2 - (event.clientY - rect.top);
      const now = performance.now();
      const speed = Math.hypot(x - lastX, y - lastY) / Math.max(16, now - lastTime);
      lastX = x; lastY = y; lastTime = now;
      const { progress, energy } = liquidEnvelope(elapsed.current, settings.duration);
      if (energy <= .001) return;
      // Reject splats away from the current rounded rectangle's contour.
      const k = .08 + .92 * progress;
      const r = Math.min(settings.radius, rect.width * .4 * k, rect.height * .19 * k);
      const qx = Math.abs(x) - rect.width * .4 * k + r;
      const qy = Math.abs(y) - rect.height * .19 * k + r;
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      if (Math.abs(d) > settings.band) return;
      uniforms.uSplats.value[nextSplat.current++ % 8].set(x, y, elapsed.current * settings.speed, Math.min(1, speed) * (x >= 0 ? 1 : -1));
      invalidate();
    };
    canvas.addEventListener("pointermove", move, { passive: true });
    return () => canvas.removeEventListener("pointermove", move);
  }, [gl, invalidate, settings, uniforms]);

  useFrame((_, delta) => {
    const u = material.current?.uniforms as typeof uniforms | undefined;
    if (!u || done.current || document.hidden) return;
    if (playback) {
      if (playback.current.playing) playback.current.time = Math.min(settings.duration, playback.current.time + Math.min(delta, .05));
      elapsed.current = playback.current.time;
    } else elapsed.current += Math.min(delta, .05);
    const t = elapsed.current;
    const envelope = liquidEnvelope(t, settings.duration);
    u.uTime.value = t * settings.speed;
    u.uProgress.value = envelope.progress;
    u.uEnergy.value = envelope.energy;
    u.uZoom.value = 1 + THREE.MathUtils.smoothstep(progressRef.current, .05, .4) * 24;
    u.uOpacity.value = 1 - THREE.MathUtils.smoothstep(progressRef.current, .3, .46);
    if (!started.current) { started.current = true; onStart?.(); }
    if (!playback && (t >= settings.duration || progressRef.current >= .46)) {
      done.current = true;
      onDone?.(); // Parent unmounts shader; identical SVG aperture takes over.
    } else if (!playback || (playback.current.playing && t < settings.duration)) invalidate();
  });

  return (
    <mesh renderOrder={10000} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={liquidVertex} fragmentShader={liquidFragment}
        transparent depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
