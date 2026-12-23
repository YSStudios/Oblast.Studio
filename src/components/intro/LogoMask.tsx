"use client";

import { type RefObject, useEffect, useId, useRef } from "react";
import { cutoutIdle, cutoutTransform } from "./cutoutIdle";
import { createEdgeHeat, HEAT_STAMPS } from "./edgeHeat";
import { createCutoutMorph } from "./cutoutMorph";
import { introEffects, introLook, subscribeIntroEffects } from "./introEffects";
import { obSymbolPath } from "./obSymbol";

// First paint (before the idle loop runs) already shows the enlarged cutout.
const RESTING = cutoutTransform(cutoutIdle(0, 0), 0);

export function LogoMask({ stageRef, progressRef }: {
  stageRef: RefObject<HTMLDivElement | null>;
  progressRef: RefObject<number>;
}) {
  const id = useId();
  const pathRef = useRef<SVGPathElement>(null);
  const contourRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const heatRef = useRef<SVGGElement>(null);
  const heatMaskRef = useRef<SVGMaskElement>(null);
  const heatContourRef = useRef<SVGGElement>(null);
  const blurRef = useRef<SVGFEGaussianBlurElement>(null);

  useEffect(() => {
    const contour = contourRef.current;
    const path = pathRef.current;
    const stage = stageRef.current;
    const heatStroke = heatRef.current;
    const heatMask = heatMaskRef.current;
    const heatContour = heatContourRef.current;
    if (!contour || !path || !stage || !heatStroke || !heatMask || !heatContour) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let lastFrame = performance.now();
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
    const morph = createCutoutMorph();
    const heat = createEdgeHeat(heatMask, heatStroke);
    let previous: PointerEvent | undefined;
    let renderedPath = obSymbolPath;
    const leave = () => { previous = undefined; };
    const move = (event: PointerEvent) => {
      if (!event.isPrimary || progressRef.current >= .2 || (event.target instanceof Element && event.target.closest("a, button"))) {
        leave();
        return;
      }

      const last = previous;
      previous = event;
      if (!last) return;
      // A dropped frame can coalesce several pointer samples. Keep the edge
      // response, but damp the impulse instead of treating it as a fast swipe.
      const strength = Math.min(1, 80 / Math.max(1, event.timeStamp - last.timeStamp));
      const matrix = path.getScreenCTM();
      if (!matrix) return;
      const inverse = matrix.inverse();
      const current = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
      const before = new DOMPoint(last.clientX, last.clientY).matrixTransform(inverse);
      if (morph.push(current.x, current.y, (current.x - before.x) * strength, (current.y - before.y) * strength)) {
        heat.stamp(current.x, current.y, performance.now());
      }
    };

    stage.addEventListener("pointermove", move, { passive: true });
    stage.addEventListener("pointerleave", leave);
    stage.addEventListener("pointercancel", leave);
    const tick = (now: number) => {
      const progress = progressRef.current;
      const dt = Math.max(0, Math.min((now - lastFrame) / 1000, .25));
      lastFrame = now;
      const amplitude = Math.min(1, Math.max(0, (.085 - progress) / .07));
      heat.paint(now, amplitude);
      const steps = Math.max(1, Math.ceil(dt * 60));
      let nextPath: string | undefined;
      for (let i = 0; i < steps; i++) nextPath = morph.step(dt / steps, amplitude) ?? nextPath;
      if (nextPath && renderedPath !== nextPath) {
        renderedPath = nextPath;
        path.setAttribute("d", nextPath);
      }
      syncBlur();
      if (progress < 0.21) {
        const idle = cutoutIdle(introEffects.idleDrift ? performance.now() : 0, progress);
        const next = cutoutTransform(idle, progress);
        if (next !== transform) {
          transform = next;
          contour.setAttribute("transform", next);
          heatContour.setAttribute("transform", next);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerleave", leave);
      stage.removeEventListener("pointercancel", leave);
      path.setAttribute("d", obSymbolPath);
      heat.paint(performance.now(), 0);
      offEffects();
    };
  }, [id, progressRef, stageRef]);

  return <svg ref={svgRef} width="100%" height="100%"
    aria-hidden="true" data-testid="intro-logo-mask">
    <defs>
      <filter id={`${id}-edge`} filterUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
        <feGaussianBlur ref={blurRef} stdDeviation="0 0" />
      </filter>
      <radialGradient id={`${id}-heat-gradient`}>
        <stop offset="18%" stopColor="white" />
        <stop offset="60%" stopColor="white" stopOpacity=".65" />
        <stop offset="100%" stopColor="white" stopOpacity="0" />
      </radialGradient>
      <mask ref={heatMaskRef} id={`${id}-heat-mask`} maskUnits="userSpaceOnUse"
        x="-60" y="-60" width="640" height="366" style={{ maskType: "alpha" }}>
        {Array.from({ length: HEAT_STAMPS }, (_, index) =>
          <circle key={index} r="0" opacity="0" fill={`url(#${id}-heat-gradient)`} />)}
      </mask>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%" style={{ maskType: "luminance" }}>
        <rect width="100%" height="100%" fill="white" />
        <svg width="100%" height="100%" viewBox="0 12.5 100 75" preserveAspectRatio="xMidYMid meet">
          <g ref={contourRef} data-testid="intro-logo-contour" transform={RESTING}>
            <g transform="translate(10 31.1) scale(0.153846)" fill="black"><path id={`${id}-path`} ref={pathRef} fillRule="evenodd" vectorEffect="non-scaling-stroke" d={obSymbolPath} /></g>
          </g>
        </svg>
      </mask>
    </defs>
    <rect width="100%" height="100%" fill="white" mask={`url(#${id})`} />
    <svg width="100%" height="100%" viewBox="0 12.5 100 75" preserveAspectRatio="xMidYMid meet">
      <g ref={heatContourRef} transform={RESTING}>
        <g ref={heatRef} transform="translate(10 31.1) scale(0.153846)"
          visibility="hidden" mask={`url(#${id}-heat-mask)`} data-testid="intro-logo-heat">
          <use href={`#${id}-path`} fill="none" stroke="#faff80" strokeWidth="8"
            strokeOpacity=".55" />
          <use href={`#${id}-path`} fill="none" stroke="#eaff00" strokeWidth="3"
            strokeOpacity=".95" />
        </g>
      </g>
    </svg>
  </svg>;
}
