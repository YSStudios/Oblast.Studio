"use client";

import { button, folder, Leva, useControls } from "leva";
import { useEffect, useRef } from "react";
import { introEffects, introEffectDefaults, introLook, introLookDefaults, setIntroEffect, type IntroEffects } from "./introEffects";

type LookKey = keyof typeof introLook;
type EffectKey = keyof IntroEffects;

const INTRO_SESSION = "oblast:intro:fluid-contour:seen:v2";

const syncGrainCss = () => {
  if (!introEffects.pageGrain) document.documentElement.style.setProperty("--grain-opacity", "0");
  else document.documentElement.style.setProperty("--grain-opacity", String(introLook.pageGrain));
};

const look = (key: LookKey, min: number, max: number, step: number, label: string = key) => ({
  value: introLookDefaults[key], min, max, step, label,
  onChange: (value: number) => {
    introLook[key] = value;
    if (key === "pageGrain") syncGrainCss();
  },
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

const snapshot = () => JSON.stringify({ introEffects, introLook }, null, 2);

function replayIntro() {
  try { sessionStorage.removeItem(INTRO_SESSION); } catch { /* Best effort. */ }
  location.replace("/?intro&debug");
}

function resetTune() {
  (Object.keys(introEffectDefaults) as EffectKey[]).forEach((key) => setIntroEffect(key, introEffectDefaults[key]));
  Object.assign(introLook, introLookDefaults);
  document.documentElement.style.removeProperty("--grain-opacity");
  location.reload();
}

/** Live tuning panel for the intro. Mounted from IntroTune / `?debug`. */
export default function IntroDebugPanel() {
  useControls({
    Effects: folder({
      idleDrift: effect("idleDrift", "logo drift"),
      pageGrainEnabled: effect("pageGrain", "page grain"),
      softEdge: effect("softEdge", "soft plate edge"),
    }),
    Intensity: folder({
      restEdge: look("restEdge", 0, 24, .1, "plate edge px"),
      pageGrain: look("pageGrain", 0, .4, .005, "page grain"),
    }),
    "Copy JSON": button(() => { void navigator.clipboard.writeText(snapshot()); }),
    "Replay intro": button(replayIntro),
    Reset: button(resetTune),
  });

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

  return <div ref={box} data-lenis-prevent data-native-cursor style={{
    position: "fixed", top: 12, right: 12, width: 380, maxHeight: "calc(100vh - 24px)",
    overflowY: "auto", overscrollBehavior: "contain", zIndex: 2000, borderRadius: 10,
  }}>
    <Leva fill collapsed={false} titleBar={{ title: "Intro effects", drag: false }}
      theme={{ sizes: { rootWidth: "380px", controlWidth: "170px" } }} />
  </div>;
}
