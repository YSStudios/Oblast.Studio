"use client";

import { button, folder, Leva, useControls } from "leva";
import { useEffect, useRef } from "react";
import { hoverLook, hoverLookDefaults, type HoverLook } from "./hoverLook";

type Key = keyof HoverLook;

// A leva slider bound straight to the mutable hoverLook object: the fluid
// compositor reads it every frame, so changes show up on the next hover.
const control = (key: Key, min: number, max: number, step: number, label: string = key) => ({
  value: hoverLookDefaults[key], min, max, step, label,
  onChange: (value: number) => {
    hoverLook[key] = value;
    if (key === "pageGrain") document.documentElement.style.setProperty("--grain-opacity", String(value));
  },
  transient: false as const,
});

/** Live tuning panel for the intro hover. Mounted only with `?debug`. */
export default function IntroDebugPanel() {
  useControls({
    Water: folder({
      refraction: control("refraction", 0, .12, .001),
      refractionLimit: control("refractionLimit", 20, 1000, 10, "refraction limit"),
      shapeFlow: control("shapeFlow", 0, 1, .01, "fluid on outline"),
      exitWobble: control("exitWobble", 0, 1, .01, "exit wobble"),
      lens: control("lens", 0, .6, .01, "lens bulge"),
      swell: control("swell", 0, 20, .5, "hover swell px"),
    }),
    "Lens blur": folder({
      restBlur: control("restBlur", 0, 30, .5, "rest blur px"),
      restEdge: control("restEdge", 0, 12, .1, "rest edge px"),
      sceneLens: control("sceneLens", 0, .8, .01, "inside lens"),
      hoverSmear: control("hoverSmear", 0, .8, .01, "hover smear"),
      smearRadius: control("smearRadius", .2, 2, .01, "smear reach"),
      smearFalloff: control("smearFalloff", .2, 3, .05, "smear falloff"),
      smearIn: control("smearIn", .02, 2, .01, "smear ease in s"),
      smearOut: control("smearOut", .05, 4, .05, "smear ease out s"),
      smearDispersion: control("smearDispersion", 0, .5, .01, "hover smear RGB"),
      innerBlur: control("innerBlur", 0, 1, .01, "inside blur"),
      hoverBlur: control("hoverBlur", 0, 60, .5, "scene blur px"),
      chroma: control("chroma", 0, 24, .25, "chroma px"),
      edgeSoftness: control("edgeSoftness", 0, 30, .5, "edge blur px"),
      edgeBlur: control("edgeBlur", 0, 1, .01, "edge smear"),
      edgeRadius: control("edgeRadius", 0, .7, .01, "clear radius"),
      edgeSmooth: control("edgeSmooth", .05, 1, .01, "smear ramp"),
      edgeDispersion: control("edgeDispersion", 0, 1, .01, "smear RGB"),
      motionBlur: control("motionBlur", 0, 1.5, .01, "scroll smear"),
    }),
    Heat: folder({
      heatWidth: control("heatWidth", 8, 120, 1, "width px"),
      colorRamp: control("colorRamp", .5, 12, .1, "colour come-in"),
      heatOpacity: control("heatOpacity", 0, 1, .01, "opacity"),
      heatBlur: control("heatBlur", .6, 4, .05, "softness"),
      reach: control("heatReach", .2, 2, .05, "reach"),
      scrollHeat: control("scrollHeat", 0, 4, .05, "scroll ramp"),
      scrollGlow: control("scrollGlow", 0, 4, .05, "scroll-speed glow"),
      edgeChroma: control("edgeChroma", 0, 12, .1, "edge RGB split px"),
      trailOpacity: control("trailOpacity", 0, 1, .01, "trail opacity"),
      trailReach: control("trailReach", .5, 10, .1, "trail reach"),
      trailFade: control("trailFade", .05, 2, .01, "trail fade"),
      dither: control("dither", 0, 12, .1, "dither"),
      heatGrain: control("heatGrain", 0, .3, .005, "colour grain"),
      scrollNoise: control("scrollNoise", 0, 4, .05, "scroll grain"),
    }),
    Page: folder({ pageGrain: control("pageGrain", 0, .4, .005, "grain") }),
    "Copy values": button(() => { void navigator.clipboard.writeText(JSON.stringify(hoverLook, null, 2)); }),
    // Panel values live in leva; a reload starts again from the defaults.
    Reset: button(() => window.location.reload()),
  });

  // Restore defaults when the panel goes away (e.g. navigating off ?debug).
  // While mounted, expose the live values for scripted checks (debug only).
  useEffect(() => {
    (window as unknown as { __hoverLook?: typeof hoverLook }).__hoverLook = hoverLook;
  }, []);
  useEffect(() => () => {
    Object.assign(hoverLook, hoverLookDefaults);
    document.documentElement.style.removeProperty("--grain-opacity");
  }, []);

  // data-lenis-prevent: wheel over the panel scrolls the panel, not the page.
  // The panel lives in its own fixed scroll box. Wheel input over it must
  // never reach the page: the intro is scroll-driven, so any leaked wheel
  // (at the panel's top/bottom, or when it doesn't overflow) would scrub the
  // intro. data-lenis-prevent keeps Lenis out; the listener stops the
  // browser chaining the scroll to the document.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.stopPropagation();
      const up = event.deltaY < 0;
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if ((up && atTop) || (!up && atBottom)) event.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return <div ref={box} data-lenis-prevent data-intro-ignore style={{
    position: "fixed", top: 12, right: 12, width: 380, maxHeight: "calc(100vh - 24px)",
    overflowY: "auto", overscrollBehavior: "contain", zIndex: 2000, borderRadius: 10,
  }}>
    <Leva fill collapsed={false} titleBar={{ title: "Intro hover", drag: false }}
      theme={{ sizes: { rootWidth: "380px", controlWidth: "170px" } }} />
  </div>;
}
