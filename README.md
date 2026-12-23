# OBLAST.STUDIO

Website for Oblast — an independent studio for design, technology and digital experiences.
For the version 10 walkthrough, media sources and release checklist, see [PORTFOLIO.md](PORTFOLIO.md).

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · SCSS modules · Zod · pnpm · Vercel

## Commands

```bash
pnpm dev            # http://localhost:3000
pnpm check          # lint + typecheck + production build
pnpm placeholders   # regenerate MOCK posters in public/media/projects
```

## Structure

```text
src/
  app/                    routes: /, /work, /work/[slug], /about, /contact, sitemap, robots
  components/
    shell/                SiteHeader (segmented nav), LocalClock, SiteFooter, PageIntro
    intro/                SVG cover, cloud flight, holographic projects and wordmark
    hero/                 Video cube prototype (outside the current homepage)
    projects/             ProjectGrid, ProjectTile (6/3/2/1-column modular grid)
    case-study/           CaseHero, ProjectMetadata, ContentBlocks, ProjectPagination
  content/projects/       curated layout, portfolio entries and studio studies
  lib/                    site config, Zod content schema, project loaders + validation
  styles/                 tokens, typography, grid
```

## Content

The edit and responsive spans live in `src/content/projects/index.ts`. The first sixteen slots are on the homepage. The archive uses the entire list. Edit the entries in `kirill.ts`, `sina.ts` and `studio.ts` beside it. They are validated at build time by
`src/lib/projects.ts` (Zod schema + unique slugs/orders + alt text + spans within column
counts). A bad entry fails the build.

Grid spans are set per breakpoint (`desktop` 6 cols, `tablet` 3, `mobile` 2; narrow is
always 1). Rows are half a column wide, so `{ x: 1, y: 2 }` is square. Order is source
order — no `dense` packing — so choose spans that tile cleanly.

## Video cube prototype

`src/components/hero/HeroCube.tsx` is the entry point. It always renders the static
poster first, then lazy-loads the WebGL canvas and fades it in only once a textured
frame exists. Falls back to the poster for reduced motion, data saver, no WebGL,
context loss, render errors and video errors; has a visible pause control; pauses
decoding and rendering offscreen or in hidden tabs.

- `mappingMode: "box"` — UV baseline (BoxGeometry, same video on every face)
- `mappingMode: "triplanar"` — production: rounded geometry, object-space triplanar
  projection, aspect-cover crop, bevel lens/blur/chroma, edge tint, Fresnel rim
- One `<video>` decoder → one `VideoTexture`; no tone mapping on the cube so footage
  matches a DOM `<video>`

`/dev/cube` (404 in production) has Leva controls, a debug pattern (colour bars,
greyscale ramp, orientation markers, sweep), a local-file picker, a DOM reference
video and a "Copy config" button to paste tuned values into `cube-config.ts`.

To make a numbered test clip with ffmpeg:

```bash
ffmpeg -f lavfi -i testsrc2=size=1280x720:rate=30 -t 8 -pix_fmt yuv420p -c:v libx264 -an public/media/hero/test-loop.mp4
```

## Before launch

The public routes use the version 10 selection. The old mock assets are retained for the development lab.

- [ ] Confirm the studio email and time zone in `src/lib/site.ts` before turning off preLaunch.
- [ ] Review the selection and sources in [PORTFOLIO.md](PORTFOLIO.md) before release.
- [ ] Approve the draft bios and capabilities on About.

While `preLaunch` is true the whole site is `noindex` and `robots.txt` disallows crawling.
Mock project pages are always `noindex` and excluded from the sitemap.

## Phases

- [x] **0 — Foundation:** tokens, fonts, shell, grid primitives, typed fixtures, all routes server-rendered
- [x] **1 — Cube prototype:** R3F video cube, BoxGeometry baseline → rounded triplanar shader, poster/lifecycle — tune at `/dev/cube` (dev only)
- [ ] **2 — Homepage & archive:** cube in hero, media loading, video previews, filters
- [ ] **3 — Intro & cursor:** centred strip → header Flip intro, metadata cursor
- [ ] **4 — Case studies & transitions:** tile → hero overlay controller, scroll restoration
- [ ] **5 — Polish & deploy:** real content, cross-browser/device testing, Vercel + domain
