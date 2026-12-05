/** Shared timing / solver energy. Mutated by the Intro tune panel. */
export const fluidTuningDefaults = {
  settleSeconds: 3.5, // was 6.5 — shorter GPU settle after pointer leaves
  fadeStart: 0.8,
  trailSeconds: 3.2, // baked into the hover shader — needs a reload to apply
  simulationSpeed: 0.85,
  focusFollow: 5,
  velocityImpulse: 20,
  maximumImpulse: 450,
};

export type FluidTuning = typeof fluidTuningDefaults;

export const fluidTuning: FluidTuning = { ...fluidTuningDefaults };
