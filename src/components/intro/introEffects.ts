export const introEffectDefaults = {
  idleDrift: true,
  pageGrain: false,
  softEdge: false,
};

export const introLookDefaults = { restEdge: 7, pageGrain: 0.14 };
export const introLook = { ...introLookDefaults };

export type IntroEffects = typeof introEffectDefaults;

export const introEffects: IntroEffects = { ...introEffectDefaults };

const listeners = new Set<() => void>();

export function subscribeIntroEffects(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setIntroEffect<K extends keyof IntroEffects>(key: K, value: IntroEffects[K]) {
  if (introEffects[key] === value) return;
  introEffects[key] = value;
  listeners.forEach((listener) => listener());
}
