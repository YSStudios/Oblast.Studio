"use client";

import { type RefObject, useEffect, useId, useRef } from "react";
import { cutoutIdle, cutoutIdleTransform } from "./cutoutIdle";
import { obSymbolPath } from "./obSymbol";

/**
 * Exact original SVG remains the resting/fallback mask and source of truth.
 * At rest the cutout drifts and breathes gently (cutoutIdle); the fluid
 * compositor applies the same motion, so hover takes over without a jump.
 */
export function LogoHoverMask({ active, progressRef }: { active: boolean; progressRef?: RefObject<number> }) {
  const id = useId();
  const contourRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const contour = contourRef.current;
    if (!contour) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const tick = () => {
      const progress = progressRef?.current ?? 0;
      // Keep running for the life of the intro (scrolling back up must find it
      // still breathing); past the zoom the drift is zero, so skip the write.
      if (progress < 0.46) contour.setAttribute("transform", cutoutIdleTransform(cutoutIdle(performance.now(), progress)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progressRef]);

  return <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"
    aria-hidden="true" data-testid="intro-logo-mask" data-hover-state={active ? "active" : "idle"}>
    <defs>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100" style={{ maskType: "luminance" }}>
        <rect width="100" height="100" fill="white" />
        <g ref={contourRef} data-testid="intro-logo-contour">
          <g transform="translate(10 31.1) scale(0.153846)"><path fill="black" fillRule="evenodd" d={obSymbolPath} /></g>
        </g>
      </mask>
    </defs>
    <rect width="100" height="100" fill="white" mask={`url(#${id})`} />
  </svg>;
}
