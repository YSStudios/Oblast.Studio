// Gentle idle movement for the resting OB cutout: a slow, organic drift plus a
// faint breathing scale, in the mask SVG's 100×100 viewBox units.
//
// Shared by the resting SVG (LogoHoverMask applies it) and the fluid
// compositor (fluidMaskFragment applies the inverse to its shape lookup), so
// when hover hands the cutout to the compositor the shape doesn't jump.
// Both evaluate it from performance.now() and the same scroll progress.

/** Logo centre in viewBox units: translate(10 31.1) scale(0.153846) of 520×246. */
export const CUTOUT_CENTER = { x: 50, y: 31.1 + (246 * 0.153846) / 2 } as const;

export type CutoutIdle = { x: number; y: number; scale: number };

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function cutoutIdle(timeMs: number, progress: number): CutoutIdle {
  const t = timeMs / 1000;
  // Ease in after load; ease out as soon as scrolling starts, because the
  // scroll zoom (up to 25×) would magnify any drift into swimming.
  const amount = smoothstep(0, 1.6, t) * (1 - smoothstep(0.02, 0.12, progress));
  // Incommensurate sine pairs: never visibly repeats, never jerks.
  const x = (Math.sin(t * 0.42) * 0.5 + Math.sin(t * 0.19 + 1.3) * 0.3) * amount;
  const y = (Math.sin(t * 0.33 + 0.7) * 0.6 + Math.sin(t * 0.14 + 2.1) * 0.35) * amount;
  const scale = 1 + Math.sin(t * 0.27 + 0.4) * 0.007 * amount;
  return { x, y, scale };
}

/** SVG transform for the cutout group (about the logo centre). */
export function cutoutIdleTransform({ x, y, scale }: CutoutIdle) {
  const { x: cx, y: cy } = CUTOUT_CENTER;
  return `translate(${(x + cx).toFixed(3)} ${(y + cy).toFixed(3)}) scale(${scale.toFixed(5)}) translate(${-cx} ${-cy.toFixed(3)})`;
}
