import { expect, test, type Locator } from "@playwright/test";
import { projectTarget, projectTiles } from "./projects";

const placeholder =
  /\b(placeholder|mock (project|client|case study)|replace with approved|lorem ipsum|founder name)\b/i;

async function loadedImages(images: Locator) {
  // Trigger lazy figures without scrolling each one or requesting full-size originals.
  const sources = await images.evaluateAll(async (nodes: HTMLImageElement[]) =>
    Promise.all(
      nodes.map(async (img) => {
        if (!img.complete) img.loading = "eager";
        await img.decode();
        const url = new URL(img.currentSrc);
        return url.searchParams.get("url") ?? url.pathname;
      }),
    ),
  );
  for (const src of sources) expect(src).not.toMatch(/\/(mock-|ls-graphics\/|placeholder)/i);
  return sources;
}

test("every archive project has original imagery, an individual or studio credit and working neighbours", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/work");
  const tiles = projectTiles(page);
  await expect(tiles.first()).toBeVisible();
  const projects = await Promise.all((await tiles.all()).map(projectTarget));
  test.setTimeout(30000 + 5000 * projects.length);
  expect(new Set(projects.map(({ href }) => href)).size).toBe(projects.length);
  expect(new Set(projects.map(({ title }) => title.toLowerCase())).size).toBe(projects.length);
  const thumbnails = await loadedImages(tiles.locator("img"));
  expect(thumbnails).toHaveLength(projects.length);
  expect(new Set(thumbnails).size).toBe(projects.length);

  const heroes = new Set<string>();
  for (const [i, { href, title }] of projects.entries()) {
    await test.step(title, async () => {
      const response = await page.goto(href, { waitUntil: "domcontentloaded" });
      expect(response?.ok()).toBe(true);
      await expect(page).toHaveURL(href);
      const article = page.getByRole("article");
      await expect(article.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(article).not.toContainText(placeholder);
      const credit = article.locator('dt:text-is("Portfolio") + dd, dt:text-is("By") + dd');
      await expect(credit).toBeVisible();
      await expect(credit).toHaveText(/^(Kirill Ginko|Sina Hassan|OBLAST\.STUDIO)$/);
      if (await article.locator('dt:text-is("Portfolio")').count()) {
        await expect(credit.getByRole("link")).toHaveAttribute(
          "href",
          /^https:\/\/(www\.)?(sina\.software|kirill\.agency)\//,
        );
      }
      const nav = article.getByRole("navigation", { name: "More projects" });
      await expect(nav.locator('a[rel="prev"]')).toHaveAttribute("href", projects.at(i - 1)!.href);
      await expect(nav.locator('a[rel="next"]')).toHaveAttribute(
        "href",
        projects[(i + 1) % projects.length].href,
      );

      const hero = article.locator("[data-transition-media] img");
      await expect(hero).toBeVisible();
      await expect(hero).toHaveAttribute("alt", /\S/);
      const [source] = await loadedImages(hero);
      await loadedImages(article.locator("figure img"));
      expect(heroes.has(source), source).toBe(false);
      heroes.add(source);
    });
  }
});

test("a motion tile previews on hover and returns to its still on exit", async ({ page }) => {
  await page.goto("/work");
  const clip = page.locator(".project-grid video").first();
  await clip.locator("..").hover();
  await expect(clip).toHaveAttribute("data-playing", "true");
  await page.getByRole("heading", { name: "Work", exact: true }).hover();
  await expect(clip).toHaveJSProperty("paused", true);
  await expect(clip).not.toHaveAttribute("data-playing", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".project-grid video")).toHaveCount(0);
});

test("the home edit is a subset of the archive and both portfolios are credited on About", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const selected = await projectTiles(page).evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(selected.length).toBeGreaterThan(0);
  await page.getByRole("link", { name: /All projects/ }).click();
  await expect(page).toHaveURL(/\/work$/);
  const archive = await projectTiles(page).evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(archive.slice(0, selected.length)).toEqual(selected);
  expect(archive.length).toBeGreaterThan(selected.length);
  await page.goto("/about");
  await expect(page.getByRole("main")).not.toContainText(placeholder);
  for (const [name, host] of [
    ["Kirill Ginko", "www.kirill.agency"],
    ["Sina Hassan", "sina.software"],
  ]) {
    const person = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
    await expect(person.getByRole("link")).toHaveAttribute("href", `https://${host}/`);
  }
});
