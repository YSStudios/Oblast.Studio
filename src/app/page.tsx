import { TransitionLink as Link } from "@/components/transitions/TransitionLink";
import { site } from "@/lib/site";
import { IntroExperience } from "@/components/intro/IntroExperience";
import { ProjectGrid } from "@/components/projects/ProjectGrid";
import { getFeaturedProjects, getProjectNumber } from "@/lib/projects";
import styles from "./home.module.scss";

export default function Home() {
  const projects = getFeaturedProjects();

  return (
    <>
      <IntroExperience />
      <h1 className="visually-hidden">
        {site.shortName} — {site.descriptor}
      </h1>
      <ProjectGrid
        id="selected-work"
        label="Selected work"
        projects={projects}
        numbers={projects.map(getProjectNumber)}
      />
      <section className={styles.statement} aria-labelledby="studio-title">
        <h2 id="studio-title" className="ui-muted">
          Studio
        </h2>
        <p className="h2">
          We’re Oblast, a two-person studio in Baltimore and New York. We design identities, build websites
          and make instruments you can play.
        </p>
        <div className={styles.links}>
          <Link href="/work" className={`${styles.more} ui`}>
            All projects →
          </Link>
          <Link href="/about" className={`${styles.more} ui`}>
            About the studio →
          </Link>
        </div>
      </section>
    </>
  );
}
