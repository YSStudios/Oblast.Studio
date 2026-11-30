export type LiquidMode = "seal" | "ink" | "ripple" | "wake" | "logo" | "sweep";
export type LiquidShape = "rounded" | "rectangle" | "logo";
export type LiquidSettings = {
  mode: LiquidMode;
  shape: LiquidShape;
  amplitude: number;
  band: number;
  duration: number;
  radius: number;
  speed: number;
  noiseScale: number;
  impulse: number;
  decay: number;
};

const base: LiquidSettings = {
  mode: "seal", shape: "rounded", amplitude: 26, band: 64,
  duration: 1.25, radius: 18, speed: 1, noiseScale: 85, impulse: 20, decay: 0.24,
};

export const liquidPresets: Record<LiquidMode, { label: string; settings: LiquidSettings }> = {
  seal: { label: "A — Liquid seal", settings: base },
  ink: { label: "B — Ink bloom", settings: { ...base, mode: "ink", amplitude: 42, duration: 1.5, noiseScale: 34 } },
  ripple: { label: "C — Elastic ripple", settings: { ...base, mode: "ripple", amplitude: 18, duration: 0.95 } },
  wake: { label: "D — Viscous wake (analytic)", settings: { ...base, mode: "wake", amplitude: 32, duration: 1.25 } },
  logo: { label: "E — Logo liquefaction", settings: { ...base, mode: "logo", shape: "logo", amplitude: 10, band: 14, duration: 1.1 } },
  sweep: { label: "F — Directional sweep", settings: { ...base, mode: "sweep", amplitude: 30, duration: 1.35 } },
};

export const defaultLiquidSettings = base;
export const modeIndex = (mode: LiquidMode) => ["seal", "ink", "ripple", "wake", "logo", "sweep"].indexOf(mode);

export function liquidEnvelope(time: number, duration: number) {
  const t = Math.min(1, Math.max(0, time / duration));
  const smooth = (a: number, b: number, x: number) => {
    const p = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return p * p * (3 - 2 * p);
  };
  return { progress: smooth(0, 0.656, t), energy: smooth(0, 0.096, t) * (1 - smooth(0.384, 1, t)) };
}
