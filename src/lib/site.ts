// Studio-wide configuration.
// PLACEHOLDER values are marked — confirm before publishing (spec §16).

export const site = {
  name: "OBLAST.STUDIO",
  shortName: "Oblast",
  url: "https://oblast.studio",
  descriptor: "An independent studio for digital design, creative development and motion.",
  email: "hello@oblast.studio", // PLACEHOLDER — confirm contact destination
  clock: {
    enabled: true,
    timeZone: "America/New_York",
    label: "Baltimore / New York",
  },
  // While true, every page is noindex and robots.txt disallows crawling.
  // Flip to false only once mock projects are replaced with approved content.
  preLaunch: true,
} as const;

export const nav = [
  { href: "/work", label: "Projects" },
  { href: "/about", label: "About" },
] as const;
