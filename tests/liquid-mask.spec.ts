import { expect, test, type Page } from "@playwright/test";
import { createRequire } from "node:module";
const projectRequire = createRequire(`${process.cwd()}/package.json`);
const sharp = createRequire(projectRequire.resolve("next/package.json"))("sharp");

async function scrollTo(page: Page, top: number) {
  // Await the browser's actual scroll event, not only its synchronously updated
  // scrollY. Software WebGL can delay event delivery while warming shaders.
  await page.evaluate((position) => new Promise<void>((resolve) => {
    if (window.scrollY === position) { resolve(); return; }
    window.addEventListener("scroll", () => resolve(), { once: true });
    window.scrollTo({ top: position, behavior: "instant" });
  }), top);
}

test("intro animates grain with idle fluid, skips, and stays skipped on return", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const stats = { draws: 0, frames: 0 };
    const clear = WebGL2RenderingContext.prototype.clear;
    WebGL2RenderingContext.prototype.clear = function (mask: number) {
      if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) stats.frames++;
      return clear.call(this, mask);
    };
    Object.assign(window, { liquidStats: stats });
    for (const key of ["drawArrays", "drawElements"] as const) {
      const original = WebGL2RenderingContext.prototype[key];
      // Instrument actual GPU submissions, rather than the component's state.
      Object.defineProperty(WebGL2RenderingContext.prototype, key, { value: function (...args: number[]) {
        stats.draws++;
        return Reflect.apply(original, this, args);
      } });
    }
  });
  await page.goto("/");
  const intro = page.getByRole("region", { name: "Intro", exact: true });
  await expect(intro).toHaveAttribute("data-liquid-state", "complete", { timeout: 25000 });
  await expect(intro.locator("canvas")).toBeVisible();
  await page.waitForTimeout(1500); // Allow the asynchronous HDR upgrade to settle.
  const count = () => page.evaluate(() => (window as unknown as { liquidStats: { draws: number } }).liquidStats.draws);
  const frameCount = () => page.evaluate(() => (window as unknown as { liquidStats: { frames: number } }).liquidStats.frames);
  const before = await count();
  const framesBefore = await frameCount();
  expect(before).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  // Grain is now a page-wide CSS layer (PageGrain), so the resting scene no
  // longer needs to re-render for it: the canvas must stay (nearly) idle.
  expect(await frameCount() - framesBefore, "the resting scene must stay idle at a bounded cadence").toBeLessThanOrEqual(10);
  await expect(page.getByTestId("intro-logo-mask")).toHaveAttribute("data-hover-state", "idle");
  const grainA = await page.screenshot({ path: "test-results/liquid-intro-settled.png" });
  await page.waitForTimeout(200);
  const grainB = await page.screenshot();
  const grainRegion = { left: 230, top: 490, width: 30, height: 20 };
  const pixelsA = await sharp(grainA).extract(grainRegion).removeAlpha().raw().toBuffer();
  const pixelsB = await sharp(grainB).extract(grainRegion).removeAlpha().raw().toBuffer();
  let animatedPixels = 0;
  for (let i = 0; i < pixelsA.length; i += 3) if (Math.abs(pixelsA[i] - pixelsB[i]) > 1) animatedPixels++;
  expect(animatedPixels, "grain must visibly animate inside the resting aperture").toBeGreaterThan(100);
  // Skip is focus-only in the text-free intro: activate it from the keyboard.
  await page.getByRole("button", { name: "Skip intro" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  // The scene stays mounted (scrolling back up must work) but is fully faded.
  await expect.poll(() => intro.locator("canvas").evaluate((c) =>
    getComputedStyle(c.closest('[class*="stage"]') as Element).opacity)).toBe("0");
  await page.goto("/about");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("fluid warps the SVG opening, reveals more background, and carries a heat rim", async ({ page }) => {
  test.setTimeout(75000); // two full settle cycles (6.5s each) plus scrolling
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error" || msg.text().includes("Fluid hover unavailable")) errors.push(msg.text()); });
  await page.goto("/");
  const intro = page.getByRole("region", { name: "Intro", exact: true });
  await expect(intro).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  const svg = page.getByTestId("intro-logo-mask");
  const contour = page.getByTestId("intro-logo-contour");
  await expect(svg).toHaveAttribute("preserveAspectRatio", "none");
  await expect(contour.locator("g")).toHaveAttribute("transform", "translate(10 31.1) scale(0.153846)");
  await expect(contour.locator("path")).toHaveAttribute("fill-rule", "evenodd");
  await expect(svg.locator('path[stroke="black"]')).toHaveCount(0);
  const originalPath = await contour.locator("path").getAttribute("d");
  await page.waitForTimeout(1200);
  const before = await page.screenshot({ path: "test-results/liquid-logo-restored.png" });
  await page.mouse.move(260, 180);
  await page.waitForTimeout(150);
  await expect(svg).toHaveAttribute("data-hover-state", "idle");
  // Travel along the upper OB contour, rather than painting separate holes.
  await page.mouse.move(420, 365);
  await expect(svg).toHaveAttribute("data-hover-state", "active", { timeout: 5000 });
  await expect(svg, "the original SVG must not remain underneath the deformation").toBeHidden();
  await page.mouse.move(540, 345, { steps: 8 });
  await page.mouse.move(650, 365, { steps: 8 });
  await page.mouse.move(790, 340, { steps: 8 });
  const during = await page.screenshot({ path: "test-results/liquid-contour-heat.png" });
  const region = { left: 180, top: 280, width: 850, height: 340 };
  const a = await sharp(before).extract(region).removeAlpha().raw().toBuffer();
  const b = await sharp(during).extract(region).removeAlpha().raw().toBuffer();
  const originalCore = await sharp("public/brand/ob-symbol.svg").resize(960, 341, { fit: "fill" })
    .ensureAlpha().extractChannel("alpha").threshold(250).dilate(8).toColourspace("b-w").raw().toBuffer();
  let changedPixels = 0, heatedPixels = 0, revealedPixels = 0, movedCorePixels = 0;
  for (let i = 0; i < a.length; i += 3) {
    const changed = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 20;
    if (changed) changedPixels++;
    // "White" allows for the page grain.
    if (a[i] > 215 && a[i + 1] > 215 && a[i + 2] > 215 && b[i] < 190 && b[i + 2] >= b[i] * .9) revealedPixels++;
    if (changed && b[i] > 180 && b[i] > b[i + 1] * 1.3 && b[i] > b[i + 2] * 1.1) heatedPixels++;
    const pixel = i / 3, x = region.left + pixel % region.width, y = region.top + Math.floor(pixel / region.width);
    const coreIndex = (y - 280) * 960 + x - 120;
    if (coreIndex >= 0 && coreIndex < originalCore.length && originalCore[coreIndex] > 250 &&
      // Was dark scene; now light plate OR the (broad, coloured) heat lip.
      a[i] < 220 && a[i + 2] < 240 && Math.max(b[i], b[i + 1], b[i + 2]) > 235 &&
      Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 40) movedCorePixels++;
  }
  expect(changedPixels, "the actual cutout must visibly morph").toBeGreaterThan(2500);
  expect(revealedPixels, "the SVG must open to expose real background, not only add a colored outline").toBeGreaterThan(2000);
  // The hover is a subtle water ripple now (the silhouette barely drifts), so
  // only a modest number of core pixels change — but some must, still.
  expect(movedCorePixels, "the original cutout core must move too; a permanent hard inner edge is forbidden").toBeGreaterThan(30);
  expect(heatedPixels, "the contour must show a visible red/orange heat rim").toBeGreaterThan(400);
  const distant = { left: 20, top: 170, width: 100, height: 150 };
  const whiteBefore = await sharp(before).extract(distant).raw().toBuffer();
  const whiteDuring = await sharp(during).extract(distant).raw().toBuffer();
  // Page grain animates everywhere, so compare within a small grain tolerance.
  let distantChanged = 0;
  for (let i = 0; i < whiteBefore.length; i++) if (Math.abs(whiteBefore[i] - whiteDuring[i]) > 40) distantChanged++;
  expect(distantChanged, "distant white space must not become a separate reveal").toBe(0);
  await page.waitForTimeout(200);
  const flowing = await page.screenshot({ path: "test-results/liquid-contour-wake.png" });
  expect(Buffer.compare(during, flowing)).not.toBe(0);
  await page.mouse.move(791, 340);
  await page.waitForTimeout(1000);
  await expect(svg, "the slower wake should remain alive after one second").toHaveAttribute("data-hover-state", "active");
  await expect(svg).toHaveAttribute("data-hover-state", "idle", { timeout: 10000 });
  expect(await contour.locator("path").getAttribute("d")).toBe(originalPath);
  await expect(svg).toBeVisible();
  // The clean SVG returns with its counters; while active they are allowed
  // to travel and stretch with the actual deformation map.
  const settled = await page.screenshot();
  for (const counter of [{ left: 440, top: 435, width: 15, height: 15 }, { left: 830, top: 385, width: 15, height: 10 }]) {
    const c = await sharp(before).extract(counter).raw().toBuffer();
    const d = await sharp(settled).extract(counter).raw().toBuffer();
    // The resting cutout drifts gently (cutoutIdle) and grain animates, so
    // instead of byte-identity require both frames to be closed white plate.
    let open = 0;
    for (let i = 0; i < c.length; i++) if (c[i] < 210 || d[i] < 210) open++;
    expect(open, "counters must return to closed white plate at rest").toBe(0);
  }
  await page.mouse.move(450, 360);
  await expect(svg).toHaveAttribute("data-hover-state", "active");
  await scrollTo(page, 120);
  await expect(svg, "scroll must continue the existing warp").toHaveAttribute("data-hover-state", "active");
  await page.waitForTimeout(150);
  await expect(svg).toHaveAttribute("data-hover-state", "active");
  // Settle is 6.5s after the last input (longer trails) plus scroll momentum.
  await expect(svg).toHaveAttribute("data-hover-state", "idle", { timeout: 10000 });
  expect(errors).toEqual([]);
});

test("the scene behind the aperture stays undistorted in the centre (blur only at top/bottom)", async ({ page }) => {
  test.setTimeout(45000);
  // Test-only, one-shot readback of the scene immediately BEFORE the mask pass.
  // Production rendering only uses the GPU framebuffer copy, never readPixels.
  await page.addInitScript(() => {
    const probe = { requested: false, frame: null as null | { width: number; height: number; pixels: Uint8Array } };
    Object.assign(window, { sceneProbe: probe });
    const original = WebGL2RenderingContext.prototype.copyTexSubImage2D;
    Object.defineProperty(WebGL2RenderingContext.prototype, "copyTexSubImage2D", {
      value: function (this: WebGL2RenderingContext, ...args: number[]) {
        if (probe.requested) {
          const width = this.drawingBufferWidth, height = this.drawingBufferHeight;
          const pixels = new Uint8Array(width * height * 4);
          this.readPixels(0, 0, width, height, this.RGBA, this.UNSIGNED_BYTE, pixels);
          probe.frame = { width, height, pixels }; probe.requested = false;
        }
        return Reflect.apply(original, this, args);
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  await page.mouse.move(420, 365);
  await expect(page.getByTestId("intro-logo-mask")).toHaveAttribute("data-hover-state", "active");
  await page.mouse.move(600, 380, { steps: 12 });
  await page.mouse.move(800, 450, { steps: 12 });
  await page.evaluate(() => { (window as unknown as { sceneProbe: { requested: boolean } }).sceneProbe.requested = true; });
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { sceneProbe: { frame: unknown } }).sceneProbe.frame)).toBeTruthy();
  const roi = { left: 540, top: 340, width: 420, height: 230 };
  const original = await page.evaluate((region) => {
    const frame = (window as unknown as { sceneProbe: { frame: { width: number; height: number; pixels: Uint8Array } } }).sceneProbe.frame;
    const data: number[] = [];
    for (let y = region.top; y < region.top + region.height; y++) for (let x = region.left; x < region.left + region.width; x++) {
      const i = ((frame.height - 1 - y) * frame.width + x) * 4;
      data.push(frame.pixels[i], frame.pixels[i + 1], frame.pixels[i + 2]);
    }
    return data;
  }, roi);
  const screenshot = await page.screenshot({ path: "test-results/liquid-mask-chromatic.png" });
  const actual = await sharp(screenshot).extract(roi).removeAlpha().raw().toBuffer();
  const mask = Buffer.alloc(roi.width * roi.height);
  for (let i = 0; i < mask.length; i++) {
    const p = i * 3;
    if (Math.max(actual[p], actual[p + 1], actual[p + 2]) < 240 && actual[p + 2] >= actual[p] * .9) mask[i] = 255;
  }
  const interior = await sharp(mask, { raw: { width: roi.width, height: roi.height, channels: 1 } }).dilate(12).toColourspace("b-w").raw().toBuffer();
  let checked = 0, unchanged = 0;
  for (let i = 0; i < interior.length; i++) {
    if (interior[i] < 250) continue;
    checked++;
    const p = i * 3;
    // The page grain (a DOM layer, absent from the framebuffer probe, opacity
    // .14) shifts pixels by up to ~36 levels; real lens distortion moves them far more.
    if (Math.max(Math.abs(actual[p] - original[p]), Math.abs(actual[p + 1] - original[p + 1]), Math.abs(actual[p + 2] - original[p + 2])) <= 40) unchanged++;
  }
  expect(checked, "must compare actual visible scene interior").toBeGreaterThan(1000);
  // No whole-scene barrel distortion: most of the interior still matches the
  // raw framebuffer. The rest blur and the hover lens near the cursor are
  // deliberate and local — as is the directional hover smear around the
  // cursor, which sits inside this region — so allow ~30% of pixels to differ.
  expect(unchanged / checked, "the scene inside the cutout must not be barrel-distorted").toBeGreaterThan(.7);
});

test("scroll alone wakes the fluid and it reforms after the trailing wake", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  const svg = page.getByTestId("intro-logo-mask");
  await expect(svg).toHaveAttribute("data-hover-state", "idle");
  await scrollTo(page, 90);
  await expect(svg, "scroll must drive fluid without requiring mouse movement").toHaveAttribute("data-hover-state", "active");
  await expect(svg).toBeHidden();
  await page.waitForTimeout(150);
  const scrollFrame = await page.screenshot({ path: "test-results/liquid-scroll-warp.png" });
  const pixels = await sharp(scrollFrame).removeAlpha().raw().toBuffer();
  let heat = 0;
  for (let i = 0; i < pixels.length; i += 3) if (pixels[i] > 180 && pixels[i] > pixels[i + 1] * 1.3 && pixels[i] > pixels[i + 2] * 1.1) heat++;
  expect(heat, "scroll must visibly warp/heat the boundary, rather than only change an activity flag").toBeGreaterThan(60);
  await scrollTo(page, 180);
  await page.waitForTimeout(120);
  await expect(svg).toHaveAttribute("data-hover-state", "active");
  await expect(svg).toHaveAttribute("data-hover-state", "idle", { timeout: 10000 });
  await expect(svg).toBeVisible();
});

test("all presets render actual assets and protected pixels stay identical", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/lab/liquid-mask");
  await expect(page.getByTestId("liquid-preview").locator("canvas")).toBeVisible();
  await page.waitForTimeout(3000);
  for (const mode of ["seal", "ink", "ripple", "wake", "logo", "sweep"]) {
    await page.getByRole("combobox", { name: "Preset", exact: true }).selectOption(mode);
    await page.waitForTimeout(350);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByTestId("liquid-preview").screenshot({ path: `test-results/liquid-${mode}.png` });
    await expect(page.getByText("WebGL is unavailable.", { exact: false })).toHaveCount(0);
  }
  await page.getByRole("combobox", { name: "Preset", exact: true }).selectOption("seal");
  await page.getByLabel("Checkerboard and text").check();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByLabel("Time", { exact: true }).fill("0.9");
  await page.getByLabel("Original / processed split").check();
  await page.waitForTimeout(200);
  const preview = page.getByTestId("liquid-preview");
  const original = await preview.screenshot();
  await page.getByLabel("Original / processed split").uncheck();
  await page.waitForTimeout(200);
  const processed = await preview.screenshot();
  const metadata = await sharp(original).metadata();
  const region = { left: Math.floor(metadata.width * .27), top: Math.floor(metadata.height * .46), width: 70, height: 40 };
  const a = await sharp(original).extract(region).raw().toBuffer();
  const b = await sharp(processed).extract(region).raw().toBuffer();
  expect(new Set(a).size, "comparison region must contain actual test content, not a blank plate").toBeGreaterThan(4);
  expect(Buffer.compare(a, b), "protected interior must be byte-identical to original").toBe(0);
  const outside = await sharp(processed).extract({ left: 2, top: 2, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  expect([...outside]).toEqual([255, 255, 255]);
  await page.getByRole("combobox", { name: "Debug view", exact: true }).selectOption("1");
  await page.waitForTimeout(100);
  const alpha = await preview.screenshot({ path: "test-results/liquid-alpha.png" });
  const insideAlpha = await sharp(alpha).extract({ left: Math.floor(metadata.width / 2), top: Math.floor(metadata.height / 2), width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  const outsideAlpha = await sharp(alpha).extract({ left: 2, top: 2, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  expect([...insideAlpha]).toEqual([255, 255, 255]);
  expect([...outsideAlpha]).toEqual([0, 0, 0]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  expect((await download).suggestedFilename()).toBe("oblast-liquid-seal.json");
  expect(errors.filter((s) => !s.includes("favicon"))).toEqual([]);
});

test("narrow viewport and orientation resize keep the intro and navigation usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const intro = page.getByRole("region", { name: "Intro", exact: true });
  await expect(intro).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  // The intro is text-free: the logo is its only link and must stay usable.
  await expect(intro.getByRole("link", { name: "OBLAST home", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/liquid-mobile.png" });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: "test-results/liquid-landscape.png" });
  await page.evaluate(() => window.scrollTo(0, 250));
  await expect(intro.getByRole("link", { name: "OBLAST home", exact: true })).toBeVisible();
  await expect(intro.getByRole("link", { name: "OBLAST home", exact: true })).not.toHaveAttribute("inert", "");
});

test("a failed scene load aborts into clean site content", async ({ page }) => {
  await page.route("**/media/intro/oblast-scene.glb", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveCount(0, { timeout: 10000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
});

test("scrolling back up through the finished intro restores the scene and cutout", async ({ page }) => {
  await page.goto("/");
  const intro = page.getByRole("region", { name: "Intro", exact: true });
  await expect(intro).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  const end = await intro.evaluate((el) => (el as HTMLElement).offsetTop + (el as HTMLElement).offsetHeight);
  await scrollTo(page, end + 400);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "done");
  // Reverse all the way back to the start of the timeline.
  for (const top of [end - 200, Math.round(end / 2), 200, 0]) await scrollTo(page, top);
  await expect(page.locator("html")).toHaveAttribute("data-intro", "cover");
  await expect(intro.locator("canvas")).toHaveCount(1);
  await expect.poll(() => intro.locator("canvas").evaluate((c) =>
    getComputedStyle(c.closest('[class*="stage"]') as Element).opacity)).toBe("1");
  const svg = page.getByTestId("intro-logo-mask");
  // Scrolling back wakes the fluid; the SVG returns once it settles (6.5s).
  await expect(svg).toBeVisible({ timeout: 10000 });
  // The cutout is still alive: idle drift keeps moving and hover still wakes the fluid.
  const contour = page.getByTestId("intro-logo-contour");
  const t1 = await contour.getAttribute("transform");
  // Software WebGL can starve rAF while the returning scene re-renders, so
  // poll for movement instead of sampling one fixed window.
  await expect.poll(() => contour.getAttribute("transform"), { timeout: 4000 }).not.toBe(t1);
  await page.mouse.move(260, 180);
  await page.mouse.move(420, 365, { steps: 6 });
  await expect(svg).toHaveAttribute("data-hover-state", "active", { timeout: 5000 });
});

test("reduced motion and context loss leave accessible clean content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  await expect(page.locator('section[aria-label="Intro"] canvas')).toBeVisible();
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveAttribute("data-liquid-state", "complete", { timeout: 20000 });
  await page.locator('section[aria-label="Intro"] canvas').evaluate((canvas) => {
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(page.getByRole("region", { name: "Intro", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
