import { introEffects } from "./introEffects";

const HISTORY = 96;

/** Live intro GPU/frame stats — written by FluidLogoMask, read by the tune panel. */
export const introPerf = {
  frameMs: 0,
  fps: 0,
  smoothedMs: 16.7,
  fluidActive: false,
  lastSampleAt: 0,
  history: new Float32Array(HISTORY),
  cursor: 0,
  filled: 0,
};

/** Call once per WebGL frame from the intro compositor. */
export function sampleIntroPerf(frameDeltaSec: number, fluidActive: boolean) {
  const ms = Math.min(120, Math.max(0, frameDeltaSec * 1000));
  introPerf.frameMs = ms;
  introPerf.fps = ms > 0.1 ? 1000 / ms : 0;
  introPerf.smoothedMs += (ms - introPerf.smoothedMs) * 0.15;
  introPerf.fluidActive = fluidActive;
  introPerf.lastSampleAt = performance.now();
  introPerf.history[introPerf.cursor] = ms;
  introPerf.cursor = (introPerf.cursor + 1) % HISTORY;
  introPerf.filled = Math.min(HISTORY, introPerf.filled + 1);
}

export type CostPart = { id: string; label: string; cost: number; active: boolean };

/** Weighted estimate of the current effect stack (not a profiler — a budget guide). */
export function estimateIntroCost(): { score: number; max: number; grade: string; parts: CostPart[] } {
  const parts: CostPart[] = [];
  const add = (id: string, label: string, cost: number, active: boolean) => {
    parts.push({ id, label, cost, active });
  };

  add("idleDrift", "idle drift", 2, introEffects.idleDrift);
  add("pageGrain", "page grain", 2, introEffects.pageGrain);
  add("restBlur", "rest blur", 3, introEffects.restBlur);
  add("restBlurAlways", "rest blur always", 12, introEffects.restBlurAlways && introEffects.restBlur);

  const fluidOn = introEffects.fluidHover;
  const fluidHot = fluidOn && introPerf.fluidActive;
  add("fluidHover", fluidHot ? "fluid hover (active)" : "fluid hover (armed)", fluidHot ? 40 : fluidOn ? 6 : 0, fluidOn);
  add("heat", "heat / trails", 5, fluidOn && introEffects.heat);
  add("sceneWarp", "warp 3D scene", 14, fluidOn && introEffects.sceneWarp);
  add("hoverSmear", "hover smear", 16, fluidOn && introEffects.hoverSmear && introEffects.sceneWarp);

  const score = parts.reduce((sum, part) => sum + (part.active ? part.cost : 0), 0);
  const max = 100;
  const grade = score < 18 ? "light" : score < 40 ? "moderate" : score < 65 ? "heavy" : "max";
  return { score, max, grade, parts };
}
