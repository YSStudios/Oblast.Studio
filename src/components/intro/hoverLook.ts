// Live-tunable look of the hovered cutout. Mutated by the `?debug` panel
// (IntroDebugPanel) and read every active frame by FluidLogoMask, so values
// apply immediately without re-creating shaders.

export const hoverLookDefaults = {
  // Water
  refraction: 0.012, // scene/edge shift per px/s of flow
  refractionLimit: 240, // px/s where the shift starts to saturate
  shapeFlow: 0.2, // how much the fluid itself pushes the outline (lens does the rest)
  exitWobble: 0.35, // the bulge breathes this much as the hover eases out
  lens: 0.4, // magnifying bulge under the cursor
  swell: 0, // px the cutout grows while hovered (0 = same shape as at rest)
  // Lens blur look (the rest values are shared by the resting SVG, so hover
  // and rest have the same shape and blur)
  restBlur: 1, // px scene blur inside the cutout at rest and hovered
  restEdge: 1.2, // px gaussian edge softness at rest and hovered
  sceneLens: 0.65, // magnification of the scene inside the cutout near the cursor
  smearRadius: 1.3, // × the hover radius: how far the smear reaches
  smearFalloff: 2.2, // width of the smear's soft outer tail (× reach)
  smearHold: 0.2, // s the pointer counts as still moving after it stops
  smearIn: 0.35, // s ease-in time constant (higher = slower build)
  smearOut: 1.1, // s ease-out time constant (higher = longer glide out)
  hoverSmear: 0.5, // radial smear of the scene around the cursor's bulge
  smearDispersion: 0.06, // faint R/B spread in the hover smear (high = rainbow lines)
  colorRamp: 5, // how quickly the colour comes in with the fluid (higher = sooner)
  innerBlur: 0.08, // how much of the lens blur shows even when the water is still
  hoverBlur: 4, // px of scene blur through the moving water
  chroma: 0, // px RGB split of the scene in the moving water
  edgeSoftness: 3, // px of extra edge blur while active
  // Heat colour
  heatWidth: 26, // px band width, outside the edge
  heatOpacity: 1,
  heatReach: 0.85, // how far from the cursor the colour reaches
  scrollGlow: 1.2, // extra colour brightness at scroll speed
  edgeChroma: 1.2, // px RGB fringe on the outline while active
  scrollHeat: 1.2, // extra colour intensity as scrolling progresses
  heatBlur: 1.25, // >1 = softer gaussian falloff (less banding)
  trailOpacity: 0.45, // colour left in the fluid's wake on the plate
  trailReach: 1.0, // how far (× band width) the wake colour spreads from the edge
  trailFade: 0.4, // dye dissipation per second (lower = longer trails)
  dither: 4, // ±levels of 8-bit noise against banding
  heatGrain: 0.05, // film grain inside the colour
  scrollNoise: 1, // extra grain at scroll speed (× ~0.14 in the colour)
  // Page
  sceneLensBlur: 0, // legacy top/bottom blur (replaced by the edge smear)
  edgeBlur: 0.22, // edge lens smear strength (sphere-gallery style)
  edgeRadius: 0.3, // clear zone radius from the centre (UV)
  edgeSmooth: 0.5, // how gradually the smear ramps in
  edgeDispersion: 0.12, // R/B spread inside the smear
  motionBlur: 0.35, // extra smear at scroll speed
  pageGrain: 0.14,
};

export type HoverLook = typeof hoverLookDefaults;

export const hoverLook: HoverLook = { ...hoverLookDefaults };
