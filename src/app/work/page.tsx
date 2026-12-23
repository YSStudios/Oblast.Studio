import type { Metadata } from "next";
import { ProjectGrid } from "@/components/projects/ProjectGrid";
import { getProjectNumber, getProjects } from "@/lib/projects";
import styles from "./work.module.scss";

export const metadata: Metadata = {
  title: "Work",
  description: "Work by Sina Hassan and Kirill Ginko across design, development, sound and motion.",
  alternates: { canonical: "/work" },
};

export default function WorkPage() {
  const projects = getProjects();

  return (
    <>
      <header className={styles.intro}>
        <h1 className="h2">Work</h1>
        <p className="ui">{projects.length} projects</p>
      </header>
      <ProjectGrid
        label="All projects"
        projects={projects}
        numbers={projects.map(getProjectNumber)}
      />
    </>
  );
}
