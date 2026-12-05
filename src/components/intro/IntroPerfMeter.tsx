"use client";

import { useEffect, useRef } from "react";
import { estimateIntroCost, introPerf } from "./introPerf";
import styles from "./IntroPerfMeter.module.scss";

const IDLE_AFTER_MS = 250;

/** Live frame-time sparkline + estimated effect-budget meter for the tune panel. */
export function IntroPerfMeter() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const gradeRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const partsRef = useRef<HTMLUListElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const historyLen = introPerf.history.length;

    let raf = 0;
    const paint = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const stale = performance.now() - introPerf.lastSampleAt > IDLE_AFTER_MS;
      const budget = 1000 / 60;
      // 60fps guide
      ctx.strokeStyle = "#2f2f2c";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      const y60 = height - (budget / 50) * height;
      ctx.moveTo(0, y60);
      ctx.lineTo(width, y60);
      ctx.stroke();
      ctx.setLineDash([]);

      const n = introPerf.filled;
      if (n > 1) {
        ctx.beginPath();
        ctx.strokeStyle = stale ? "#5a5a55" : "#b8ff0c";
        ctx.lineWidth = 1.25;
        for (let i = 0; i < n; i++) {
          const index = (introPerf.cursor - n + i + historyLen) % historyLen;
          const ms = introPerf.history[index];
          const x = (i / Math.max(1, n - 1)) * width;
          const y = height - Math.min(1, ms / 50) * height;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      if (fpsRef.current) {
        if (stale || introPerf.filled === 0) fpsRef.current.textContent = "canvas idle";
        else fpsRef.current.textContent = `${introPerf.smoothedMs.toFixed(1)} ms · ${Math.min(240, introPerf.fps).toFixed(0)} fps`;
      }

      const cost = estimateIntroCost();
      if (fillRef.current) fillRef.current.style.width = `${Math.min(100, (cost.score / cost.max) * 100)}%`;
      if (gradeRef.current) gradeRef.current.textContent = `${cost.score}/${cost.max} ${cost.grade}`;
      if (partsRef.current) {
        partsRef.current.innerHTML = cost.parts
          .filter((part) => part.cost > 0)
          .map((part) => `<li class="${part.active ? styles.partOn : ""}"><span class="${styles.partRow}"><span>${part.active ? "●" : "○"} ${part.label}</span><span>+${part.cost}</span></span></li>`)
          .join("");
      }
      if (hintRef.current) {
        hintRef.current.textContent = stale
          ? "Graph updates when the intro WebGL loop ticks (hover / rest blur always / scroll)."
          : "Green = frame time. Guide ≈ 16.7 ms (60 fps). Budget is a weighted estimate.";
      }

      raf = requestAnimationFrame(paint);
    };

    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={styles.meter} data-native-cursor>
      <div className={styles.head}>
        <span className={styles.title}>Performance</span>
        <span ref={fpsRef} className={styles.live}>canvas idle</span>
      </div>
      <canvas ref={canvasRef} className={styles.graph} aria-label="Intro frame time graph" />
      <div className={styles.budget}>
        <div className={styles.barTrack} aria-hidden="true">
          <div ref={fillRef} className={styles.barFill} />
        </div>
        <span ref={gradeRef} className={styles.grade}>0/100 light</span>
      </div>
      <ul ref={partsRef} className={styles.parts} />
      <p ref={hintRef} className={styles.hint} />
    </div>
  );
}
