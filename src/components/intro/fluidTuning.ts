/** Shared timing in real seconds; the solver advances more slowly than input. */
export const fluidTuning = {
  settleSeconds: 3.0,
  fadeStart: .65,
  trailSeconds: 1.65,
  simulationSpeed: .9, // livelier, water-like (was .6)
  focusFollow: 5,
  velocityImpulse: 20,
  maximumImpulse: 450,
} as const;
