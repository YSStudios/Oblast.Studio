import type { Media, PortfolioEntry } from "@/lib/content-schema";

const image = (file: string, width: number, height: number, alt: string): Media => ({
  kind: "image",
  src: `/media/work/studio/${file}.webp`,
  width,
  height,
  alt,
});

export const studioProjects: (PortfolioEntry & { author: string })[] = [
  {
    slug: "eye-study",
    title: "Eye Study",
    author: "Sina Hassan",
    category: "Prototype",
    disciplines: ["Creative development", "Interaction design"],
    stack: ["Three.js", "React Three Fiber", "Blender"],
    summary: "A portfolio that orbits a single eye.",
    description:
      "As you scroll into the work, the camera moves closer. A ribbon of project screens turns around the iris. Each screen opens the corresponding case study, so the carousel doubles as the index.",
    thumbnail: image(
      "eye-tile",
      1600,
      750,
      "A red eye floats between pink columns in front of the Visuals by Sina lettering",
    ),
    hero: image(
      "eye",
      1680,
      990,
      "A floating eye surrounded by portfolio pages, a thin ribbon of type and sunlit columns",
    ),
    blocks: [],
  },
  {
    slug: "mr-nobody",
    title: "Who’s Mr Nobody",
    author: "Sina Hassan",
    category: "Web",
    disciplines: ["Creative development", "Motion"],
    stack: ["React", "Three.js", "React Three Fiber"],
    role: "Creative development and site production",
    summary: "A portfolio opens with a title sequence.",
    description:
      "Tall pink letters stand above a dark, reflective floor. The reflection falls out of focus just below the type, giving a flat browser window the depth of a stage.",
    thumbnail: image("mr-nobody-tile", 1440, 726, "Deep pink Mr. Nobody lettering with a blurred reflection"),
    hero: image("mr-nobody", 1440, 1440, "The pink Mr. Nobody title catches the light above a dark floor"),
    blocks: [],
  },
  {
    slug: "haven",
    title: "Haven",
    author: "Sina Hassan",
    category: "Concept",
    disciplines: ["Art direction", "Interaction design"],
    stack: ["Three.js", "GLSL"],
    summary: "A concept for exploring a coworking space through an arch of reeded glass.",
    description:
      "The arch in the proposed mark becomes a window into the room. The glass bends the light as the pointer moves, and selecting a different room changes the view. This independent design proposal uses an AI-generated café scene to explore the lighting and framing.",
    thumbnail: image(
      "haven-tile",
      1240,
      836,
      "A figure walking through a sunlit café in a concept rendering",
    ),
    hero: image(
      "haven",
      1904,
      1190,
      "Haven concept homepage with an arched window of clear glass in a ribbed surface",
    ),
    blocks: [],
  },
  {
    slug: "iqa-rhythm-lab",
    title: "IQA Rhythm Lab",
    author: "OBLAST.STUDIO",
    category: "Music tools",
    disciplines: ["Interface design", "Audio programming"],
    summary: "A browser instrument for building rhythms and taking them apart again.",
    description:
      "The sequencer layers accents and ornaments over a repeating pattern. In the analysis view, each drum strike lines up with a colored marker on the waveform. Listen to the same four bars of 6/8 shown here.",
    audio: { src: "/media/work/studio/iqa.mp3", label: "IQA · 6/8 · 120 BPM" },
    thumbnail: image("iqa-tile", 1480, 268, "Blue, green and red percussion transients on a black timeline"),
    hero: image(
      "iqa",
      2016,
      1368,
      "IQA’s analyzer showing a six-second percussion loop and its detected strikes",
    ),
    blocks: [
      {
        type: "full",
        media: image("iqa-library", 1800, 1208, "Rhythm library, pattern controls and voice monitor in IQA"),
      },
    ],
  },
  {
    slug: "seda",
    title: "SEDA",
    author: "OBLAST.STUDIO",
    category: "Instrument",
    disciplines: ["Sound design", "Interface design"],
    stack: ["C++", "MPC"],
    summary: "Four synth voices under one set of performance controls.",
    description:
      "SEDA is a standalone MPC instrument in development. Players can start with a maqam tuning profile, adjust individual notes and add ornaments as they play. The recording moves through the Rave, Bow, Pluck and Breath engines in order.",
    audio: { src: "/media/work/studio/seda.mp3", label: "SEDA · Four voices" },
    thumbnail: image("seda-tile", 1250, 265, "Close view of SEDA’s amber performance dials"),
    hero: image(
      "seda",
      1280,
      628,
      "SEDA’s Play interface with the Rave voice, Hijaz tuning and eight parameter dials",
    ),
    blocks: [],
  },
  {
    slug: "oblast-type",
    title: "Oblast Type Study",
    author: "OBLAST.STUDIO",
    category: "Study",
    disciplines: ["3D typography", "Art direction"],
    summary: "Two lines of type cast in chrome.",
    description:
      "The wide, squared letters share a single bevel. Tilting the model moves a bright reflection from the face of one letter to the edge of the next. Three views pair the same letterforms with acid green, lilac and charcoal.",
    thumbnail: image("acid", 1800, 1188, "Silver Oblast Studio lettering at an angle on acid green"),
    hero: image("acid", 1800, 1188, "Three-dimensional chrome Oblast Studio lettering on acid green"),
    blocks: [
      {
        type: "split",
        left: image("lilac", 1800, 1188, "The chrome letters reflecting light from the front on lilac"),
        right: image("charcoal", 1800, 1188, "The two-line Oblast Studio wordmark against charcoal"),
      },
    ],
  },
];
