"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { IntroBoundary } from "@/components/intro/IntroBoundary";
import { liquidPresets, modeIndex, type LiquidMode, type LiquidSettings } from "@/components/intro/liquidPresets";
import type { LiquidPlayback } from "@/components/intro/LiquidMask";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import styles from "./LiquidMaskLab.module.scss";

const IntroScene = dynamic(() => import("@/components/intro/IntroScene").then((m) => m.IntroScene), { ssr: false });
const sliders: { key: keyof Omit<LiquidSettings, "mode" | "shape">; label: string; min: number; max: number; step: number }[] = [
  { key: "amplitude", label: "Amplitude (px)", min: 0, max: 60, step: 1 },
  { key: "band", label: "Edge band (px)", min: 4, max: 100, step: 1 },
  { key: "duration", label: "Duration (s)", min: .4, max: 3, step: .05 },
  { key: "speed", label: "Noise speed", min: .1, max: 3, step: .1 },
  { key: "noiseScale", label: "Noise scale (px)", min: 8, max: 160, step: 1 },
  { key: "radius", label: "Corner radius (px)", min: 0, max: 100, step: 1 },
  { key: "impulse", label: "Pointer impulse", min: 0, max: 60, step: 1 },
  { key: "decay", label: "Wake decay (s)", min: .05, max: .65, step: .01 },
];

export function LiquidMaskLab() {
  const reduced = useReducedMotion();
  const [settings, setSettings] = useState(liquidPresets.seal.settings);
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState(0);
  const [debug, setDebug] = useState(0);
  const [split, setSplit] = useState(false);
  const [pattern, setPattern] = useState(false);
  const [background, setBackground] = useState("#ffffff");
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const playback = useRef<LiquidPlayback>({ time: 0, playing: false });
  const progress = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const handleReady = useCallback(() => setReady(true), []);
  const handleFailure = useCallback(() => setFailed(true), []);
  const wake = useCallback(() => stage.current?.querySelector("canvas")?.dispatchEvent(new Event("intro:invalidate")), []);

  useEffect(() => {
    playback.current = { time: reduced ? settings.duration : 0, playing: ready && !reduced && !paused };
    wake();
    // A new preset / replay starts a new run. Pause is handled separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ready, reduced]);

  useEffect(() => {
    playback.current.playing = ready && !paused && !reduced;
    if (reduced) playback.current.time = settings.duration;
    wake();
  }, [paused, reduced, ready, settings.duration, wake]);

  useEffect(() => {
    const id = window.setInterval(() => setTime(playback.current.time), 100);
    return () => window.clearInterval(id);
  }, []);

  const replay = () => {
    playback.current.time = reduced ? settings.duration : 0;
    setPaused(false); setRun((n) => n + 1);
  };
  const selectPreset = (mode: LiquidMode) => { setSettings({ ...liquidPresets[mode].settings }); replay(); };
  const exportPreset = () => {
    const { mode, shape, ...numbers } = settings;
    const blob = new Blob([JSON.stringify({ mode: modeIndex(mode), shape: ["rounded", "rectangle", "logo"].indexOf(shape), ...numbers }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `oblast-liquid-${mode}.json`; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return <div className={styles.lab}>
    <header className={styles.header}>
      <h1>Liquid edge mask</h1>
      <p>The live intro scene, revealed through a temporary liquid contour.</p>
      <Link href="/">Back to the intro</Link>
    </header>
    <div className={styles.preview} ref={stage} data-testid="liquid-preview">
      {failed ? <p className={styles.failure}>WebGL is unavailable. The website falls back to its clean content.</p> :
        <IntroBoundary onFailure={handleFailure}>
          <IntroScene liquidRun={run} progressRef={progress} onReady={handleReady} onFailure={handleFailure}
            testPattern={pattern}
            liquid={{ settings, playback, debug, split, background }} />
        </IntroBoundary>}
      {split ? <span className={styles.splitLine} aria-hidden="true">Original / Masked</span> : null}
    </div>
    <aside className={styles.controls} aria-label="Liquid mask controls">
      <label>Preset<select value={settings.mode} onChange={(e) => selectPreset(e.target.value as LiquidMode)}>
        {Object.entries(liquidPresets).map(([key, preset]) => <option key={key} value={key}>{preset.label}</option>)}
      </select></label>
      <label>Silhouette<select value={settings.shape} onChange={(e) => setSettings({ ...settings, shape: e.target.value as LiquidSettings["shape"] })}>
        <option value="rounded">Rounded rectangle</option><option value="rectangle">Rectangle</option><option value="logo">OB symbol</option>
      </select></label>
      <div className={styles.buttons}>
        <button onClick={replay}>Replay</button>
        <button onClick={() => setPaused((p) => !p)} aria-pressed={paused}>{paused ? "Play" : "Pause"}</button>
        <button onClick={exportPreset}>Export JSON</button>
      </div>
      <label>Time <output>{Math.min(time, settings.duration).toFixed(2)} s</output>
        <input type="range" aria-label="Time" min="0" max={settings.duration} step=".01"
          value={Math.min(time, settings.duration)} disabled={settings.mode === "wake" || reduced}
          onChange={(e) => { const t = +e.target.value; setPaused(true); playback.current = { time: t, playing: false }; setTime(t); wake(); }} />
      </label>
      {sliders.map(({ key, label, min, max, step }) => <label key={key}>{label}<output>{settings[key]}</output>
        <input type="range" min={min} max={max} step={step} value={settings[key]}
          disabled={(key === "impulse" || key === "decay") && settings.mode !== "wake"}
          onChange={(e) => setSettings({ ...settings, [key]: +e.target.value })} />
      </label>)}
      <label>Debug view<select value={debug} onChange={(e) => setDebug(+e.target.value)}>
        <option value="0">Scene</option><option value="1">Alpha</option><option value="2">Signed distance</option>
      </select></label>
      <label>Plate color<input type="color" value={background} onChange={(e) => setBackground(e.target.value)} /></label>
      <label className={styles.checkbox}><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />Original / processed split</label>
      <label className={styles.checkbox}><input type="checkbox" checked={pattern} onChange={(e) => setPattern(e.target.checked)} />Checkerboard and text</label>
      {reduced ? <p>Reduced motion is enabled. The clean final mask is shown.</p> : null}
      {settings.mode === "wake" ? <p>Move near the contour during the reveal. Uses eight analytic splats; replay resets them. Scrubbing is disabled because pointer history is live.</p> : null}
      {settings.shape === "logo" ? <p>Logo amplitude and band are capped to preserve its strokes and counters.</p> : null}
      <p>Band limits amplitude automatically. Fluid simulation is not enabled; no fluid render targets are allocated.</p>
    </aside>
  </div>;
}
