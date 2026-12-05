// Master switches for whole intro effect groups. Mutated by the tune panel;
// read every frame by FluidLogoMask / LogoHoverMask / PageGrain.

export const introEffectDefaults = {
  fluidHover: true, // GPU fluid + hover compositor (SVG mask stays if off)
  sceneWarp: true, // hover warps/blurs the 3D scene; off = only the white mask/heat moves
  heat: true, // colour rim / trails on the cutout
  hoverSmear: true, // directional smear around the cursor
  restBlur: true, // soft blur amount through the cutout when the lens pass runs
  restBlurAlways: false, // keep rest blur painted every frame (canvas keeps ticking · mid cost)
  pageGrain: true, // site-wide CSS grain
  idleDrift: true, // resting cutout drift / breath
};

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
