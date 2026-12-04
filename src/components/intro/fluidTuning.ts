/** Shared timing in real seconds; the solver advances more slowly than input. */
export const fluidTuning = {
  settleSeconds: 6.5,
  fadeStart: 1.2,
  trailSeconds: 3.2,
  simulationSpeed: .9, // livelier, water-like (was .6)
  focusFollow: 5,
  velocityImpulse: 20,
  maximumImpulse: 450,
} as const;
