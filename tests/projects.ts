import { expect, type Locator, type Page } from "@playwright/test";

export const projectTiles = (page: Page) => page.locator(".project-grid > li > a:visible");

export async function projectHref(link: Locator) {
  const href = await link.getAttribute("href");
  expect(href).toMatch(/^\/work\/(?!mock-)[^/?#]+$/);
  return href!;
}

export async function projectTarget(tile: Locator) {
  const href = await projectHref(tile);
  const title = (await tile.getAttribute("data-cursor-title"))?.trim();
  expect(title).toBeTruthy();
  return { href, title: title! };
}
