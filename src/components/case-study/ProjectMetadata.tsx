import type { Project } from "@/lib/content-schema";
import styles from "./CaseStudy.module.scss";

export function ProjectMetadata({ project }: { project: Project }) {
  const fields = [
    { term: "Organization", value: project.client },
    { term: "Role", value: project.role },
    { term: "Disciplines", value: project.disciplines.join(", ") },
    { term: "Tools", value: project.stack?.join(", ") },
    { term: "Collaborators", value: project.collaborators?.join(", ") },
  ];

  return (
    <section className={styles.meta} aria-label="Project details">
      <div className={`${styles.description} prose`}>
        <p className="lead">{project.summary}</p>
        <p>{project.description}</p>
      </div>
      {project.audio && (
        <figure className={styles.sample} data-native-cursor>
          <figcaption className="ui">{project.audio.label}</figcaption>
          <audio controls preload="metadata" src={project.audio.src} aria-label={project.audio.label} />
        </figure>
      )}
      <dl className={styles.fields}>
        <div className={styles.field}>
          <dt className="ui-muted">{project.source ? "Portfolio" : "By"}</dt>
          <dd>
            {project.source ? (
              <a href={project.source} target="_blank" rel="noopener noreferrer">
                {project.author}
              </a>
            ) : (
              project.author
            )}
          </dd>
        </div>
        {fields
          .filter(({ value }) => value)
          .map(({ term, value }) => (
            <div key={term} className={styles.field}>
              <dt className="ui-muted">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
