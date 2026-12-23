import { expect, test, type Page } from "@playwright/test";
import { projectHref, projectTarget, projectTiles } from "./projects";

const firstTile = (page: Page) => projectTiles(page).first();
const idle = (page: Page) => expect(page.locator("html")).not.toHaveAttribute("data-datamosh", "active", { timeout: 5000 });
async function prepare(page: Page) {
  await page.goto("/work");
  await firstTile(page).hover();
  // Intent loads the engine/shaders; first-time module compilation is dev-only.
  await page.waitForTimeout(900);
  return projectTarget(firstTile(page));
}

test("archive → project → project resolves, focuses, and pushes exactly once", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.text().startsWith("[Datamosh]")) errors.push(m.text()); });
  const project = await prepare(page);
  const initial = await page.evaluate(() => history.length);
  await firstTile(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-datamosh", "active");
  await expect(page).toHaveURL(project.href);
  await idle(page);
  await expect(page.getByRole("heading", { name: project.title, exact: true })).toBeFocused();
  expect(await page.evaluate(() => history.length)).toBe(initial + 1);
  const next = page.locator('a[rel="next"]:visible');
  const href = await projectHref(next);
  await next.click();
  await expect(page).toHaveURL(href);
  await idle(page);
  expect(await page.evaluate(() => history.length)).toBe(initial + 2);
  expect(errors).toEqual([]);
});

test("reduced motion and modified clicks preserve native navigation", async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const project = await prepare(page);
  const popup = context.waitForEvent("page");
  await firstTile(page).click({ modifiers: ["ControlOrMeta"] });
  const other = await popup;
  await expect(page).toHaveURL(/\/work$/);
  await other.close();
  await firstTile(page).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(project.href);
  await idle(page);
});

test("resize, Escape, context loss and rapid clicks release the overlay", async ({ page }) => {
  const project = await prepare(page);
  await firstTile(page).click();
  await expect(page.locator("html")).toHaveAttribute("data-datamosh", "active");
  await page.setViewportSize({ width: 1100, height: 800 });
  await idle(page);
  await page.goto("/work");
  await firstTile(page).hover(); await page.waitForTimeout(300);
  await firstTile(page).click();
  await page.keyboard.press("Escape");
  await idle(page);
  await page.goto("/work");
  await firstTile(page).hover(); await page.waitForTimeout(300);
  const initial = await page.evaluate(() => history.length);
  await firstTile(page).dblclick({ delay: 20 });
  await expect(page).toHaveURL(project.href);
  await idle(page);
  expect(await page.evaluate(() => history.length)).toBe(initial + 1);
  const next = page.locator('a[rel="next"]:visible');
  await next.click();
  await page.evaluate(() => {
    const overlay = document.querySelector<HTMLCanvasElement>('[data-active="true"] canvas');
    overlay?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await idle(page);
});

test("browser back restores archive scroll", async ({ page }) => {
  await page.goto("/work");
  const tile = projectTiles(page).last();
  const project = await projectTarget(tile);
  await tile.scrollIntoViewIfNeeded(); await tile.hover();
  const y = await page.evaluate(() => scrollY);
  await tile.click();
  await expect(page).toHaveURL(project.href);
  await idle(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/work$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(y, -1);
});

test("no WebGL remains usable", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      if (String(args[0]).startsWith("webgl")) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  const project = await prepare(page);
  await firstTile(page).click();
  await expect(page).toHaveURL(project.href);
  await idle(page);
  await expect(page.getByRole("heading", { name: project.title, exact: true })).toBeVisible();
});

test("a delayed route cannot hold the overlay past its deadline", async ({ page }) => {
  const project = await prepare(page);
  // Warm engine first, then keep navigation data pending beyond the deadline.
  await page.route((url) => url.pathname === project.href, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2800));
    await route.continue();
  });
  await firstTile(page).click();
  await idle(page);
  await expect(page).toHaveURL(project.href, { timeout: 10000 });
  await expect(page.getByRole("heading", { name: project.title, exact: true })).toBeVisible();
});

test("debug menu tunes actual route transitions and persists across pages", async ({ page }) => {
  const project = await prepare(page);
  const menu = page.locator('[data-datamosh-debug]');
  await menu.locator('summary').click();
  const trail = menu.getByRole('slider', { name: 'Trail distance' });
  await trail.focus(); await trail.press('End'); await trail.press('ArrowLeft');
  await expect(trail).toHaveValue('69');
  await expect(menu.getByLabel('Datamosh preset')).toHaveValue('custom');
  await menu.getByLabel('Datamosh buffer view').selectOption('previous');
  await firstTile(page).click();
  await expect(page.locator('html')).toHaveAttribute('data-datamosh', 'active');
  // The debug panel remains usable over the transition while other clicks are guarded.
  await menu.getByLabel('Datamosh buffer view').selectOption('output');
  await expect(page).toHaveURL(project.href);
  await idle(page);
  await expect(trail).toHaveValue('69');
  await menu.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(trail).toHaveValue('44');
  await expect(menu.getByLabel('Datamosh preset')).toHaveValue('signal');
  await menu.getByLabel('Transitions enabled').uncheck();
  await menu.locator('summary').click();
  const next = page.locator('a[rel="next"]:visible');
  const href = await projectHref(next);
  await next.click();
  await expect(page).toHaveURL(href);
  await idle(page);
});

test("handoff reveals the live DOM through transparent blocks before cleanup", async ({ page }) => {
  const project = await prepare(page);
  await firstTile(page).click();
  // The reveal flag precedes the first clear blocks. Sample on animation frames
  // during the dissolve so a fully opaque or already-cleared buffer cannot pass.
  const mixed = await page.waitForFunction(() => {
    if (document.documentElement.dataset.datamoshReveal !== "true") return;
    const canvas = document.querySelector<HTMLCanvasElement>('[data-active="true"] canvas')!;
    const gl = canvas.getContext('webgl2')!;
    const data = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    let clear = 0, solid = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 20) clear++;
      if (data[i] > 235) solid++;
    }
    if (clear && solid) return { alpha: gl.getContextAttributes()?.alpha === true, clear, solid };
  }, undefined, { polling: "raf", timeout: 5000 });
  const pixels = (await mixed.jsonValue())!;
  expect(pixels.alpha).toBe(true);
  expect(pixels.clear).toBeGreaterThan(0);
  expect(pixels.solid).toBeGreaterThan(0);
  const heading = page.getByRole('heading', { name: project.title, exact: true });
  const before = await heading.boundingBox();
  const scroll = await page.evaluate(() => scrollY);
  await idle(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-datamosh-reveal');
  const after = await heading.boundingBox();
  expect(after?.y).toBe(before?.y);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
});
