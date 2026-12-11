"use client";

import { type RefObject, useEffect, useRef } from "react";
import type { FluidField, FluidSplat } from "./FluidField";
import styles from "./IntroExperience.module.scss";

const COVER_FADE_START = .3;
const SETTLE_MS = 6500;

type Point = { x: number; y: number; time: number };

export function LiquidReveal({ stageRef, videoRef, progressRef }: {
  stageRef: RefObject<HTMLDivElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  progressRef: RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    let pending: FluidSplat | undefined;
    let previous: Point | undefined;
    let field: FluidField | undefined;
    let source: HTMLVideoElement | undefined;
    let loading = false;
    let unavailable = false;
    let generation = 0;
    let frame = 0;
    let lastFrame = 0;
    let lastInput = 0;

    const stop = () => {
      generation++;
      cancelAnimationFrame(frame);
      loading = false;
      frame = 0;
      lastFrame = 0;
      lastInput = 0;
      previous = undefined;
      pending = undefined;
      canvas.dataset.active = "false";
      field?.reset();
    };

    const release = () => {
      const previousField = field;
      field = undefined;
      source = undefined;
      stop();
      previousField?.dispose();
    };

    const paint = (now: number) => {
      frame = 0;
      if (!field || source !== videoRef.current || document.hidden || progressRef.current >= COVER_FADE_START) {
        release();
        return;
      }

      const age = now - lastInput;
      if (age >= SETTLE_MS) {
        stop();
        return;
      }

      const time = lastFrame ? Math.min((now - lastFrame) / 1000, 1 / 30) : 1 / 60;
      lastFrame = now;
      const coverFade = Math.min(1, (COVER_FADE_START - progressRef.current) / .07);
      const trailFade = Math.min(1, (SETTLE_MS - age) / 2300);

      try {
        field.step(time, pending, coverFade * trailFade);
        pending = undefined;
        canvas.dataset.active = "true";
        frame = requestAnimationFrame(paint);
      } catch {
        unavailable = true;
        release();
      }
    };

    const wake = (video: HTMLVideoElement, width: number, height: number) => {
      if (frame || loading) return;
      if (field && source === video) {
        frame = requestAnimationFrame(paint);
        return;
      }

      loading = true;
      const request = generation;
      void import("./FluidField").then(({ FluidField }) => {
        if (request !== generation) return;
        loading = false;
        if (videoRef.current !== video || progressRef.current >= COVER_FADE_START || document.hidden) {
          stop();
          return;
        }
        field = new FluidField(canvas, video, width, height);
        source = video;
        lastInput = performance.now();
        frame = requestAnimationFrame(paint);
      }).catch(() => {
        if (request !== generation) return;
        unavailable = true;
        release();
      });
    };

    const inject = (event: PointerEvent) => {
      const video = videoRef.current;
      if (unavailable || !video || video.readyState < 2 || document.hidden ||
          progressRef.current >= COVER_FADE_START ||
          (event.target instanceof Element && event.target.closest("a, button"))) {
        previous = undefined;
        return;
      }

      if (field && source !== video) release();

      const bounds = stage.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top, time: performance.now() };
      const dx = previous ? point.x - previous.x : 0;
      const dy = previous ? previous.y - point.y : 0;
      const length = Math.hypot(dx, dy);
      const followsTrail = previous && point.time - previous.time < 100 && length < bounds.height * .32;
      const isPress = event.type === "pointerdown";
      if (!isPress && followsTrail && length < 6) return;

      const impulse = event.pointerType === "touch" ? 8 : 5;
      // Like the Pen, use the latest pointer sample once per simulation frame.
      pending = {
        x: point.x / bounds.width,
        y: 1 - point.y / bounds.height,
        dx: followsTrail ? Math.max(-640, Math.min(640, dx * impulse)) : 0,
        dy: followsTrail ? Math.max(-640, Math.min(640, dy * impulse)) : 0,
        weight: isPress ? 1 : .72,
      };
      previous = point;
      lastInput = point.time;
      wake(video, bounds.width, bounds.height);
    };

    const leave = () => { previous = undefined; };
    const visibility = () => { if (document.hidden) release(); };
    const lost = (event: Event) => {
      event.preventDefault();
      unavailable = true;
      release();
    };
    const restored = () => { unavailable = false; };

    stage.addEventListener("pointermove", inject, { passive: true });
    stage.addEventListener("pointerdown", inject, { passive: true });
    stage.addEventListener("pointerleave", leave);
    stage.addEventListener("pointercancel", leave);
    window.addEventListener("resize", release);
    document.addEventListener("visibilitychange", visibility);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      stage.removeEventListener("pointermove", inject);
      stage.removeEventListener("pointerdown", inject);
      stage.removeEventListener("pointerleave", leave);
      stage.removeEventListener("pointercancel", leave);
      window.removeEventListener("resize", release);
      document.removeEventListener("visibilitychange", visibility);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      release();
    };
  }, [progressRef, stageRef, videoRef]);

  return <canvas ref={canvasRef} className={styles.liquidReveal} aria-hidden="true"
    data-testid="intro-liquid-reveal" data-active="false" />;
}
