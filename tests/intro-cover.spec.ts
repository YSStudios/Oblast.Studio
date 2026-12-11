import { expect, test, type Locator, type Page } from "@playwright/test";
import { createRequire } from "node:module";

const projectRequire = createRequire(`${process.cwd()}/package.json`);
const sharp = createRequire(projectRequire.resolve("next/package.json"))("sharp");

const introFor = (page: Page) => page.getByRole("region", { name: "Intro", exact: true });

async function seekTo(page: Page, progress: number) {
  await introFor(page).evaluate((intro, value) => {
    const top = intro.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (intro.clientHeight - innerHeight) * value, behavior: "instant" });
  }, progress);
}

async function sceneTime(scene: Locator) {
  return scene.evaluate((element: HTMLVideoElement) =>
    element.readyState >= 2 && !element.seeking ? element.currentTime : -1);
}

async function scenePixels(scene: Locator) {
  return scene.evaluate((video: HTMLVideoElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 16;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL();
  });
}

test("the resting cover uses its vector logo and leaves the fluid renderer idle", async ({ page }) => {
  const sceneRequests: string[] = [];
  page.on("request", (request) => {
    if (/oblast-scene\.glb|sky\.hdr|ob-contour-sdf\.png/.test(request.url())) sceneRequests.push(request.url());
  });
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect.poll(() => sceneTime(scene)).toBe(0);
  await expect(intro.getByTestId("intro-liquid-reveal")).toBeHidden();
  expect(sceneRequests).toEqual([]);

  const mask = intro.getByTestId("intro-logo-mask");
  const contour = intro.getByTestId("intro-logo-contour");
  await expect(mask).toBeVisible();
  expect(await contour.getAttribute("filter")).toBeNull();
  await expect(mask.locator('filter[id$="-edge"] feGaussianBlur')).toHaveAttribute("stdDeviation", "0 0");
  await expect(page.locator("[data-page-grain]")).toHaveCount(0);
  await expect(contour.locator("path")).toHaveAttribute("fill-rule", "evenodd");
  await expect(intro.getByRole("link", { name: "OBLAST home" })).toHaveCSS("cursor", "auto");
  await expect(mask).toBeVisible();
  expect(await sceneTime(scene)).toBe(0);
});

test("the fluid trail reveals footage with dye color and settles", async ({ page }) => {
  await page.goto("/");
  const intro = introFor(page);
  await expect.poll(() => sceneTime(intro.getByTestId("intro-scene"))).toBe(0);
  const trail = intro.getByTestId("intro-liquid-reveal");
  await expect(trail).toBeHidden();

  await page.mouse.move(360, 180);
  await page.mouse.move(530, 220, { steps: 8 });
  await expect(trail).toBeVisible();
  await page.waitForTimeout(1400);
  await expect(trail).toBeVisible();
  const shot = await page.screenshot({ clip: { x: 210, y: 85, width: 470, height: 195 } });
  const pixels: Buffer = await sharp(shot).removeAlpha().raw().toBuffer();
  let dyedPixels = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    if (red > 150 && red >= green && green > blue + 14) dyedPixels++;
  }
  expect(dyedPixels).toBeGreaterThan(200);
  await expect(trail).toBeHidden({ timeout: 9000 });

  await page.mouse.move(660, 200, { steps: 6 });
  await expect(trail).toBeVisible();
  await seekTo(page, .34);
  await expect(trail).toBeHidden();
  await page.mouse.move(790, 180, { steps: 6 });
  await expect(trail).toBeHidden();

  await page.goto("/about");
  await expect(trail).toHaveCount(0);
});

test("unavailable WebGL leaves the cover and scroll reveal usable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
      if (args[0] === "webgl2" && this.dataset.testid === "intro-liquid-reveal") {
        this.dataset.unavailableContext = "true";
        return null;
      }
      return getContext.apply(this, args);
    } as typeof getContext;
  });
  await page.goto("/");
  const intro = introFor(page);
  await expect.poll(() => sceneTime(intro.getByTestId("intro-scene"))).toBe(0);
  const trail = intro.getByTestId("intro-liquid-reveal");
  await page.mouse.move(400, 180);
  await expect(trail).toHaveAttribute("data-unavailable-context", "true");
  await expect(trail).toBeHidden();
  await seekTo(page, .65);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "scene");
});

test("the center logo keeps its proportions as the viewport changes", async ({ page }) => {
  await page.goto("/");
  const logo = introFor(page).getByTestId("intro-logo-contour").locator("path");
  const scales = () => logo.evaluate((path: SVGPathElement) => {
    const matrix = path.getScreenCTM()!;
    return [matrix.a, matrix.d];
  });

  const [desktopX, desktopY] = await scales();
  expect(desktopX).toBeCloseTo(desktopY, 5);

  await page.setViewportSize({ width: 1920, height: 900 });
  const [wideX, wideY] = await scales();
  expect(wideX).toBeCloseTo(wideY, 5);
  expect(wideX).toBeCloseTo(desktopX, 1);

  await page.setViewportSize({ width: 390, height: 844 });
  const [mobileX, mobileY] = await scales();
  expect(mobileX).toBeCloseTo(mobileY, 5);
  expect(mobileX).toBeLessThan(desktopX);
});

test("scroll reveals the scene and scrubs the camera in both directions", async ({ page }) => {
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  const mask = intro.getByTestId("intro-logo-mask");
  await expect.poll(() => sceneTime(scene)).toBe(0);
  const restingFrame = await scenePixels(scene);
  const contour = intro.getByTestId("intro-logo-contour");
  const vectorScale = () => contour.evaluate((element: SVGGElement) =>
    element.transform.baseVal.getItem(1).matrix.a);
  const restingScale = await vectorScale();
  await seekTo(page, .15);
  await expect.poll(vectorScale).toBeGreaterThan(restingScale * 4);
  await expect(mask.locator("..")).toHaveCSS("transform", "none");
  const stageOpacity = () => scene.evaluate((element) => getComputedStyle(element.parentElement!).opacity);

  await seekTo(page, .65);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "scene");
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(1.8);
  await expect(mask.locator("..")).toHaveCSS("opacity", "0");
  expect(await scenePixels(scene)).not.toBe(restingFrame);

  await seekTo(page, 1);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  await expect.poll(stageOpacity).toBe("0");

  await seekTo(page, 0);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "cover");
  await expect.poll(() => sceneTime(scene)).toBe(0);
  await expect.poll(stageOpacity).toBe("1");
  await expect(mask.locator("..")).toHaveCSS("opacity", "1");
  await expect.poll(vectorScale).toBeCloseTo(restingScale, 1);
  const restingTransform = await contour.getAttribute("transform");
  await expect.poll(() => contour.getAttribute("transform")).not.toBe(restingTransform);
});

test("the intro can be skipped with the keyboard and stays skipped", async ({ page }) => {
  await page.goto("/");
  await introFor(page).getByRole("button", { name: "Skip intro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  await page.goto("/about");
  await page.goto("/");
  await expect(introFor(page)).toHaveCount(0);
});

test("an orientation change swaps the video and restores its scroll position", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect(scene).toHaveAttribute("src", /cover-portrait\.mp4$/);
  await expect.poll(() => sceneTime(scene)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await seekTo(page, .1);
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(.2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(scene).toHaveAttribute("src", /cover-landscape\.mp4$/);
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(.2);
  await expect(intro.getByRole("link", { name: "OBLAST home" })).toBeVisible();
});

test("a failed video uses the poster and keeps the intro skippable", async ({ page }) => {
  await page.route("**/media/intro/cover-*.mp4", (route) => route.abort());
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect(scene).toBeHidden();
  await expect(scene.locator("..")).toHaveCSS("background-image", /cover-landscape\.jpg/);
  await intro.getByRole("button", { name: "Skip intro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
});

test("reduced motion bypasses the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(introFor(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test.describe("mobile transition prewarm", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("defers shader compilation until the cover is gone", async ({ page }) => {
    await page.addInitScript(() => {
      const createShader = WebGL2RenderingContext.prototype.createShader;
      WebGL2RenderingContext.prototype.createShader = function (type) {
        const root = document.documentElement;
        root.dataset.testShaderPhase ??= root.dataset.intro ?? "none";
        return createShader.call(this, type);
      };
    });
    await page.goto("/");
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-intro", "cover");
    // Wait through the mobile warm-up window with the cover still pinned.
    await page.waitForTimeout(2400);
    expect(await root.getAttribute("data-test-shader-phase")).toBeNull();
    await seekTo(page, 1);
    await expect(root).toHaveAttribute("data-test-shader-phase", "done");
  });
});
