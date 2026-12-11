"use client";

import { type RefObject, useEffect, useId, useRef } from "react";
import { cutoutIdle, cutoutTransform } from "./cutoutIdle";
import { introEffects, introLook, subscribeIntroEffects } from "./introEffects";
import { obSymbolPath } from "./obSymbol";

// First paint (before the idle loop runs) already shows the enlarged cutout.
const RESTING = cutoutTransform(cutoutIdle(0, 0), 0);

export function LogoMask({ progressRef }: { progressRef: RefObject<number> }) {
  const id = useId();
  const contourRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);

  useEffect(() => {
    const contour = contourRef.current;
    if (!contour) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let deviation = "0 0";
    let transform = RESTING;
    // The inset viewBox scales uniformly to fit the viewport.
    const syncBlur = () => {
      const blur = blurRef.current;
      if (!blur) return;
      const edge = introEffects.softEdge ? introLook.restEdge : 0;
      const svg = svgRef.current;
      const scale = edge > 0 && svg ? Math.min(svg.clientWidth / 100, svg.clientHeight / 75) : 0;
      const next = scale > 0 ? (edge / scale).toFixed(4) : "0 0";
      if (next === deviation) return;
      deviation = next;
      blur.setAttribute("stdDeviation", next);
      if (scale > 0) contour.setAttribute("filter", `url(#${id}-edge)`);
      else contour.removeAttribute("filter");
    };
    const offEffects = subscribeIntroEffects(syncBlur);
    if (still) { syncBlur(); return () => { offEffects(); }; }
    const tick = () => {
      const progress = progressRef.current;
      syncBlur();
      if (progress < 0.46) {
        const idle = cutoutIdle(introEffects.idleDrift ? performance.now() : 0, progress);
        const next = cutoutTransform(idle, progress);
        if (next !== transform) {
          transform = next;
          contour.setAttribute("transform", next);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      offEffects();
    };
  }, [id, progressRef]);

  return <svg ref={svgRef} width="100%" height="100%"
    aria-hidden="true" data-testid="intro-logo-mask">
    <defs>
      <filter id={`${id}-edge`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feGaussianBlur ref={blurRef} stdDeviation="0 0" />
      </filter>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%" style={{ maskType: "luminance" }}>
        <rect width="100%" height="100%" fill="white" />
        <svg width="100%" height="100%" viewBox="0 12.5 100 75" preserveAspectRatio="xMidYMid meet">
          <g ref={contourRef} data-testid="intro-logo-contour" transform={RESTING}>
            <g transform="translate(10 31.1) scale(0.153846)"><path fill="black" fillRule="evenodd" d={obSymbolPath} /></g>
          </g>
        </svg>
      </mask>
    </defs>
    <rect width="100%" height="100%" fill="white" mask={`url(#${id})`} />
  </svg>;
}
