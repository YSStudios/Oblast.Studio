"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { TransitionLink as Link } from "@/components/transitions/TransitionLink";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import styles from "./IntroExperience.module.scss";

const IntroScene = dynamic(
  () => import("./IntroScene").then((m) => m.IntroScene),
  { ssr: false },
);

function clamp01(n: number) {
  return Math.min(1, Math.max(0, n));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

type Phase = "cover" | "scene" | "done";

export function IntroExperience() {
  const reduced = useReducedMotion();
  const pinRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const veilRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<Phase>("cover");
  // Gate WebGL until after mount so SSR/hydration markup stays identical.
  const [canvasOn, setCanvasOn] = useState(false);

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
    if (coverRef.current) {
      coverRef.current.style.opacity = String(coverFade);
      coverRef.current.style.pointerEvents = coverFade < 0.05 ? "none" : "auto";
    }
    if (skipRef.current) {
      skipRef.current.style.opacity = String(coverFade);
      skipRef.current.style.pointerEvents = coverFade < 0.05 ? "none" : "auto";
    }
    if (stageRef.current) {
      stageRef.current.style.opacity = String(stageFade);
      stageRef.current.style.pointerEvents = stageFade < 0.05 ? "none" : "auto";
    }

    let next: Phase = "cover";
    if (p >= 0.98) next = "done";
    else if (p >= 0.32) next = "scene";
    setPhase((prev) => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    if (reduced) {
      document.documentElement.dataset.intro = "done";
      setCanvasOn(false);
      return () => {
        delete document.documentElement.dataset.intro;
      };
    }

    document.documentElement.dataset.intro = "cover";
    setCanvasOn(true);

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
      delete document.documentElement.dataset.intro;
    };
  }, [applyProgress, reduced]);

  useEffect(() => {
    if (reduced) return;
    document.documentElement.dataset.intro = phase;
  }, [phase, reduced]);

  const skipToSite = () => {
    const el = pinRef.current;
    if (!el) return;
    const top = el.offsetTop + el.offsetHeight - window.innerHeight;
    window.dispatchEvent(new CustomEvent("oblast:scroll", { detail: top }));
    window.scrollTo({ top, behavior: "auto" });
    applyProgress(1);
  };

  return (
    <section ref={pinRef} className={styles.pin} aria-label="Intro">
      <div ref={stageRef} className={styles.stage}>
        {canvasOn ? (
          <IntroScene progressRef={progressRef} className={styles.canvas} />
        ) : (
          <div className={styles.fallback} aria-hidden="true" />
        )}

        {/*
          White plate; filled OB SVG punches letterform windows (evenodd counters stay solid).
          Luminance mask: white = plate, black = see-through.
        */}
        <div ref={veilRef} className={styles.veilWrap} aria-hidden="true">
          <svg
            className={styles.veilSvg}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <mask
                id="ob-letterform-mask"
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="100"
                height="100"
                style={{ maskType: "luminance" }}
              >
                <rect width="100" height="100" fill="#ffffff" />
                {/* 520×246 symbol → ~80×38 in the 100×100 veil; evenodd keeps counters solid */}
                <g transform="translate(10 31.1) scale(0.153846)">
                  <path
                    fill="#000000"
                    fillRule="evenodd"
                    d="M 329.50 204.20 C 306.19 203.29 279.24 199.87 249.00 194.00 C 222.93 188.94 209.32 189.14 179.97 195.01 C 140.01 203.01 113.30 204.41 89.70 199.76 C 15.35 185.11 28.54 124.55 116.25 77.90 C 137.20 66.75 162.49 56.85 181.62 52.30 C 196.09 48.86 199.80 48.19 214.00 46.43 C 238.80 43.35 265.84 47.29 289.00 57.37 C 320.06 70.87 326.98 70.95 359.03 58.10 C 377.95 50.52 397.91 44.79 413.25 42.56 C 423.52 41.06 426.53 40.82 435.00 40.80 C 483.13 40.73 494.97 70.18 458.21 98.56 C 446.82 107.35 446.79 109.78 458.00 117.50 C 488.35 138.41 483.43 170.06 446.98 188.30 C 431.15 196.23 413.52 200.39 383.50 203.30 C 376.13 204.01 340.00 204.62 329.50 204.20 Z M 362.75 180.26 C 398.59 177.02 421.68 169.43 433.82 156.90 C 448.92 141.32 437.77 126.01 407.16 120.30 C 355.85 110.73 281.15 127.11 262.42 152.05 C 251.20 166.98 267.34 176.78 309.25 180.47 C 317.48 181.19 354.03 181.05 362.75 180.26 Z M 148.25 174.75 C 200.21 166.90 259.31 127.73 265.83 96.80 C 271.09 71.88 234.48 56.58 193.25 66.48 C 192.15 66.74 189.68 67.32 187.75 67.77 C 136.63 79.71 85.81 123.40 90.46 151.43 C 93.51 169.87 117.22 179.43 148.25 174.75 Z M 388.61 103.26 C 412.96 101.11 432.24 93.30 441.51 81.84 C 466.57 50.87 396.57 47.74 351.17 77.79 C 325.65 94.69 344.03 107.19 388.61 103.26 Z"
                  />
                </g>
              </mask>
            </defs>
            <rect
              width="100"
              height="100"
              fill="#ffffff"
              mask="url(#ob-letterform-mask)"
            />
          </svg>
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
            <ul className={styles.nav}>
              <li>
                <Link href="/work">Work</Link>
              </li>
              <li>
                <Link href="/about">About</Link>
              </li>
              <li>
                <Link href="/contact">Contact</Link>
              </li>
            </ul>
          </div>

          <div aria-hidden="true" />

          <div className={styles.coverBottom}>
            <p className={styles.tagline}>
              Independent studio for design, technology & digital experiences.
            </p>
            <span className={styles.scrollCue}>Scroll down</span>
          </div>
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
