"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import styles from "./ProjectTile.module.scss";

// Only request video after intentional hover. The link stays usable with
// its original cover on touch, on slow connections and during the intro.
export function ProjectPreview({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const video = ref.current;
    const link = video?.closest("a");
    const data = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (reduced || !video || !link || data?.saveData || !matchMedia("(hover: hover)").matches) return;

    let intent: number | undefined;
    const play = () => {
      clearTimeout(intent);
      intent = window.setTimeout(() => {
        if (!video.src) video.src = src;
        void video.play().catch(() => {});
      }, 150);
    };
    const stop = () => {
      clearTimeout(intent);
      video.pause();
    };
    link.addEventListener("mouseenter", play);
    link.addEventListener("mouseleave", stop);
    link.addEventListener("blur", stop);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      link.removeEventListener("mouseenter", play);
      link.removeEventListener("mouseleave", stop);
      link.removeEventListener("blur", stop);
      window.removeEventListener("blur", stop);
    };
  }, [src, reduced]);

  if (reduced) return null;
  return (
    <video
      ref={ref}
      muted
      playsInline
      loop
      preload="none"
      aria-hidden="true"
      className={styles.preview}
      onPlaying={(event) => {
        event.currentTarget.dataset.playing = "true";
      }}
      onPause={(event) => {
        delete event.currentTarget.dataset.playing;
      }}
    />
  );
}
