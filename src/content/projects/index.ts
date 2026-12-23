import type { ProjectInput } from "@/lib/content-schema";
import { kirillProjects } from "./kirill";
import { sinaProjects } from "./sina";
import { studioProjects } from "./studio";

// Source order, reading order and project numbering stay in sync at every width.
// One row is half a column high. The first sixteen slots form the home edit.
const slots = [
  // Slug                         desktop   tablet   mobile
  ["perlin-noise-flow-field",      1, 2,     1, 2,    1, 2],
  ["eye-study",                    3, 2,     2, 2,    1, 2],
  ["mr-nobody",                    2, 2,     3, 2,    2, 2],
  ["haven",                        2, 2,     2, 2,    2, 2],
  ["perlin-noise-heatmap",         1, 3,     1, 2,    1, 2],
  ["1987",                         1, 2,     1, 2,    1, 2],
  ["body-mind-endurance-test",     1, 2,     1, 2,    1, 2],
  ["planet-rounds",                1, 2,     1, 2,    1, 2],
  ["iqa-rhythm-lab",               2, 1,     2, 1,    2, 1],
  ["generative-video-art",         1, 1,     1, 1,    2, 1],
  ["vega-studio",                  2, 2,     3, 2,    2, 2],
  ["club-mutante",                 2, 2,     2, 2,    1, 2],
  ["m-image-campaign",             2, 2,     1, 2,    1, 2],
  ["oblast-type",                  2, 2,     1, 2,    2, 2],
  ["seda",                         2, 1,     2, 1,    1, 1],
  ["the-shape-of-things-to-come",  2, 1,     2, 1,    1, 1],
  // Further web projects in the full archive.
  ["stanley-black-decker",         1, 2,     1, 2,    1, 2],
  ["red-hat-clouddot",             1, 2,     1, 2,    1, 2],
  ["bourne-creatives",             2, 2,     1, 2,    1, 2],
  ["pcah-gov",                     2, 2,     3, 1,    1, 2],
  ["imls-2025-redesign",           3, 1,     3, 1,    2, 1],
  ["us-dot-multisite",             3, 1,     3, 1,    2, 1],
] as const;

const entries = [
  ...kirillProjects.map((project) => ({ ...project, author: "Kirill Ginko" })),
  ...sinaProjects.map((project) => ({ ...project, author: "Sina Hassan" })),
  ...studioProjects,
];

export const projectEntries: ProjectInput[] = slots.map(([slug, dx, dy, tx, ty, mx, my], index) => {
  const project = entries.find((entry) => entry.slug === slug);
  if (!project) throw new Error(`Missing project for grid slot ${slug}`);
  return {
    ...project,
    order: index + 1,
    featured: index < 16,
    spans: {
      desktop: { x: dx, y: dy },
      tablet: { x: tx, y: ty },
      mobile: { x: mx, y: my },
    },
  };
});
