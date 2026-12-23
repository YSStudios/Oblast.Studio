# Version 10 · Presentation notes

Open **Preview 10.command** to run this version on port 3009. Keep that terminal open. The intro can be replayed with [the intro link](http://127.0.0.1:3009/?intro). The silent backup file `Oblast-Intro-10.mp4` is in Projects, beside this checkout. The [archive](http://127.0.0.1:3009/work) is the direct route to all 22 pieces. The first 16 lead the homepage. All imagery, films, audio and fonts are served locally after the production build.

## Walkthrough

1. The two holograms are Kirill’s Perlin Noise Heatmap and the Coral Reef map from Sina’s Planet Rounds. Let the sculpture finish forming, then scroll into the work.
2. Hover the clock to see it move. Open [Planet Rounds](http://127.0.0.1:3009/work/planet-rounds) for the Embercrust gameplay clip and browser maps.
3. Try [IQA Rhythm Lab](http://127.0.0.1:3009/work/iqa-rhythm-lab) or [SEDA](http://127.0.0.1:3009/work/seda) with sound. Both need a click to play audio.
4. [About](http://127.0.0.1:3009/about) links to both portfolios. The archive includes six additional web projects from Sina’s portfolio.

## Review before a public release

- Confirm hello@oblast.studio and the two short bios. The location and Eastern time are based on the public portfolio locations.
- Confirm the draft selection and any credits, authorship or sharing permissions that should be added for past team work. The organization field describes the project, without claiming a studio commission.
- Haven is an independent proposal using a rendered concept image. Keep it private until the studio confirms release. Eye Study is a prototype. SEDA shows a development interface.
- Kirill’s gallery labels one project “Body, Mind, Endurance, Test”. Check that title against the lettering. “1987” comes from the artwork itself. Years without a clear source were omitted.
- Prelaunch indexing protection remains on. No public deployment is part of this preview.

## Local work and media

| Work | Origin |
| --- | --- |
| Eye Study | Live render of the three-dimensional portfolio in Sites/sina-eye, with developer controls hidden |
| Who’s Mr Nobody | Original screen from Sites/sina-eye/public/resume-sites and project code in Sites/MrNobody |
| Haven | Projects/Haven desktop capture of the concept homepage, including AI-generated café art |
| IQA Rhythm Lab | Live interface in Music Production/projects/iqa. The six-second audio example was rendered with the instrument’s factory 6/8 pattern and internal voices, then loaded into its analyzer for the screenshot |
| SEDA | Projects/seda-mpc-plugin/evidence/seda play screen and four-engine audio example |
| Oblast Type Study | New lighting, materials and camera views on the existing studio lettering in Sites/glass-logo/public/oblastbackground1.glb |
| Planet Rounds | Maps from the browser demo and an excerpt from Projects/planet-rounds/Builds/Embercrust.mp4 |

## Sina Hassan

[Portfolio index and employment dates](https://sina.software/). Only the IMLS redesign has a clear project year on Sina’s site. Each role credits Sina's work as described in his case study. Client names correspond to the listed organization, including public-sector work performed as part of another team.

The original screenshots supplied the full-size WebP images. The grid shows closer crops of the same images. Source links point to the original portfolio.

| Project and case study | Original artwork |
| --- | --- |
| [Vega Studio](https://sina.software/work/vega-studio) | [Title screen](https://sina.software/images/projects/vega-studio.jpg) |
| [IMLS 2025 Redesign](https://sina.software/work/imls-2025-redesign) | [Homepage](https://sina.software/images/projects/imls-2025.jpg) and [grants search results](https://sina.software/images/projects/imls-2025-map.jpg) |
| [Stanley Black & Decker Global Multisite](https://sina.software/work/stanley-black-decker) | [Homepage](https://sina.software/images/projects/stanley-bdk.jpg) |
| [Planet Rounds](https://sina.software/lab/planet-rounds) | [Coral Reef](https://sina.software/lab/planet/coral-reef.pvm), [Circular Cityscape](https://sina.software/lab/planet/circular-cityscape.pvm), [Tiny Terra Haven](https://sina.software/lab/planet/tiny-terra-haven.pvm) and [Spiky Orb](https://sina.software/lab/planet/spiky-orb.pvm) |
| [Red Hat CloudDot](https://sina.software/work/red-hat-clouddot) | [Homepage](https://sina.software/images/projects/red-hat-clouddot.jpg) |
| [Bourne Creatives](https://sina.software/work/bourne-creatives) | [Title screen](https://sina.software/images/projects/bourne-creatives.jpg) |
| [U.S. DOT Multisite](https://sina.software/work/us-dot-multisite) | [Homepage](https://sina.software/images/projects/us-dot.jpg) |
| [PCAH.gov](https://sina.software/work/pcah-gov) | [Homepage](https://sina.software/images/projects/pcah-gov-hero.jpg) |

Planet Rounds frames came from the portfolio's matching local build at `/Users/sina/Sites/sina-hassan-portfolio/.next-build` using its own WebGL renderer and baked maps. The game video leads the page. The first still shows the browser demo with its interface. The tile, additional map images and intro use the canvas alone. The IMLS secondary screenshot shows the grants table despite the original file's “map” label.

All four .pvm files matched the source site byte for byte.

## Kirill Ginko

The [portfolio](https://www.kirill.agency/) opens a gallery overlay. The [public gallery data](https://www.kirill.agency/_next/static/chunks/3199337365d26274.js) supplies the work, dates and software. Projects have no individual URLs. The text describes the artwork itself. The site's author metadata identifies Kirill Ginko as a creative developer and digital designer in New York City. No clients or individual roles are inferred.

| Gallery ID | Work | Year | Original |
| --- | --- | --- | --- |
| 14 | Perlin Noise Heatmap | 2025 | [Video](https://www.kirill.agency/videos/eye.mp4) |
| 3 | Club Mutante | 2022 | [Design](https://www.kirill.agency/images/club.webp) |
| 16 | The Shape of Things to Come | 2025 | [Video](https://www.kirill.agency/videos/pattern2.mp4) |
| 6 | 1987 | 2023 | [Design](https://www.kirill.agency/images/1987.webp) |
| 13 | Perlin Noise Flow Field | 2025 | [Video](https://www.kirill.agency/videos/clock.mov) |
| 2 | M Image Campaign | 2023 | [Design](https://www.kirill.agency/images/record.webp) |
| 15 | Generative Video Art | 2025 | [Video](https://www.kirill.agency/videos/pattern.mp4) |
| 1 | Body, Mind, Endurance, Test | 2023 | [Design](https://www.kirill.agency/images/body.webp) |

The gallery descriptions name the branding pieces. “1987” is a descriptive title drawn from the numerals and original filename. Its gallery description identifies it as generative art. For gallery item 1 the displayed lettering appears to read “interface” on line two, but the title follows the source site’s “Mind” wording.

The four videos retain the source H.264 image streams in silent, fast-start MP4 containers. The WebP posters use frames at 1.12, 0.60, 0.24 and 0.20 seconds in table order. The three small branding works use the original WebP files. The 1987 hero and thumbnail use local WebP reductions of the original.
