import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { gunzipSync } from "three/addons/libs/fflate.module.js";
import { alloy } from "./alloy";
import { hologram } from "./hologram";
import { departure } from "../timing";
import { trail } from "./trail";
import { bindCasting, contact, ribbonGuide } from "./formation";

const root = "/media/flight/";
const ramp = (a: number, b: number, p: number) => T.MathUtils.smoothstep(p, a, b);
const mix = T.MathUtils.lerp;

async function loadFlight() {
  const gltf = new GLTFLoader();
  const loader = new T.TextureLoader();
  const texture = async (src: string) => {
    const t = await loader.loadAsync(src);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const reflectionMap = async (name: string) => {
    const r = await fetch(root + name);
    if (!r.ok) throw new Error("Unable to load the metal reflection map");
    const data = gunzipSync(new Uint8Array(await r.arrayBuffer()));
    const field = new T.Data3DTexture(data, 112, 64, 32);
    field.format = T.RGFormat;
    field.minFilter = field.magFilter = T.LinearFilter;
    field.needsUpdate = true;
    return field;
  };
  const [sigil, logo, volume, reflectedMark, sky, bank, cumulus, wisp, display, phones] = await Promise.all([
    gltf.loadAsync(root + "sigil.glb"),
    gltf.loadAsync(root + "fused.glb"),
    reflectionMap("field.bin"),
    reflectionMap("fused.bin"),
    texture(root + "sky.webp"),
    texture(root + "bank.webp"),
    texture(root + "cumulus.webp"),
    texture(root + "wisp.webp"),
    texture("/media/projects/ls-graphics/mockup-02.webp"),
    texture("/media/projects/ls-graphics/mockup-03.webp"),
  ]);
  return { sigil, logo, volume, reflectedMark, sky, bank, cumulus, wisp, display, phones };
}

// Progress, camera Z, horizontal and vertical drift. Slow down alongside
// each print, go around its outside edge and level off for the wordmark.
const stops = [
  [0, 8.9, 0, 0],
  [0.085, 7.25, 0.13, -0.07],
  [0.16, 2.2, -0.68, 0.25],
  [0.218, -1.4, 0.1, 0.25],
  [0.29, -5.4, 0.65, 0.01],
  [0.37, -9, -0.15, 0.13],
  [0.402, -10.7, 0.46, 0.2],
  [0.48, -20, 1.44, -0.38],
  [0.54, -24.6, -0.38, -0.14],
  [0.635, -29, 0.25, 0.09],
  [0.662, -31.5, -0.66, 0.18],
  [0.73, -43, -1.18, -0.16],
  [0.765, -47.3, -1.68, -0.38],
  [0.812, -49.35, -0.48, -0.08],
  [0.887, -50, 0, 0],
  [1, -50, 0, 0],
];
function travel(p: number, axis: number) {
  let i = 0;
  while (i < stops.length - 2 && stops[i + 1][0] < p) i++;
  const a = stops[i],
    b = stops[i + 1],
    prev = stops[Math.max(0, i - 1)],
    next = stops[Math.min(i + 2, stops.length - 1)];
  const t = (p - a[0]) / (b[0] - a[0]);
  const slope = (x: number, y: number) => (x * y > 0 ? (2 * x * y) / (x + y) : 0);
  const d = b[axis] - a[axis];
  return (
    mix(a[axis], b[axis], t * t * (3 - 2 * t)) +
    t * (1 - t) * ((1 - t) * slope(a[axis] - prev[axis], d) - t * slope(d, next[axis] - b[axis]))
  );
}

export async function createFlight(
  canvas: HTMLCanvasElement,
  progress: { current: number },
  signal: AbortSignal,
  fallback: () => void,
) {
  const { sigil, logo, volume, reflectedMark, sky, bank, cumulus, wisp, display, phones } =
    await loadFlight();
  if (signal.aborted) return;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(53, 1, 0.075, 140);
  const lens = new T.Vector3(0, 0, 0);
  const pointer = new T.Vector2(),
    target = new T.Vector2();
  const plane = new T.PlaneGeometry(1, 1);
  function panel(map: T.Texture, order: number) {
    const mesh = new T.Mesh(plane, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  }
  const skyPlane = panel(sky, -200);
  const cards = [display, phones].map((map, i) => {
    map.anisotropy = 4;
    const mesh = new T.Mesh(new T.BufferGeometry(), hologram(map, i ? 1 : -1));
    mesh.renderOrder = i ? -39 : -19;
    scene.add(mesh);
    return mesh;
  });

  // Layers of sunlit vapour in world space. Negative depth is forward.
  const layers = [
    [bank, -8, -4.45, 17, 18, 0.85],
    [cumulus, 6, -2.9, 14, 12, 0.82],
    [wisp, -4, 2, 11, 16, 0.66],
    [cumulus, -6, -0.7, 8, 11, 0.92],
    [bank, 5, -2.4, 6, 13, 0.9],
    [wisp, 4, 0.3, 2, 11, 0.65],
    [bank, 0, -3.8, 25, 23, 0.91],
    [cumulus, -8, -1, 21, 14, 0.91],
    [wisp, -4, -2.06, 16, 12, 0.49],
    [cumulus, 7, 1, 28, 16, 0.7],
    [bank, 1, -4, 32, 22, 0.96],
    [wisp, 0, 0, 26, 15, 0.7],
    [bank, -7, -3, 37, 12, 0.81],
    [cumulus, 8, 0.1, 41, 15, 0.9],
    [wisp, 4, -1.74, 35.5, 12, 0.6],
    [bank, -3, -2, 50, 18, 0.98],
    [cumulus, 5.3, 0.32, 48, 15, 0.78],
    [wisp, -3.1, 0.5, 46, 15, 0.74],
    [cumulus, -8, -1.5, 63, 18, 0.96],
    [bank, 8.8, -4.5, 60, 17, 0.82],
    [wisp, 4, 3, 58, 13, 0.46],
    [bank, -1, -6.2, 69, 31, 0.93],
    [wisp, -3.5, -2.55, 55, 13, 0.38],
  ] as const;
  // Hand the approaching clouds from the sky to a soft foreground veil.
  // A depth-tested billboard would slice a hard line through the metal.
  const clouds = layers.map(([map, x, y, z, w, opacity]) => {
    const mist = panel(map, 100 - z);
    mist.material.depthTest = false;
    return { mesh: panel(map, -100 - z), mist, x, y, z, w, opacity };
  });
  // The first row of work brings a low bank of cloud with it. Different
  // distances keep the three layers moving in parallax with the viewer.
  const foreground = (
    [
      [cumulus, -0.27, 8.5, 0, 0.93],
      [bank, 0.24, 6.8, 0.085, 0.96],
      [wisp, -0.04, 5, 0.025, 0.69],
    ] as const
  ).map(([map, offset, depth, delay, opacity]) => {
    const mesh = panel(map, 100 - depth);
    mesh.material.depthTest = false;
    return { mesh, offset, depth, delay, opacity };
  });
  const view = new T.Vector2();
  const metal = (finish: Parameters<typeof alloy>[2]) => alloy(sky, volume, finish, lens);
  const silver = metal("alloy"),
    yellow = metal("citron"),
    chrome = alloy(sky, reflectedMark, "crest", lens),
    enamel = alloy(sky, reflectedMark, "inlay", lens);
  const strand = metal("strand"),
    thread = metal("thread");
  const materials = [silver, yellow, chrome, enamel, strand, thread];
  const sculpture = sigil.scene;
  const mark = logo.scene;
  const enamelContact = ribbonGuide(mark.getObjectByName("citron") as T.Mesh);
  for (const group of [sculpture, mark]) {
    group.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.material.dispose();
        m.renderOrder = -61;
        const accent = m.name === "citron";
        if (group === mark && !accent) bindCasting(m.geometry);
        m.material = group === mark ? (accent ? enamel : chrome) : accent ? yellow : silver;
      }
    });
    scene.add(group);
  }
  const currents = [strand, thread].map((mat) => {
    const mesh = new T.Mesh(new T.BufferGeometry(), mat);
    mesh.renderOrder = -60;
    scene.add(mesh);
    return mesh;
  });

  // Each drop caps a live strand, in the same local space as the mark.
  const dropShape = new T.SphereGeometry(1, 32, 20);
  const drops = [metal("pool"), metal("bead")].map((material) => {
    materials.push(material);
    const drop = new T.Mesh(dropShape, material);
    drop.renderOrder = -59;
    mark.add(drop);
    return drop;
  });

  let width = 1,
    span = 1,
    frame = 0,
    previous = 0,
    lastProgress = -1,
    clock = 0;
  let budget = 2950000;
  let slowFrames = 0;
  function resolution(w: number, h: number) {
    // Preserve enough horizontal samples for the silver hairlines on phones.
    const floor = T.MathUtils.clamp(600 / w, 0.92, 1.42);
    return Math.min(window.devicePixelRatio, 1.65, Math.max(floor, Math.sqrt(budget / (w * h))));
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(resolution(w, h));
    renderer.setSize(w, h, false);
    span = Math.min(1, aspect / 1.35);
    const nextWidth = Math.max(0.18, Math.round(span * 50) / 50);
    if (width !== nextWidth || !currents[0].geometry.attributes.position) {
      width = nextWidth;
      const geometries = trail(width);
      const end = geometries[0].getAttribute("centerline");
      for (const m of currents) m.material.uniforms.restEnd.value.fromBufferAttribute(end, end.count - 1);
      [...currents, ...cards].forEach((m, i) => {
        m.geometry.dispose();
        m.geometry = geometries[i];
      });
    }
    lastProgress = -1;
  }
  function move(e: PointerEvent) {
    target.set(e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight);
    lens.set(
      e.clientX * renderer.getPixelRatio(),
      (canvas.clientHeight - e.clientY) * renderer.getPixelRatio(),
      1,
    );
  }
  function leave() {
    target.set(0, 0);
    lens.z = 0;
  }
  function draw(now: number) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(draw);
    const p = progress.current,
      dt = Math.min(0.08, (now - previous) / 1000);
    if (p >= 1 && lastProgress >= 1) return;
    if (lastProgress === p && lens.z < 0.1 && dt < 0.032) return;
    // Sustained slow frames on integrated graphics and software WebGL:
    // lower only the internal render target. SVG and text remain at native DPI.
    slowFrames = dt > 0.052 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames >= 8 && renderer.getPixelRatio() > 0.93) {
      budget = Math.floor(canvas.width * canvas.height * 0.63);
      const ratio = resolution(canvas.clientWidth, canvas.clientHeight);
      if (ratio < renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
      slowFrames = 0;
    }
    lastProgress = p;
    previous = now;
    clock += dt;
    const t = clock;
    pointer.lerp(target, 1 - Math.exp(-dt * 4));
    lens.z *= Math.exp(-dt * 2.6);
    const x = travel(p, 2) * span,
      y = travel(p, 3),
      z = travel(p, 1);
    const hover = 1 - ramp(0.01, 0.19, p);
    const arc = Math.sin(Math.PI * ramp(0.18, 0.86, p));
    camera.position.set(
      x + pointer.x * (0.2 + 0.27 * hover) * span,
      y + 0.06 * Math.sin(t * 0.52) + pointer.y * 0.21,
      z,
    );
    camera.rotation.set(
      0.019 * arc * Math.sin(15 * p),
      0.024 * arc * Math.cos(18 * p),
      0.048 * arc * Math.sin(21 * p),
      "YXZ",
    );
    const bgWidth = Math.max(225, 137 * camera.aspect);
    skyPlane.scale.set(bgWidth, bgWidth / 1.6, 1);
    skyPlane.position.set(
      x * 0.4 + 2 * Math.sin(t * 0.054),
      y * 0.4 - 15 * hover + 3 * Math.sin(8 * p),
      z - 101,
    );
    clouds.forEach(({ mesh, mist, x: cx, y: cy, z: cz, w, opacity }, i) => {
      const d = z + cz;
      const near = 1 - ramp(4.2, 10, d);
      mist.visible = d > 0.65 && near > 0;
      mesh.visible = d < 37 && near < 1;
      if (!mesh.visible && !mist.visible) return;
      mesh.position.set(
        cx * (0.61 + 0.39 * span) + 0.36 * Math.sin(0.086 * t + 2 * i),
        cy + 0.1 * Math.sin(0.14 * t + i),
        -cz,
      );
      mesh.scale.set(w, (w * 9) / 16, 1);
      const density = opacity * ramp(0.65, 4, d) * (1 - ramp(21, 37, d)) * (1 - 0.46 * hover);
      mesh.material.opacity = density * (1 - near);
      if (mist.visible) {
        mist.position.copy(mesh.position);
        mist.scale.copy(mesh.scale);
        mist.material.opacity =
          density * near * (0.86 - 0.46 * ramp(0.69, 0.74, p) + 0.23 * ramp(0.762, 0.79, p));
      }
    });

    const arrival = T.MathUtils.clamp((p - departure) / (1 - departure), 0, 1);
    foreground.forEach(({ mesh, offset, depth, delay, opacity }) => {
      const phase = arrival - delay;
      mesh.visible = phase > 0.14;
      if (!mesh.visible) return;
      camera.getViewSize(depth, view);
      const u = ramp(0.16, 0.92, phase);
      const w = Math.max(1.21 * view.y, 0.92 * view.x) * (1 + 0.14 * u);
      mesh.scale.set(w, (w * 9) / 16, 1);
      mesh.position.set(offset * view.x + (u - 0.5) * 0.13 * view.y, mix(-0.56, 0.35, u) * view.y, z - depth);
      mesh.material.opacity = opacity * ramp(0.14, 0.57, phase);
    });

    cards.forEach((mesh, i) => {
      const d = z + (i ? 39 : 19);
      const reveal = 1 - T.MathUtils.clamp((d - 9.45) / 8.35, 0, 1);
      mesh.visible = d > 2.45 && reveal > 0;
      if (!mesh.visible) return;
      const uniforms = mesh.material.uniforms;
      uniforms.reveal.value = reveal;
      uniforms.time.value = t;
      uniforms.opacity.value = ramp(2.45, 6.25, d);
    });

    // One reversible scroll clock drives both the pouring ribbons and
    // the material leaving their tips. No second, fading copy of the logo.
    const pour = T.MathUtils.clamp((p - 0.726) / 0.129, 0, 1.25);
    const front = mix(-6.32, 6.34, pour);
    const settle = ramp(0.736, 0.879, p);
    const cloudHeight = mix(-0.61, 0.61, ramp(0.23, 0.91, arrival));
    chrome.uniforms.cloudHeight.value = enamel.uniforms.cloudHeight.value = cloudHeight;
    mark.visible = p > 0.697 && arrival < 0.82;
    // Keep the sculpture suspended while the projects pass in front of it.
    mark.position.set(0, 0.035 * Math.sin(t * 0.48) - 0.18 * (1 - settle), -61);
    mark.scale.setScalar(Math.min(1.31, 0.785 * camera.aspect));
    mark.rotation.set(
      -0.15 * (1 - settle) + 0.046 * Math.cos(0.43 * t) + pointer.y * 0.13,
      -0.245 * (1 - settle) + 0.07 * Math.sin(0.36 * t) + pointer.x * 0.18,
      0.08 * (1 - settle),
    );
    mark.updateMatrixWorld();
    const flow = ramp(0.061, 0.113, p);
    const drain = ramp(0.802, 0.874, p);
    const pool = ramp(0.703, 0.743, p) * (1 - ramp(0.847, 0.867, p));
    for (let i = 0; i < 2; i++) {
      const coating = i === 0 ? chrome : enamel;
      const stream = currents[i];
      const drop = drops[i];
      if (i === 0) contact(drop.position, front);
      else enamelContact(drop.position, pour);
      const radius = (i === 0 ? 0.132 : 0.101) * pool;
      drop.scale.setScalar(radius);
      drop.visible = radius > 0.0001;
      coating.uniforms.head.value.copy(drop.position);
      coating.uniforms.front.value = i === 0 ? front : pour;
      coating.uniforms.settle.value = settle;
      const u = stream.material.uniforms;
      u.targetEnd.value.copy(drop.position).applyMatrix4(mark.matrixWorld);
      u.sweep.value.set(T.MathUtils.clamp(front, -6.32, 6.34), 0, 0).applyMatrix4(mark.matrixWorld);
      // Sample ahead along each stroke so the strand rounds the corner
      // into the lettering instead of arriving at a sharp angle.
      if (i === 0) contact(u.lead.value, front + 0.4);
      else enamelContact(u.lead.value, pour + 0.011);
      u.lead.value.applyMatrix4(mark.matrixWorld).sub(u.targetEnd.value);
      u.gather.value = drain;
      u.front.value = front;
      u.opacity.value = flow;
      stream.visible = flow > 0 && drain < 1;
    }
    strand.uniforms.twinEnd.value.copy(thread.uniforms.targetEnd.value);
    strand.uniforms.twinLead.value.copy(thread.uniforms.lead.value);

    // Keep the original live macro texture inside the opening vector mark.
    const cover = 1 - ramp(0.054, 0.114, p);
    sculpture.visible = cover > 0;
    if (cover > 0) {
      const dive = ramp(0.009, 0.116, p);
      const close = 0.21;
      sculpture.position.set(
        camera.position.x * (1 - close),
        camera.position.y * (1 - close) + 0.04 * close * Math.sin(t * 0.48),
        z - close * (4 - 1.75 * dive),
      );
      sculpture.scale.setScalar(Math.min(1, camera.aspect / 1.52) * 1.15 * close);
      sculpture.rotation.set(
        0.1 * Math.cos(t * 0.32) + pointer.y * 0.19,
        -0.18 + 0.095 * Math.sin(t * 0.36) + pointer.x * 0.25,
        0.235 + 0.028 * Math.sin(t * 0.45),
      );
      silver.uniforms.opacity.value = yellow.uniforms.opacity.value = cover;
    }
    materials.forEach((m) => (m.uniforms.time.value = t));
    // On the cover the opaque white SVG masks most of the canvas. Limit
    // fragment work to the bounds of the drifting cutout until scroll starts.
    if (p < 0.009) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const half = Math.min(w * 0.49, h * 0.65);
      renderer.setScissor(w * 0.5 - half, h * 0.5 - half * 0.53, half * 2, half * 1.06);
      renderer.setScissorTest(true);
    } else renderer.setScissorTest(false);
    renderer.render(scene, camera);
    if (!canvas.dataset.ready) canvas.dataset.ready = "true";
  }
  function dispose() {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerout", leave);
    canvas.removeEventListener("webglcontextlost", fallback);
    scene.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
    [volume, reflectedMark, sky, bank, cumulus, wisp, display, phones].forEach((t) => t.dispose());
    renderer.dispose();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerout", leave);
  canvas.addEventListener("webglcontextlost", fallback);
  signal.addEventListener("abort", dispose, { once: true });
  resize();
  draw(performance.now());
  // Compile the hidden materials while the cover is still on screen.
  // Avoid doing this the first time the finale enters the viewport.
  void renderer.compileAsync(scene, camera).catch(fallback);
}
