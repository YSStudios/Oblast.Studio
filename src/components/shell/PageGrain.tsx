"use client";

import type { CSSProperties } from "react";
import { useSyncExternalStore } from "react";
import { introEffectDefaults, introEffects, subscribeIntroEffects } from "@/components/intro/introEffects";
import styles from "./PageGrain.module.scss";

const grainEnabled = () => introEffects.pageGrain;
const grainEnabledServer = () => introEffectDefaults.pageGrain;

// Fine monochrome film grain, rasterised once by the browser from an SVG noise
// tile (stretched to full contrast, opaque). The layer is jumped around at
// ~12 Hz with a stepped transform, which the compositor handles without
// repainting the page — no JS, no canvas, no per-frame work.
const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220">
<filter id="g" x="0" y="0">
<feTurbulence type="fractalNoise" baseFrequency=".88" numOctaves="3" stitchTiles="stitch"/>
<feColorMatrix type="saturate" values="0"/>
<feComponentTransfer>
<feFuncR type="linear" slope="2.4" intercept="-.7"/>
<feFuncG type="linear" slope="2.4" intercept="-.7"/>
<feFuncB type="linear" slope="2.4" intercept="-.7"/>
<feFuncA type="linear" slope="0" intercept="1"/>
</feComponentTransfer>
</filter>
<rect width="100%" height="100%" filter="url(#g)"/>
</svg>`;

const grainImage = `url("data:image/svg+xml,${encodeURIComponent(tile)}")`;

/** Animated grain across the whole page (intro included), under the cursor. */
export function PageGrain() {
  const on = useSyncExternalStore(subscribeIntroEffects, grainEnabled, grainEnabledServer);
  if (!on) return null;
  return (
    <div
      className={styles.grain}
      data-page-grain
      aria-hidden="true"
      style={{ "--grain-image": grainImage } as CSSProperties}
    />
  );
}
