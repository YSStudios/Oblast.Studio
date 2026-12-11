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

async function logoEdgeNear(page: Page, anchors: { x: number; y: number }[]) {
  return introFor(page).getByTestId("intro-logo-contour").locator("path").evaluate((path: SVGPathElement, targets) => {
    const matrix = path.getScreenCTM()!;
    const length = path.getTotalLength();
    const samples = Array.from({ length: 400 }, (_, i) => {
      const { x, y } = path.getPointAtLength(length * i / 399).matrixTransform(matrix);
      return { x, y };
    });
    return targets.map((target) => samples.reduce((closest, point) =>
      Math.hypot(point.x - target.x, point.y - target.y) < Math.hypot(closest.x - target.x, closest.y - target.y)
        ? point : closest));
  }, anchors);
}

test("the resting cover uses its vector logo without a canvas overlay", async ({ page }) => {
  const sceneRequests: string[] = [];
  page.on("request", (request) => {
    if (/oblast-scene\.glb|sky\.hdr/.test(request.url())) sceneRequests.push(request.url());
  });
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect.poll(() => sceneTime(scene)).toBe(0);
  await expect(intro.locator("canvas")).toHaveCount(0);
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

test("heat follows the bending SVG edge and fades without affecting the white cover", async ({ page }) => {
  await page.goto("/");
  const intro = introFor(page);
  const path = intro.getByTestId("intro-logo-contour").locator("path");
  const heat = intro.getByTestId("intro-logo-heat");
  const original = await path.getAttribute("d");
  expect(original).toBeTruthy();

  const outside = { x: 230, y: 80, width: 420, height: 96 };
  const whiteBefore = await page.screenshot({ clip: outside });
  await page.mouse.move(360, 120);
  await page.mouse.move(530, 135, { steps: 8 });
  await expect(path).toHaveAttribute("d", original!);
  await expect(heat).toHaveAttribute("visibility", "hidden");

  const edge = await logoEdgeNear(page, [{ x: 360, y: 315 }, { x: 445, y: 290 }, { x: 525, y: 280 }]);
  for (const point of edge) await page.mouse.move(point.x, point.y, { steps: 5 });
  await expect(path).not.toHaveAttribute("d", original!);
  await expect(heat).toHaveAttribute("visibility", "visible");
  const stroke = await page.screenshot({ clip: { x: 320, y: 245, width: 250, height: 120 } });
  const pixels: Buffer = await sharp(stroke).removeAlpha().raw().toBuffer();
  let pinkPixels = 0;
  let yellowPixels = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
    if (red > 198 && red > green + 18 && blue > green + 7) pinkPixels++;
    if (red >= 235 && green >= 225 && blue + 12 < green && red - green < 20) yellowPixels++;
  }
  expect(pinkPixels).toBeGreaterThan(35);
  expect(yellowPixels).toBeGreaterThan(35);
  await expect(intro.locator("canvas")).toHaveCount(0);
  expect(await page.screenshot({ clip: outside })).toEqual(whiteBefore);
  await expect(path).toHaveAttribute("d", original!);
  await expect(heat).toHaveAttribute("visibility", "hidden");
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
