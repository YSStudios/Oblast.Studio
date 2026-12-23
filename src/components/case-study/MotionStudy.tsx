"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";

// A poster is always mounted underneath. Play only the visible study, respect
// a manual pause and fall back to the image if the device rejects the codec.
export function MotionStudy({ src, title, poster }: { src: string; title: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const data = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (reduced || data?.saveData) return;
    let resume = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (resume) void video.play().catch(() => {});
      } else {
        resume = !video.paused;
        video.pause();
      }
    });
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [reduced, unavailable]);

  if (unavailable) return null;
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      data-native-cursor
      muted
      loop
      playsInline
      controls
      preload="none"
      aria-label={`Play ${title}`}
      onError={() => setUnavailable(true)}
    />
  );
}
