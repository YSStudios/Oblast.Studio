import Image from "next/image";
import type { Project } from "@/lib/content-schema";
import { MotionStudy } from "./MotionStudy";
import styles from "./CaseStudy.module.scss";

export function CaseHero({ project, number }: { project: Project; number: string }) {
  const { hero, category, title, year } = project;
  return (
    <header className={styles.hero}>
      <p className={`${styles.kicker} ui`}>
        <span className={styles.index}>{number}</span>
        <span>{category}</span>
        {year && <span className="ui-muted">/ {year}</span>}
      </p>
      <h1 className={`${styles.title} display`} tabIndex={-1}>
        {title}
      </h1>
      <div
        data-transition-media
        className={styles.heroMedia}
        style={{
          aspectRatio: `${hero.width} / ${hero.height}`,
          maxWidth: `min(${hero.width}px, ${(hero.width / hero.height) * 78}svh)`,
        }}
      >
        {/* The still also gives the transition a decoded frame before video playback. */}
        <Image
          src={hero.poster ?? hero.src}
          alt={hero.alt}
          fill
          preload
          sizes="(max-width: 820px) 100vw, 60vw"
          style={{ objectFit: "contain" }}
        />
        {hero.kind === "video" && (
          <MotionStudy key={hero.src} src={hero.src} title={title} poster={hero.poster} />
        )}
      </div>
    </header>
  );
}
