// Live-tunable look of the hovered cutout. Mutated by the `?debug` panel
// (IntroDebugPanel) and read every active frame by FluidLogoMask, so values
// apply immediately without re-creating shaders.

export const hoverLookDefaults = {
  // Water
  refraction: 0.007, // scene/edge shift per px/s of flow
  refractionLimit: 240, // px/s where the shift starts to saturate
  shapeFlow: 0.12, // how much the fluid itself pushes the outline (kept low to avoid jaggies)
  exitWobble: 0.35, // the bulge breathes this much as the hover eases out
  lens: 0.22, // magnifying bulge under the cursor
  swell: 0, // px the cutout grows while hovered (0 = same shape as at rest)
  // Lens blur look (the rest values are shared by the resting SVG, so hover
  // and rest have the same shape and blur)
  restBlur: 0.5, // px scene blur inside the cutout (not the plate silhouette)
  // Softened down from the authored ~7px (LogoHoverMask's feGaussianBlur follows this).
  restEdge: 3, // px gaussian edge softness for SVG + fluid plate silhouette
  sceneLens: 0.35, // magnification of the scene inside the cutout near the cursor
  smearRadius: 1.3, // × the hover radius: how far the smear reaches
  smearFalloff: 2.2, // width of the smear's soft outer tail (× reach)
  smearHold: 0.2, // s the pointer counts as still moving after it stops
  smearIn: 0.35, // s ease-in time constant (higher = slower build)
  smearOut: 1.1, // s ease-out time constant (higher = longer glide out)
  hoverSmear: 0.25, // radial smear of the scene around the cursor's bulge
  smearDispersion: 0.06, // faint R/B spread in the hover smear (high = rainbow lines)
  colorRamp: 5, // how quickly the colour comes in with the fluid (higher = sooner)
  innerBlur: 0.08, // how much of the lens blur shows even when the water is still
  hoverBlur: 2, // px of scene blur through the moving water
  chroma: 0, // px RGB split of the scene in the moving water
  edgeSoftness: 1.5, // px of extra edge blur while active
  // Heat colour
  heatWidth: 26, // px band width, outside the edge
  heatOpacity: 0.5,
  heatReach: 0.85, // how far from the cursor the colour reaches
  scrollGlow: 0.6, // extra colour brightness at scroll speed
  edgeChroma: 0.5, // px RGB fringe on the outline while active
  scrollHeat: 0.6, // extra colour intensity as scrolling progresses
  heatBlur: 1.25, // >1 = softer gaussian falloff (less banding)
  trailOpacity: 0.22, // colour left in the fluid's wake on the plate
  trailReach: 1.0, // how far (× band width) the wake colour spreads from the edge
  trailFade: 0.4, // dye dissipation per second (lower = longer trails)
  dither: 4, // ±levels of 8-bit noise against banding
  heatGrain: 0.05, // film grain inside the colour
  scrollNoise: 1, // extra grain at scroll speed (× ~0.14 in the colour)
  // Page
  pageGrain: 0.14,
};

export type HoverLook = typeof hoverLookDefaults;

export const hoverLook: HoverLook = { ...hoverLookDefaults };
