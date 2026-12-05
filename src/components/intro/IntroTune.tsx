"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { getIntroTuneOpen, setIntroTuneOpen, subscribeIntroTune } from "./introTuneStore";
import styles from "./IntroTune.module.scss";

const IntroDebugPanel = dynamic(() => import("./IntroDebugPanel"), { ssr: false });

const urlWantsDebug = () => {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("debug");
};

/** Dev launcher for the intro effect panel (⌥I). Also opens for `?debug`. */
export default function IntroTune() {
  const open = useSyncExternalStore(subscribeIntroTune, getIntroTuneOpen, () => false);
  const root = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (urlWantsDebug()) setIntroTuneOpen(true);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (el) el.open = open;
  }, [open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.code !== "KeyI") return;
      event.preventDefault();
      setIntroTuneOpen(!getIntroTuneOpen());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <>
    <details
      ref={root}
      className={styles.menu}
      data-intro-ignore
      data-lenis-prevent
      data-native-cursor
      onToggle={(event) => setIntroTuneOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span className={styles.indicator} />
        Intro
        <span className={styles.shortcut}>⌥ I</span>
      </summary>
      <p className={styles.hint}>Rest blur off = sharp SVG plate + no cutout blur. Intensity → rest blur / rest edge px. ↳ = needs fluid.</p>
    </details>
    {open ? <IntroDebugPanel /> : null}
  </>;
}
