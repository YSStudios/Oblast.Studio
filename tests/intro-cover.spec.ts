import { expect, test, type Locator, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { projectHref } from "./projects";

const projectRequire = createRequire(`${process.cwd()}/package.json`);
const sharp = createRequire(projectRequire.resolve("next/package.json"))("sharp");

const introFor = (page: Page) => page.getByRole("region", { name: "Intro", exact: true });

const workLinks = (page: Page) => page.locator("#selected-work .project-grid > li > a");
const endOfIntro = 6.25;

async function seekTo(page: Page, screens: number) {
  await introFor(page).evaluate((intro, value) => {
    const top = intro.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + innerHeight * value, behavior: "instant" });
  }, screens);
}

async function expectWorkReady(page: Page) {
  const first = workLinks(page).first();
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(/\S/);
  await expect(first).toBeInViewport({ ratio: .9 });
  await expect(first).toHaveAttribute("href", /^\/work\//);
  // Check the actual hit target without letting a trial click scroll the page.
  await expect.poll(() => first.evaluate((link) => {
    const rect = link.getBoundingClientRect();
    const gap = rect.top - document.querySelector(".site-header")!.getBoundingClientRect().bottom;
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return { belowHeader: gap >= -2 && gap < 16, interactive: link.contains(hit) };
  })).toEqual({ belowHeader: true, interactive: true });
}

async function expectStagger(page: Page) {
  await seekTo(page, 5.67);
  await expect.poll(() => workLinks(page).evaluateAll(([first, second]) => {
    const a = first.getBoundingClientRect().top;
    const b = second.getBoundingClientRect().top;
    return a > 0 && a < innerHeight && b - a > 8;
  })).toBe(true);
}

async function forceVideoFallback(page: Page) {
  await page.route("**/media/flight/fused.glb", (route) => route.abort());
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

test("the resting cover masks a live flight with a sharp vector logo", async ({ page }) => {
  const sceneRequests: string[] = [];
  page.on("request", (request) => {
    if (/oblast-scene\.glb|sky\.hdr/.test(request.url())) sceneRequests.push(request.url());
  });
  await page.goto("/");
  const intro = introFor(page);
  const flight = intro.getByTestId("intro-flight");
  await expect(flight).toHaveAttribute("data-ready", "true", { timeout: 12000 });
  await expect(flight).toHaveCSS("opacity", "1");
  await expect(intro.locator("video")).toHaveCount(0);
  expect(sceneRequests).toEqual([]);

  const mask = intro.getByTestId("intro-logo-mask");
  const contour = intro.getByTestId("intro-logo-contour");
  await expect(mask).toBeVisible();
  expect(await contour.getAttribute("filter")).toBeNull();
  await expect(mask.locator('filter[id$="-edge"] feGaussianBlur')).toHaveAttribute("stdDeviation", "0 0");
  await expect(page.locator("[data-page-grain]")).toHaveCount(0);
  await expect(contour.locator("path")).toHaveAttribute("fill-rule", "evenodd");
  await expect(intro.getByRole("link", { name: "OBLAST home" })).toHaveCSS("cursor", "auto");
  await expect(intro.getByRole("button", { name: "Skip intro" })).toBeInViewport();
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
  let yellowPixels = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2];
    if (red >= 235 && green >= 225 && blue + 12 < green && red - green < 20) yellowPixels++;
  }
  await expect(heat.locator("use").last()).toHaveAttribute("stroke", "#eaff00");
  expect(yellowPixels).toBeGreaterThan(35);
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

test("the flight shows the ribbon, holograms and molten wordmark before the work grid and rewinds", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  const intro = introFor(page);
  const flight = intro.getByTestId("intro-flight");
  const root = page.locator("html");
  await expect(flight).toHaveAttribute("data-ready", "true", { timeout: 12000 });

  for (const [width, height] of [[1200, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => flight.evaluate((el: HTMLCanvasElement) => el.width / el.height))
      .toBeCloseTo(width / height, 2);
    // Sample the composite, excluding the top and bottom UI. WebGL clears its
    // drawing buffer after presentation.
    // Revisit the forming edge after the first project rises to verify reverse scroll.
    for (const screens of [1.05, 1.85, 3.175, 3.93, 4.8, 5.19, 5.57, 3.93]) {
      const rising = screens === 5.57;
      await seekTo(page, screens);
      if (rising) await expect(workLinks(page).first()).toBeInViewport();
      await expect(root).toHaveAttribute("data-intro", "scene");
      await expect(intro.getByTestId("intro-logo-mask").locator("..")).toHaveCSS("opacity", "0");
      await expect.poll(async () => {
        const clip = { x: 0, y: height * .1, width, height: height * .8 };
        // Keep thin specular bands in the narrow phone wordmark.
        const scale = screens >= 3.93 ? 2 : 1;
        const row = 240 * scale * 3;
        const pixels: Buffer = await sharp(await page.screenshot({ clip }))
          .resize(240 * scale, 160 * scale, { fit: "fill" }).removeAlpha().raw().toBuffer();
        const forming = screens === 3.93;
        const finish = screens >= 4.8;
        const bands = new Uint32Array(12);
        const accents = new Uint32Array(12);
        let yellow = 0, detail = 0, chrome = 0;
        let leftChrome = 0, leftYellow = 0, rightYellow = 0;
        const outerChrome = [0, 0], outerYellow = [0, 0];
        let centerChrome = 0;
        for (let i = 0; i < pixels.length; i += 3) {
          const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
          const isYellow = r > 155 && g > 160 && b + 45 < g;
          if (isYellow) yellow++;
          // Local contrast survives changes in the project photos’ palettes.
          if (i >= row && Math.abs(g - pixels[i - row]) > 24) detail++;
          // Check a band across the middle of the image. Require distributed
          // chrome reflections and yellow through the same parts of the mark.
          if ((!forming && !finish) || Math.abs(i / pixels.length - .5) > .12) continue;
          const x = (i % row) / row;
          const isChrome = r < 125 && g < 136 && b < 155 &&
            (pixels[i - 2 * row] > 190 || pixels[i + 2 * row] > 190);
          if (forming) {
            if (x < .5 && isChrome) leftChrome++;
            if (x < .5 && isYellow) leftYellow++;
            if (x >= .7 && isYellow) rightYellow++;
            continue;
          }
          // The work tiles are below this band. Allow wisps to veil individual
          // highlights, but require both materials in each outer quarter.
          if (x < .25 || x >= .75) {
            const side = x < .25 ? 0 : 1;
            if (isChrome) outerChrome[side]++;
            if (isYellow) outerYellow[side]++;
          } else if (isChrome && Math.abs(i / pixels.length - .5) < .055) {
            centerChrome++;
          }
          const bin = Math.floor(x * bands.length);
          if (bin < 2 || bin >= 10) continue;
          if (isYellow) accents[bin]++;
          if (isChrome) {
            bands[bin]++;
            chrome++;
          }
        }
        const project = screens === 1.85 || screens === 3.175;
        return {
          yellow: yellow > 15,
          fullSize: !rising || (centerChrome > 15 && Math.min(...outerChrome, ...outerYellow) >= 5),
          body: !project || detail > 150,
          formingFromLeft: !forming || (leftChrome > 8 && leftYellow > 8 &&
            rightYellow < Math.max(12, leftYellow * .08)),
          chrome: !finish || (chrome > 20 && bands.filter((count) => count >= 3).length >= 5),
          intertwined: !finish || bands.filter((count, bin) => count >= 3 && accents[bin] >= 3).length >= 2,
        };
      }, { timeout: 8000, message: `Flight at ${screens} screens in ${width}×${height}` })
        .toEqual({ yellow: true, fullSize: true, body: true, formingFromLeft: true, chrome: true, intertwined: true });
    }

    await seekTo(page, 5.19);
    await expect(workLinks(page).first()).not.toBeInViewport();
    if (width === 1200) await expectStagger(page);
    await seekTo(page, endOfIntro);
    await expect(root).toHaveAttribute("data-intro", "done");
    await expectWorkReady(page);
    if (width === 1200) {
      await expect.poll(() => workLinks(page).evaluateAll(([first, second]) =>
        Math.abs(first.getBoundingClientRect().top - second.getBoundingClientRect().top))).toBeLessThan(2);
      await expectStagger(page);
    }
    await seekTo(page, 5.19);
    await expect(root).toHaveAttribute("data-intro", "scene");
    await expect(workLinks(page).first()).not.toBeInViewport();
  }

  await seekTo(page, 0);
  await expect(root).toHaveAttribute("data-intro", "cover");
  await expect(flight.locator("..")).toHaveCSS("opacity", "1");
  await expect(intro.getByTestId("intro-logo-mask").locator("..")).toHaveCSS("opacity", "1");
  expect(errors).toEqual([]);
});

test("a failed flight falls back to a video that scrubs in both directions", async ({ page }) => {
  await forceVideoFallback(page);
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
  await seekTo(page, .75);
  await expect.poll(vectorScale).toBeGreaterThan(restingScale * 4);
  await expect(mask.locator("..")).toHaveCSS("transform", "none");
  const stageOpacity = () => scene.evaluate((element) => getComputedStyle(element.parentElement!).opacity);

  await seekTo(page, 3.25);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "scene");
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(1.8);
  await expect(mask.locator("..")).toHaveCSS("opacity", "0");
  expect(await scenePixels(scene)).not.toBe(restingFrame);

  await seekTo(page, endOfIntro);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  await expectWorkReady(page);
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
  await expectWorkReady(page);
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  await page.goto("/about");
  await page.goto("/");
  await expect(introFor(page)).toHaveCount(0);
  await expectWorkReady(page);
});

test("returning via the header restores the work grid without the intro distance", async ({ page }) => {
  await page.goto("/?intro");
  await introFor(page).getByRole("button", { name: "Skip intro" }).click();
  await expectWorkReady(page);
  const tile = workLinks(page).first();
  const href = await projectHref(tile);
  await tile.click();
  await expect(page).toHaveURL(href);
  await expect(page.locator("html")).not.toHaveAttribute("data-datamosh", "active");
  await expect(page.locator(".site-header")).toHaveCSS("opacity", "1");
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "OBLAST.STUDIO" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-datamosh", "active");
  await expectWorkReady(page);
});

test("an orientation change swaps the fallback video and restores its scroll position", async ({ page }) => {
  await forceVideoFallback(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect(scene).toHaveAttribute("src", /cover-portrait\.mp4$/);
  await expect.poll(() => sceneTime(scene)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await seekTo(page, .5);
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(.2);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(scene).toHaveAttribute("src", /cover-landscape\.mp4$/);
  await expect.poll(() => sceneTime(scene)).toBeGreaterThan(.2);
  await expect(intro.getByRole("button", { name: "Skip intro" })).toBeInViewport();
});

test("a failed video uses the poster and keeps the intro skippable", async ({ page }) => {
  await forceVideoFallback(page);
  await page.route("**/media/intro/cover-*.mp4", (route) => route.abort());
  await page.goto("/");
  const intro = introFor(page);
  const scene = intro.getByTestId("intro-scene");
  await expect(scene).toBeHidden();
  await expect(scene.locator("..")).toHaveCSS("background-image", /cover-landscape\.jpg/);
  await intro.getByRole("button", { name: "Skip intro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  await expectWorkReady(page);
});

test("reduced motion bypasses the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(introFor(page)).toHaveCount(0);
  await expectWorkReady(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test.describe("mobile transition prewarm", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("defers transition shaders until the flight is over", async ({ page }) => {
    await page.addInitScript(() => {
      const createShader = WebGL2RenderingContext.prototype.createShader;
      WebGL2RenderingContext.prototype.createShader = function (type) {
        if (this.canvas instanceof HTMLCanvasElement && this.canvas.matches("[data-active] > canvas")) {
          const root = document.documentElement;
          root.dataset.testShaderPhase ??= root.dataset.intro ?? "none";
        }
        return createShader.call(this, type);
      };
    });
    await page.goto("/");
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-intro", "cover");
    await expect(introFor(page).getByTestId("intro-flight")).toHaveAttribute("data-ready", "true", { timeout: 12000 });
    // Wait through the mobile warm-up window with the cover still pinned.
    await page.waitForTimeout(2400);
    expect(await root.getAttribute("data-test-shader-phase")).toBeNull();
    await seekTo(page, endOfIntro);
    await expect(root).toHaveAttribute("data-test-shader-phase", "done");
  });
});
