"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { TransitionLink as Link } from "@/components/transitions/TransitionLink";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { flightTime, introDistance } from "./timing";
import { LogoMask } from "./LogoMask";
import { getIntroTuneOpen, subscribeIntroTune } from "./introTuneStore";
import styles from "./IntroExperience.module.scss";

const PORTRAIT = "(orientation: portrait)";
const FRAME_INTERVAL = 1 / 30;

function subscribeOrientation(change: () => void) {
  const media = window.matchMedia(PORTRAIT);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function seekScene(video: HTMLVideoElement, progress: number) {
  if (!Number.isFinite(video.duration)) return;
  const time = Math.max(0, video.duration - FRAME_INTERVAL) * progress;
  if (Math.abs(video.currentTime - time) >= FRAME_INTERVAL / 2) video.currentTime = time;
}

const noSubscribe = () => () => {};
const urlWantsDebug = () => new URLSearchParams(window.location.search).has("debug");

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const SESSION_KEY = "oblast:intro:cloud-exit:seen:v9";

type Phase = "cover" | "scene" | "done";

export function IntroExperience() {
  const tuneOpen = useSyncExternalStore(subscribeIntroTune, getIntroTuneOpen, () => false);
  const urlDebug = useSyncExternalStore(noSubscribe, urlWantsDebug, () => false);
  // Force the intro back on when tuning, without remounting an already-live intro.
  const forceIntro = urlDebug || tuneOpen;
  const reduced = useReducedMotion();
  const [sessionSkip, setSessionSkip] = useState<boolean | null>(null);
  const showIntro = !reduced && (forceIntro || sessionSkip === false);
  const portrait = useSyncExternalStore(subscribeOrientation, () => window.matchMedia(PORTRAIT).matches, () => false);
  const scene = portrait ? "/media/intro/cover-portrait" : "/media/intro/cover-landscape";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pinRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const veilRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("cover");
  const applyProgress = useCallback((progress: number) => {
    const distance = progress * introDistance;
    const p = flightTime(distance);
    const arrival = clamp01(distance - (introDistance - 1));
    progressRef.current = p;
    if (videoRef.current) seekScene(videoRef.current, p);

    const coverFade = 1 - smoothstep(0.008, 0.084, p);
    const veilFade = 1 - smoothstep(0.12, 0.196, p);
    const stageFade = 1 - smoothstep(0.54, 0.945, arrival);
    const nav = smoothstep(0.84, 0.98, arrival);
    const lag = 1 - smoothstep(0.12, 0.94, arrival);
    const root = document.documentElement;
    // Move the actual links. Natural scrolling carries the grid into position
    // while the extra offset on the later tiles eases back to zero.
    root.style.setProperty("--work-lag", String(lag));
    root.style.setProperty("--work-nav", String(nav));

    if (veilRef.current) {
      veilRef.current.style.opacity = String(veilFade);
    }
    if (coverRef.current) {
      coverRef.current.style.opacity = String(coverFade);
      coverRef.current.inert = coverFade < 0.05;
    }
    if (stageRef.current) {
      stageRef.current.style.opacity = String(stageFade);
      stageRef.current.style.setProperty("--skip-opacity", String(1 - smoothstep(0.1, 0.4, arrival)));
      stageRef.current.style.setProperty("--skip-ink", p > .07 ? "white" : "#090909");
      stageRef.current.style.setProperty("--skip-halo", p > .07 ? "#122642" : "transparent");
      stageRef.current.style.pointerEvents = arrival >= 0.4 ? "none" : "auto";
      stageRef.current.inert = arrival >= 0.4;
    }

    let next: Phase = "cover";
    if (arrival >= 0.98) next = "done";
    else if (p >= 0.196) next = "scene";
    setPhase((prev) => (prev === next ? prev : next));
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect -- Initialize the browser-only intro after SSR and synchronize its session lifecycle. */
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(SESSION_KEY) === "1"; } catch { /* Storage may be unavailable. */ }
    const params = new URLSearchParams(window.location.search);
    const force = params.has("intro") || params.has("debug") || getIntroTuneOpen();
    setSessionSkip(seen && !force);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!showIntro || fallback || !canvas) return;
    const controller = new AbortController();
    const fail = () => {
      if (!controller.signal.aborted) setFallback(true);
    };
    import("./flight/flight")
      .then(({ createFlight }) => {
        if (!controller.signal.aborted) return createFlight(canvas, progressRef, controller.signal, fail);
      })
      .catch(fail);
    return () => controller.abort();
  }, [showIntro, fallback]);

  useEffect(() => {
    if (!showIntro) return;

    let raf = 0;
    const update = () => {
      const el = pinRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = el.offsetHeight - (stageRef.current?.offsetHeight ?? window.innerHeight);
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
      document.documentElement.style.removeProperty("--work-lag");
      document.documentElement.style.removeProperty("--work-nav");
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [applyProgress, showIntro]);

  useEffect(() => {
    if (sessionSkip === null && !forceIntro) return;
    document.documentElement.dataset.intro = showIntro ? phase : "done";
    if (showIntro && phase === "done" && !forceIntro) {
      try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* Best effort. */ }
    }
  }, [phase, showIntro, forceIntro, sessionSkip]);

  useEffect(() => () => { delete document.documentElement.dataset.intro; }, []);

  const skipToSite = () => {
    const el = pinRef.current;
    if (!el) return;
    const top = el.offsetTop + el.offsetHeight - (stageRef.current?.offsetHeight ?? window.innerHeight);
    window.dispatchEvent(new CustomEvent("oblast:scroll", { detail: top }));
    window.scrollTo({ top, behavior: "auto" });
    applyProgress(1);
    document.getElementById("selected-work")?.focus({ preventScroll: true });
  };

  if (sessionSkip === null && !forceIntro) return <div className={styles.pending} aria-hidden="true" />;
  if (!showIntro) return null;

  return (
    <section
      ref={pinRef}
      className={styles.pin}
      aria-label="Intro"
      style={{ height: `${(1 + introDistance) * 100}svh` }}
    >
      <div ref={stageRef} className={styles.stage} data-native-cursor>
        {!fallback ? (
          <canvas ref={canvasRef} className={styles.flight} aria-hidden="true" data-testid="intro-flight" />
        ) : (
          <video
            key={scene}
            ref={videoRef}
            className={styles.video}
            src={`${scene}.mp4`}
            poster={`${scene}.jpg`}
            preload="auto"
            muted
            playsInline
            aria-hidden="true"
            data-testid="intro-scene"
            onLoadedMetadata={(event) => seekScene(event.currentTarget, progressRef.current)}
            onError={(event) => { event.currentTarget.hidden = true; }}
          />
        )}
        <div ref={veilRef} className={styles.veilWrap} aria-hidden="true">
          <LogoMask stageRef={stageRef} progressRef={progressRef} />
        </div>

        <div ref={coverRef} className={styles.cover}>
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

          <div className={styles.cue} aria-hidden="true">
            Scroll
            <svg width="14" height="24" viewBox="0 0 14 24" fill="none">
              <path d="M7 1v21m-6-6 6 6 6-6" stroke="currentColor" />
            </svg>
          </div>
        </div>

        <button type="button" className={styles.skip} onClick={skipToSite}>
          Skip intro
          <svg width="16" height="14" viewBox="0 0 16 14" fill="none" aria-hidden="true">
            <path stroke="currentColor" d="M0 7h12m-5-5 5 5-5 5m8-11v12" />
          </svg>
        </button>
      </div>
    </section>
  );
}
