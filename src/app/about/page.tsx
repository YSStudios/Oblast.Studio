import type { Metadata } from "next";
import { PageIntro } from "@/components/shell/PageIntro";
import styles from "../info.module.scss";

export const metadata: Metadata = {
  title: "About",
  description: "Meet Sina Hassan and Kirill Ginko, the two people behind Oblast.",
  alternates: { canonical: "/about" },
};

const people = [
  {
    name: "Sina Hassan",
    role: "Development & interaction design",
    profile: "https://sina.software/",
    link: "sina.software",
    bio: "Sina builds accessible websites, interactive 3D worlds and music software. His work ranges from a national map of library grants to a game where a single shot can reshape a planet.",
  },
  {
    name: "Kirill Ginko",
    role: "Digital design & creative development",
    profile: "https://www.kirill.agency/",
    link: "kirill.agency",
    bio: "Kirill works with typography, motion and creative code. His visual experiments turn familiar forms, from clock faces to letterforms, into moving images.",
  },
];

const capabilities = [
  { group: "Design", items: ["Art direction", "Visual identity", "Interface design", "Typography"] },
  { group: "Development", items: ["Websites", "Design systems", "Accessibility", "Creative tools"] },
  { group: "Interaction", items: ["Motion graphics", "Generative art", "Real-time 3D", "Sound design"] },
];

export default function AboutPage() {
  return (
    <>
      <PageIntro eyebrow="Studio" title="About">
        <p>
          We’re Sina Hassan and Kirill Ginko. Together we run Oblast, a design and development studio working
          between Baltimore and New York.
        </p>
      </PageIntro>

      <section className={styles.section} aria-labelledby="people">
        <h2 id="people" className="ui-muted">
          People
        </h2>
        <ul className={styles.people}>
          {people.map((person) => (
            <li key={person.name}>
              <h3 className="h2">{person.name}</h3>
              <p className="ui-muted">{person.role}</p>
              <p>{person.bio}</p>
              <a className="ui" href={person.profile} target="_blank" rel="noopener noreferrer">
                {person.link} <span aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="capabilities">
        <h2 id="capabilities" className="ui-muted">
          Capabilities
        </h2>
        <div className={styles.columns}>
          {capabilities.map((c) => (
            <div key={c.group}>
              <h3 className="ui">{c.group}</h3>
              <ul className={styles.list}>
                {c.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
