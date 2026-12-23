import type { Media, PortfolioEntry } from "@/lib/content-schema";

function image(file: string, alt: string, width = 1440, height = 900): Media {
  return { kind: "image", src: `/media/work/sina/${file}.webp`, alt, width, height };
}

export const sinaProjects: PortfolioEntry[] = [
  {
    slug: "vega-studio",
    title: "Vega Studio",
    category: "Web",
    disciplines: ["Interaction design", "Full-stack development"],
    client: "Vega Studio",
    role: "Designer and Full-Stack Developer",
    stack: ["Next.js", "React", "TypeScript", "Redux", "GSAP", "Three.js", "Sanity"],
    source: "https://sina.software/work/vega-studio",
    summary: "A desktop in the browser for Vega Studio’s films, services and case studies.",
    description:
      "Visitors open work in separate windows, switch themes and tune in to VegaTV. Sina designed the interface and built its window system, media player and motion controls, including a reduced-motion setting.",
    thumbnail: image("vega-studio-tile", "Pink particles forming Vega Studio’s circular mark", 1010, 690),
    hero: image("vega-studio", "Vega Studio’s pink particle mark above an Enter button on a dark background"),
    blocks: [],
  },
  {
    slug: "imls-2025-redesign",
    title: "IMLS",
    category: "Web",
    disciplines: ["Data visualization", "Accessibility"],
    year: 2025,
    client: "Institute of Museum and Library Services",
    role: "Front-End Technical Lead",
    stack: ["Drupal 10", "Twig", "SCSS", "JavaScript", "Highcharts", "REST APIs"],
    source: "https://sina.software/work/imls-2025-redesign",
    summary: "A redesigned federal grants site for museums and libraries across the United States.",
    description:
      "Sina led front-end development and built an interactive map of grant recipients, award types and funding. Keyboard controls and screen reader summaries give visitors multiple ways to explore the data.",
    thumbnail: image("imls-2025-tile", "Detail of the U.S. flag on the redesigned IMLS homepage", 1440, 328),
    hero: image(
      "imls-2025",
      "IMLS homepage with funding links over an American flag and historical documents",
    ),
    blocks: [
      {
        type: "full",
        media: image(
          "imls-2025-map",
          "Awarded grants table with search, fiscal year filters and a data download",
        ),
      },
    ],
  },
  {
    slug: "stanley-black-decker",
    title: "Stanley Black & Decker",
    category: "Web",
    disciplines: ["Multisite development", "Design systems"],
    client: "Stanley Black & Decker",
    role: "Drupal Developer",
    stack: ["Drupal 10", "Acquia Site Studio"],
    source: "https://sina.software/work/stanley-black-decker",
    summary: "A library of multilingual components for Stanley Black & Decker’s global websites.",
    description:
      "Sina built navigation, cards and hero sections that local editors can configure in Acquia Site Studio. He tested how translations fit the shared layouts at different screen sizes.",
    thumbnail: image("stanley-bdk-tile", "Gloved hands holding a yellow DeWalt drill", 666, 746),
    hero: image(
      "stanley-bdk",
      "Stanley Black & Decker homepage with a yellow diagonal stripe and a worker holding a drill",
    ),
    blocks: [],
  },
  {
    slug: "planet-rounds",
    title: "Planet Rounds",
    category: "Game",
    disciplines: ["Game development", "Real-time 3D"],
    stack: ["Unity", "TypeScript", "Three.js", "React Three Fiber", "Web Workers"],
    source: "https://sina.software/lab/planet-rounds",
    summary: "A networked tank game set on small planets where every shell reshapes the terrain.",
    description:
      "Sina rebuilt the Unity game’s planet renderer for the web using its original map data. A shot scatters blocks of terrain and cuts a crater into the surface. A worker rebuilds only the sections touched by the blast.",
    thumbnail: image(
      "coral-reef-tile",
      "The Coral Reef planet with glowing purple and blue formations",
      1100,
      1100,
    ),
    hero: {
      kind: "video",
      src: "/media/work/sina/embercrust.mp4",
      poster: "/media/work/sina/embercrust.webp",
      width: 1280,
      height: 720,
      alt: "A tank fires across Embercrust as lava spreads over the planet and the camera pulls back into orbit.",
    },
    blocks: [
      {
        type: "full",
        media: image(
          "coral-reef",
          "Planet Rounds browser demo with Coral Reef in orbit and map controls below",
          1800,
          1270,
        ),
      },
      {
        type: "full",
        media: image(
          "circular-cityscape-art",
          "Circular Cityscape’s towers and green spaces radiating from a central plaza",
          1800,
          1270,
        ),
      },
      {
        type: "split",
        left: image("tiny-terra-haven-art", "Hills, rivers and trees on Tiny Terra Haven", 1800, 1270),
        right: image(
          "spiky-orb-art",
          "Spiky Orb’s pointed rock formations against a blue atmosphere",
          1800,
          1270,
        ),
      },
    ],
  },
  {
    slug: "red-hat-clouddot",
    title: "Red Hat CloudDot",
    category: "Web",
    disciplines: ["Front-end development", "Accessibility"],
    client: "Red Hat",
    role: "Drupal Developer",
    stack: ["Drupal", "Twig", "JavaScript"],
    source: "https://sina.software/work/red-hat-clouddot",
    summary: "Accessible interfaces for Red Hat’s cloud services ahead of Support Summit.",
    description:
      "Sina worked with the design and engineering teams to refine the Drupal theme. He built reusable Twig templates, tested keyboard interaction and profiled performance on priority pages.",
    thumbnail: image(
      "red-hat-clouddot-tile",
      "A laptop user framed by a red cloud graphic and turquoise stars",
      680,
      506,
    ),
    hero: image("red-hat-clouddot", "Red Hat Hybrid Cloud homepage with a console link and a laptop user"),
    blocks: [],
  },
  {
    slug: "bourne-creatives",
    title: "Bourne Creatives",
    category: "Web",
    disciplines: ["Front-end development", "Responsive design"],
    client: "Bourne Creatives",
    role: "Front-End Developer",
    stack: ["HTML", "CSS", "JavaScript"],
    source: "https://sina.software/work/bourne-creatives",
    summary: "A home for Bourne Creatives’ music, entertainment and artist development services.",
    description:
      "Sina helped organize the site’s content and built its responsive front end. The opening screen pairs a black monogram with a single menu that leads into the company’s services.",
    thumbnail: image("bourne-creatives-tile", "Bourne Creatives’ layered black monogram", 510, 430),
    hero: image(
      "bourne-creatives",
      "Bourne Creatives’ white opening screen with a centered logo and a menu in the upper right",
    ),
    blocks: [],
  },
  {
    slug: "us-dot-multisite",
    title: "U.S. DOT",
    category: "Web",
    disciplines: ["Multisite development", "Accessibility"],
    client: "U.S. Department of Transportation",
    role: "Senior Software Engineer / Drupal",
    stack: ["Drupal", "Twig", "Sass", "JavaScript"],
    source: "https://sina.software/work/us-dot-multisite",
    summary: "Shared front-end components for more than 15 federal transportation websites.",
    description:
      "Sina developed common navigation, layout and typography patterns that each agency could adapt to its own identity. He also worked on keyboard navigation and tested forms and tables with screen readers.",
    thumbnail: image("us-dot-tile", "Light trails on a highway leading into a city at dusk", 1440, 511),
    hero: image(
      "us-dot",
      "U.S. Department of Transportation homepage with a city skyline and a blue search bar",
    ),
    blocks: [],
  },
  {
    slug: "pcah-gov",
    title: "PCAH.gov",
    category: "Web",
    disciplines: ["Front-end development", "Accessibility"],
    client: "President’s Committee on the Arts and the Humanities",
    role: "Front-End Lead",
    stack: ["Drupal", "Twig", "SCSS", "JavaScript"],
    source: "https://sina.software/work/pcah-gov",
    summary: "A public website for the President’s Committee on the Arts and the Humanities.",
    description:
      "Sina led front-end development for the committee’s public platform. He built Drupal templates for editorial and program pages, with a consistent heading structure and keyboard navigation.",
    thumbnail: image(
      "pcah-gov-hero-tile",
      "Artists painting a large outdoor mural in coral, blue and gold",
      1920,
      500,
    ),
    hero: image(
      "pcah-gov-hero",
      "Committee name and presidential seal above artists working on a colorful mural",
      1920,
      1080,
    ),
    blocks: [],
  },
];
