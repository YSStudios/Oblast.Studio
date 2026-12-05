"use client";

import { type RefObject, useEffect, useId, useRef } from "react";
import { cutoutIdle, cutoutIdleTransform } from "./cutoutIdle";
import { introEffects, subscribeIntroEffects } from "./introEffects";
import { restPlateEdgePx } from "./restLook";
import { obSymbolPath } from "./obSymbol";

// First paint (before the idle loop runs) already shows the enlarged cutout.
const RESTING = cutoutIdleTransform(cutoutIdle(0, 0));

/**
 * Exact original SVG remains the resting/fallback mask and source of truth.
 * At rest the cutout drifts and breathes gently (cutoutIdle); the fluid
 * compositor applies the same motion, so hover takes over without a jump.
 */
export function LogoHoverMask({ active, progressRef }: { active: boolean; progressRef?: RefObject<number> }) {
  const id = useId();
  const contourRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);

  useEffect(() => {
    const contour = contourRef.current;
    if (!contour) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let deviation = "";
    // Same gaussian edge as the fluid compositor (`hoverLook.restEdge`, gated by
    // the rest blur effect), in viewBox units — the mask stretches 100×100 to the box.
    const syncBlur = () => {
      const svg = svgRef.current, blur = blurRef.current;
      if (!svg || !blur || !svg.clientWidth || !svg.clientHeight) return;
      const edge = restPlateEdgePx();
      const next = edge <= 0
        ? "0 0"
        : `${(edge * 100 / svg.clientWidth).toFixed(4)} ${(edge * 100 / svg.clientHeight).toFixed(4)}`;
      if (next !== deviation) { deviation = next; blur.setAttribute("stdDeviation", next); }
    };
    const offEffects = subscribeIntroEffects(syncBlur);
    if (still) { syncBlur(); return () => { offEffects(); }; }
    const tick = () => {
      const progress = progressRef?.current ?? 0;
      syncBlur();
      // Keep running for the life of the intro (scrolling back up must find it
      // still breathing); past the zoom the drift is zero, so skip the write.
      if (progress < 0.46) {
        const idle = introEffects.idleDrift ? cutoutIdle(performance.now(), progress) : cutoutIdle(0, 0);
        contour.setAttribute("transform", cutoutIdleTransform(idle));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      offEffects();
    };
  }, [progressRef]);

  return <svg ref={svgRef} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none"
    aria-hidden="true" data-testid="intro-logo-mask" data-hover-state={active ? "active" : "idle"}>
    <defs>
      <filter id={`${id}-edge`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feGaussianBlur ref={blurRef} stdDeviation="0.35 0.45" />
      </filter>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100" style={{ maskType: "luminance" }}>
        <rect width="100" height="100" fill="white" />
        <g filter={`url(#${id}-edge)`}>
          <g ref={contourRef} data-testid="intro-logo-contour" transform={RESTING}>
            <g transform="translate(10 31.1) scale(0.153846)"><path fill="black" fillRule="evenodd" d={obSymbolPath} /></g>
          </g>
        </g>
      </mask>
    </defs>
    <rect width="100" height="100" fill="white" mask={`url(#${id})`} />
  </svg>;
}
