"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TransitionLink as Link } from "@/components/transitions/TransitionLink";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { IntroBoundary } from "./IntroBoundary";
import { LogoHoverMask } from "./LogoHoverMask";
import { getIntroTuneOpen, subscribeIntroTune } from "./introTuneStore";
import styles from "./IntroExperience.module.scss";

const IntroScene = dynamic(
  () => import("./IntroScene").then((m) => m.IntroScene),
  { ssr: false },
);

const noSubscribe = () => () => {};
const urlWantsDebug = () => new URLSearchParams(window.location.search).has("debug");

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const SESSION_KEY = "oblast:intro:fluid-contour:seen:v2";
type RevealPhase = "idle" | "preparing" | "complete";

type Phase = "cover" | "scene" | "done";

export function IntroExperience() {
  const tuneOpen = useSyncExternalStore(subscribeIntroTune, getIntroTuneOpen, () => false);
  const urlDebug = useSyncExternalStore(noSubscribe, urlWantsDebug, () => false);
  // Force the intro back on when tuning, without remounting an already-live intro.
  const forceIntro = urlDebug || tuneOpen;
  const reduced = useReducedMotion();
  const [sessionSkip, setSessionSkip] = useState(false);
  const showIntro = !reduced && (forceIntro || !sessionSkip);
  const [reveal, setReveal] = useState<RevealPhase>("idle");
  const [fluidActive, setFluidActive] = useState(false);
  const handleFluidActive = useCallback((active: boolean) => setFluidActive(active), []);
  const handleReady = useCallback(() => setReveal("complete"), []);
  const handleFailure = useCallback(() => { setSessionSkip(true); setReveal("complete"); }, []);
  const pinRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const veilRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<Phase>("cover");
  // Gate WebGL until after mount so SSR/hydration markup stays identical.
  const [canvasOn, setCanvasOn] = useState(false);
  // Prevents re-entering "preparing" (white fallback flash) when the tune
  // panel opens while the intro is already running.
  const booted = useRef(false);

  const applyProgress = useCallback((p: number) => {
    progressRef.current = p;

    const zoom = smoothstep(0.05, 0.4, p);
    const coverFade = 1 - smoothstep(0.04, 0.26, p);
    const veilFade = 1 - smoothstep(0.3, 0.46, p);
    const stageFade = 1 - smoothstep(0.86, 1, p);
    const scale = 1 + zoom * 24;

    if (veilRef.current) {
      veilRef.current.style.transform = `scale(${scale})`;
      veilRef.current.style.opacity = String(veilFade);
    }
    if (skipRef.current) {
      skipRef.current.style.opacity = String(coverFade);
      skipRef.current.inert = coverFade < 0.05;
    }
    if (stageRef.current) {
      stageRef.current.style.opacity = String(stageFade);
      stageRef.current.style.pointerEvents = stageFade < 0.05 ? "none" : "auto";
      stageRef.current.inert = p >= .98;
    }

    let next: Phase = "cover";
    if (p >= 0.98) next = "done";
    else if (p >= 0.32) next = "scene";
    setPhase((prev) => (prev === next ? prev : next));
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect -- Initialize the browser-only intro after SSR and synchronize its session lifecycle. */
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(SESSION_KEY) === "1"; } catch { /* Storage may be unavailable. */ }
    const params = new URLSearchParams(window.location.search);
    const force = params.has("intro") || params.has("debug") || getIntroTuneOpen();
    if (seen && !force) setSessionSkip(true);

    if (!showIntro) {
      booted.current = false;
      document.documentElement.dataset.intro = "done";
      setCanvasOn(false);
      return () => {
        delete document.documentElement.dataset.intro;
      };
    }

    const firstBoot = !booted.current;
    booted.current = true;
    if (firstBoot) {
      document.documentElement.dataset.intro = "cover";
      setCanvasOn(true);
      setReveal("preparing");
    }

    let raf = 0;
    const update = () => {
      const el = pinRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight;
      const scrolled = -rect.top;
      const p = total > 0 ? clamp01(scrolled / total) : 0;
      applyProgress(p);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      // Only clear the dataset when the intro is actually going away — not when
      // React re-runs this effect because forceIntro flipped while still shown.
      if (!booted.current) delete document.documentElement.dataset.intro;
    };
  }, [applyProgress, showIntro]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!showIntro) return;
    document.documentElement.dataset.intro = phase;
    if (phase === "done" && !forceIntro) {
      try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* Best effort. */ }
    }
  }, [phase, showIntro, forceIntro]);

  // Never wait indefinitely for unavailable model / decoder / WebGL resources.
  useEffect(() => {
    if (reveal !== "preparing") return;
    // Dev compiles the scene on first load; give it longer before falling back.
    const timeout = window.setTimeout(handleFailure, process.env.NODE_ENV === "development" ? 20000 : 7000);
    return () => window.clearTimeout(timeout);
  }, [reveal, handleFailure]);

  const skipToSite = () => {
    const el = pinRef.current;
    if (!el) return;
    const top = el.offsetTop + el.offsetHeight - window.innerHeight;
    window.dispatchEvent(new CustomEvent("oblast:scroll", { detail: top }));
    window.scrollTo({ top, behavior: "auto" });
    applyProgress(1);
    setReveal("complete");
  };

  if (!showIntro) return null;

  return (
    <section ref={pinRef} className={styles.pin} aria-label="Intro" data-liquid-state={reveal}>
      <div ref={stageRef} className={styles.stage}>
        {canvasOn ? (
          <IntroBoundary onFailure={handleFailure}>
            <IntroScene progressRef={progressRef} className={styles.canvas}
              onReady={handleReady} onFailure={handleFailure} onFluidActive={handleFluidActive} />
          </IntroBoundary>
        ) : (
          <div className={styles.fallback} aria-hidden="true" />
        )}

        {reveal === "idle" || reveal === "preparing" ? <div className={styles.fallback} aria-hidden="true" /> : null}

        {/* Hidden while fluid owns the plate; fluid shader now matches this SVG's soft edge. */}
        <div ref={veilRef} className={styles.veilWrap} aria-hidden="true" style={{ visibility: fluidActive ? "hidden" : "visible" }}>
          <LogoHoverMask active={fluidActive} progressRef={progressRef} />
        </div>

        <div className={styles.cover}>
          <div className={styles.coverTop}>
            <Link href="/" className={styles.brandLink} aria-label="OBLAST home">
              {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark; avoid Image hydration quirks */}
              <img
                src="/brand/oblast-fast.png"
                alt=""
                width={1024}
                height={341}
                className={styles.brandLogo}
                decoding="async"
              />
            </Link>
          </div>

          <div aria-hidden="true" />
        </div>

        {canvasOn ? (
          <button
            ref={skipRef}
            type="button"
            className={styles.skip}
            onClick={skipToSite}
          >
            Skip intro
          </button>
        ) : null}
      </div>
    </section>
  );
}
