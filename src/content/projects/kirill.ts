import type { Media, PortfolioEntry } from "@/lib/content-schema";

// Kirill's gallery presents these pieces in a lightbox under a single URL.
const source = "https://www.kirill.agency/";
const directory = "/media/work/kirill";

function still(slug: string, width: number, height: number, alt: string, thumbnailWidth?: number) {
  const hero: Media = { kind: "image", src: `${directory}/${slug}.webp`, width, height, alt };
  const thumbnail = thumbnailWidth
    ? { ...hero, src: `${directory}/${slug}-thumb.webp`, width: thumbnailWidth, height: thumbnailWidth }
    : hero;
  if (slug === "club-mutante")
    return { slug, source, hero, thumbnail: { ...thumbnail, objectPosition: "50% 35%" }, blocks: [] };
  return { slug, source, hero, thumbnail, blocks: [] };
}

function motion(slug: string, width: number, height: number, alt: string) {
  const poster = `${directory}/${slug}.webp`;
  const thumbnail: Media = { kind: "image", src: poster, width, height, alt };
  const hero: Media = { kind: "video", src: `${directory}/${slug}.mp4`, poster, width, height, alt };
  return { slug, source, year: 2025, category: "Motion", hero, thumbnail, blocks: [] };
}

export const kirillProjects: PortfolioEntry[] = [
  {
    ...motion(
      "perlin-noise-heatmap",
      480,
      640,
      "An electric blue eye pulses around a black pupil against a dark field.",
    ),
    title: "Perlin Noise Heatmap",
    disciplines: ["Creative coding", "Video processing"],
    stack: ["p5.js", "JavaScript", "GSAP"],
    summary: "A portrait in six seconds, drawn in blue light.",
    description:
      "The pupil expands and contracts as the iris breaks into bright specks. A thin band of cyan stretches across the eye and briefly gives it the silhouette of a ringed planet.",
  },
  {
    ...still(
      "club-mutante",
      600,
      600,
      "Club Mutante flyer with handwritten flourishes over a two-column lineup on cream paper.",
    ),
    title: "Club Mutante",
    category: "Branding",
    year: 2022,
    disciplines: ["Graphic design", "Typography"],
    summary: "A Club Mutante flyer for The Glove That Fits in London.",
    description:
      "Two columns of names sit inside a fine black rule. Handwriting cuts across the lineup and spills over the edges, leaving the club name and venue in clear, heavy type.",
  },
  {
    ...motion(
      "the-shape-of-things-to-come",
      854,
      854,
      "Lime and violet stripes fold into moving stair steps across a square grid.",
    ),
    title: "The Shape of Things to Come",
    disciplines: ["Motion design", "Creative coding"],
    stack: ["p5.js", "After Effects", "JavaScript"],
    summary: "A moving grid in two colours.",
    description:
      "Each column offsets the stripes a little further. As the steps grow and shrink, a pair of diagonal seams crosses the frame and opens into a diamond.",
  },
  {
    ...still(
      "1987",
      1600,
      1600,
      "Fine silver highlights trace the numerals 1987 on a grainy black background.",
      850,
    ),
    title: "1987",
    category: "Generative art",
    year: 2023,
    disciplines: ["Typography", "Creative coding"],
    stack: ["p5.js", "JavaScript"],
    summary: "A study of four numerals in reflected light.",
    description:
      "Bright strokes gather at the sharp tips of the 1 and 7. Around the curves of the 9 and 8, the strokes separate into fine threads that almost disappear against the black.",
  },
  {
    ...motion(
      "perlin-noise-flow-field",
      1670,
      1670,
      "Slender white numbers drift around a black clock face with red hands on a red square.",
    ),
    title: "Perlin Noise Flow Field",
    disciplines: ["Creative coding", "Video processing"],
    stack: ["p5.js", "JavaScript", "GSAP"],
    summary: "A clock whose numbers move with its hands.",
    description:
      "White numerals crowd together, lean and slide around the dial. The black circle stays fixed against a red field, making every shift in the spacing easy to follow.",
  },
  {
    ...still(
      "m-image-campaign",
      600,
      600,
      "An ivory record emerges from a pale sleeve printed with a detailed track listing.",
    ),
    title: "M Image Campaign",
    category: "Branding",
    year: 2023,
    disciplines: ["Graphic design", "Typography"],
    stack: ["Photoshop", "Illustrator"],
    summary: "A record sleeve built around the details of a live recording.",
    description:
      "The top half leaves the ivory disc exposed. Below it, the artists, recording specifications and track list sit in a tight grid of hairlines and small type.",
  },
  {
    ...motion(
      "generative-video-art",
      852,
      852,
      "Columns of red and yellow light shift around a narrow blue band across the middle.",
    ),
    title: "Generative Video Art",
    disciplines: ["Creative coding", "Video processing"],
    stack: ["p5.js", "JavaScript"],
    summary: "A short loop of colour moving in opposite directions.",
    description:
      "Narrow strips of red, yellow and white rise and fall on either side of a blue centre line. At each change of direction the strips form a new stepped outline.",
  },
  {
    ...still(
      "body-mind-endurance-test",
      600,
      503,
      "Four lines of black outlined lettering stretch outwards from a tightly pinched centre.",
    ),
    title: "Body, Mind, Endurance, Test",
    category: "Branding",
    year: 2023,
    disciplines: ["Graphic design", "Typography"],
    summary: "A black and white lettering study in tension.",
    description:
      "Four lines of type pull towards the corners of the frame. A second contour follows the swelling letters, keeping a sliver of white between the black strokes.",
  },
];
