// Gentle idle movement for the resting OB cutout: a slow, organic drift plus a
// faint breathing scale, in the mask SVG's 100×100 viewBox units.

/** Logo centre in viewBox units: translate(10 31.1) scale(0.153846) of 520×246. */
export const CUTOUT_CENTER = { x: 50, y: 31.1 + (246 * 0.153846) / 2 } as const;

/**
 * Base enlargement of the cutout, about the scroll zoom's pivot (54%, 50%):
 * scaling about the same point the zoom uses keeps the zoom aimed at the OB
 * bridge.
 */
export const CUTOUT_SCALE = 1.14;
export const CUTOUT_PIVOT = { x: 54, y: 50 } as const;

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
  const driftX = (Math.sin(t * 0.42) * 1.1 + Math.sin(t * 0.19 + 1.3) * 0.65) * amount;
  const driftY = (Math.sin(t * 0.33 + 0.7) * 1.25 + Math.sin(t * 0.14 + 2.1) * 0.7) * amount;
  const breath = 1 + Math.sin(t * 0.27 + 0.4) * 0.016 * amount;
  // Fold the base scale about the pivot into the single scale-about-centre
  // transform: m = (q - c)·b·br + c + t + (p - c)·br·(1 - b).
  const b = CUTOUT_SCALE, { x: cx, y: cy } = CUTOUT_CENTER, { x: px, y: py } = CUTOUT_PIVOT;
  return {
    x: driftX + (px - cx) * breath * (1 - b),
    y: driftY + (py - cy) * breath * (1 - b),
    scale: b * breath,
  };
}

/** Scale the vector path through the bridge between O and B, in SVG units. */
export function cutoutTransform({ x, y, scale }: CutoutIdle, progress: number) {
  const { x: cx, y: cy } = CUTOUT_CENTER;
  const { x: px, y: py } = CUTOUT_PIVOT;
  const zoom = Math.pow(22, smoothstep(0.008, 0.207, progress));
  const tx = px + (x + cx - px) * zoom;
  const ty = py + (y + cy - py) * zoom;
  return `translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${(scale * zoom).toFixed(5)}) translate(${-cx} ${-cy.toFixed(3)})`;
}
