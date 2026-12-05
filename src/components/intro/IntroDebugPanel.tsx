"use client";

import { button, folder, Leva, useControls } from "leva";
import { useEffect, useRef } from "react";
import { hoverLook, hoverLookDefaults, type HoverLook } from "./hoverLook";
import { fluidTuning, fluidTuningDefaults, type FluidTuning } from "./fluidTuning";
import { introEffects, introEffectDefaults, setIntroEffect, type IntroEffects } from "./introEffects";
import { IntroPerfMeter } from "./IntroPerfMeter";

type LookKey = keyof HoverLook;
type FluidKey = keyof FluidTuning;
type EffectKey = keyof IntroEffects;

const INTRO_SESSION = "oblast:intro:fluid-contour:seen:v2";

const syncGrainCss = () => {
  if (!introEffects.pageGrain) document.documentElement.style.setProperty("--grain-opacity", "0");
  else document.documentElement.style.setProperty("--grain-opacity", String(hoverLook.pageGrain));
};

const look = (key: LookKey, min: number, max: number, step: number, label: string = key) => ({
  value: hoverLookDefaults[key], min, max, step, label,
  onChange: (value: number) => {
    hoverLook[key] = value;
    if (key === "pageGrain") syncGrainCss();
  },
  transient: false as const,
});

const fluid = (key: FluidKey, min: number, max: number, step: number, label: string = key) => ({
  value: fluidTuningDefaults[key], min, max, step, label,
  onChange: (value: number) => { fluidTuning[key] = value; },
  transient: false as const,
});

const effect = (key: EffectKey, label: string) => ({
  value: introEffectDefaults[key],
  label,
  onChange: (value: boolean) => {
    setIntroEffect(key, value);
    if (key === "pageGrain") syncGrainCss();
  },
  transient: false as const,
});

const snapshot = () => JSON.stringify({ introEffects, hoverLook, fluidTuning }, null, 2);

function replayIntro() {
  try { sessionStorage.removeItem(INTRO_SESSION); } catch { /* Best effort. */ }
  location.replace("/?intro&debug");
}

function resetTune() {
  (Object.keys(introEffectDefaults) as EffectKey[]).forEach((key) => setIntroEffect(key, introEffectDefaults[key]));
  Object.assign(hoverLook, hoverLookDefaults);
  Object.assign(fluidTuning, fluidTuningDefaults);
  document.documentElement.style.removeProperty("--grain-opacity");
  location.reload();
}

/** Live tuning panel for the intro. Mounted from IntroTune / `?debug`. */
export default function IntroDebugPanel() {
  useControls({
    // Resting effects work with fluid off. Hover extras only run while the
    // fluid compositor is active — flipping them alone does nothing.
    Effects: folder({
      idleDrift: effect("idleDrift", "idle drift · low"),
      pageGrain: effect("pageGrain", "page grain · low"),
      restBlur: effect("restBlur", "rest blur · low"),
      restBlurAlways: effect("restBlurAlways", "rest blur always · mid"),
      fluidHover: effect("fluidHover", "fluid hover · max ← master"),
      heat: effect("heat", "↳ heat / trails · mid"),
      sceneWarp: effect("sceneWarp", "↳ warp 3D scene · high"),
      hoverSmear: effect("hoverSmear", "↳ hover smear · high"),
    }, { collapsed: false, order: -2 }),
    Intensity: folder({
      restBlur: look("restBlur", 0, 30, .5, "rest cutout blur px"),
      restEdge: look("restEdge", 0, 24, .1, "rest plate edge px"),
      settleSeconds: fluid("settleSeconds", .5, 12, .1, "settle s"),
      simulationSpeed: fluid("simulationSpeed", .2, 2, .05, "sim speed"),
      velocityImpulse: fluid("velocityImpulse", 1, 60, 1, "impulse"),
      maximumImpulse: fluid("maximumImpulse", 50, 1200, 10, "impulse cap"),
      fadeStart: fluid("fadeStart", 0, 6, .1, "fade start s"),
      focusFollow: fluid("focusFollow", .5, 20, .5, "focus follow"),
      pageGrain: look("pageGrain", 0, .4, .005, "page grain"),
      heatOpacity: look("heatOpacity", 0, 1, .01, "heat opacity"),
      heatWidth: look("heatWidth", 8, 120, 1, "heat width px"),
      hoverSmear: look("hoverSmear", 0, .8, .01, "hover smear"),
      lens: look("lens", 0, .6, .01, "lens bulge"),
    }, { collapsed: false, order: -1 }),
    Water: folder({
      refraction: look("refraction", 0, .12, .001),
      refractionLimit: look("refractionLimit", 20, 1000, 10, "refraction limit"),
      shapeFlow: look("shapeFlow", 0, 1, .01, "fluid on outline"),
      exitWobble: look("exitWobble", 0, 1, .01, "exit wobble"),
      swell: look("swell", 0, 20, .5, "hover swell px"),
    }, { collapsed: true }),
    "Lens & smear": folder({
      sceneLens: look("sceneLens", 0, .8, .01, "inside lens"),
      smearRadius: look("smearRadius", .2, 2, .01, "smear reach"),
      smearFalloff: look("smearFalloff", .2, 3, .05, "smear falloff"),
      smearHold: look("smearHold", 0, 1, .01, "smear hold s"),
      smearIn: look("smearIn", .02, 2, .01, "smear ease in s"),
      smearOut: look("smearOut", .05, 4, .05, "smear ease out s"),
      smearDispersion: look("smearDispersion", 0, .5, .01, "hover smear RGB"),
      innerBlur: look("innerBlur", 0, 1, .01, "inside blur"),
      hoverBlur: look("hoverBlur", 0, 60, .5, "scene blur px"),
      chroma: look("chroma", 0, 24, .25, "chroma px"),
      edgeSoftness: look("edgeSoftness", 0, 30, .5, "edge blur px"),
    }, { collapsed: true }),
    Heat: folder({
      colorRamp: look("colorRamp", .5, 12, .1, "colour come-in"),
      heatBlur: look("heatBlur", .6, 4, .05, "softness"),
      heatReach: look("heatReach", .2, 2, .05, "reach"),
      scrollHeat: look("scrollHeat", 0, 4, .05, "scroll ramp"),
      scrollGlow: look("scrollGlow", 0, 4, .05, "scroll-speed glow"),
      edgeChroma: look("edgeChroma", 0, 12, .1, "edge RGB split px"),
      trailOpacity: look("trailOpacity", 0, 1, .01, "trail opacity"),
      trailReach: look("trailReach", .5, 10, .1, "trail reach"),
      trailFade: look("trailFade", .05, 2, .01, "trail fade"),
      dither: look("dither", 0, 12, .1, "dither"),
      heatGrain: look("heatGrain", 0, .3, .005, "colour grain"),
      scrollNoise: look("scrollNoise", 0, 4, .05, "scroll grain"),
    }, { collapsed: true }),
    "Copy JSON": button(() => { void navigator.clipboard.writeText(snapshot()); }),
    "Replay intro": button(replayIntro),
    Reset: button(resetTune),
  });

  useEffect(() => {
    const w = window as unknown as {
      __hoverLook?: typeof hoverLook;
      __fluidTuning?: typeof fluidTuning;
      __introEffects?: typeof introEffects;
    };
    w.__hoverLook = hoverLook;
    w.__fluidTuning = fluidTuning;
    w.__introEffects = introEffects;
  }, []);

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

  return <div ref={box} data-lenis-prevent data-intro-ignore data-native-cursor style={{
    position: "fixed", top: 12, right: 12, width: 380, maxHeight: "calc(100vh - 24px)",
    overflowY: "auto", overscrollBehavior: "contain", zIndex: 2000, borderRadius: 10,
  }}>
    <IntroPerfMeter />
    <Leva fill collapsed={false} titleBar={{ title: "Intro effects", drag: false }}
      theme={{ sizes: { rootWidth: "380px", controlWidth: "170px" } }} />
  </div>;
}
