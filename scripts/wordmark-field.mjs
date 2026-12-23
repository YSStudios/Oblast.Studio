// Inflate the original OBLAST artwork. Convert the local height into a
// distance estimate so the ornament and the lettering can share a skin.
import { createRequire } from "node:module";
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");

// Sample the approved 2D contours, preserving all the counters of the wordmark.
const {
  data,
  info: { width: w },
} = await sharp("public/brand/oblast-fast.png")
  .removeAlpha()
  .grayscale()
  .resize(1450)
  .blur(1.8)
  .raw()
  .toBuffer({ resolveWithObject: true });
const phi = Float32Array.from(data, (v) => 127.5 - v);
const inside = [],
  weight = new Float32Array(phi.length);
const step = [1, -1, w, -w];

// Solve the torsion equation inside each stroke, with the boundary located
// between samples. The square root of its solution gives a rounded enamel face.
for (let i = 0; i < phi.length; i++) {
  if (phi[i] <= 0) continue;
  let sum = 4;
  for (const s of step) if (phi[i + s] < 0) sum -= phi[i + s] / phi[i];
  inside.push(i);
  weight[i] = 1 / sum;
}
const u = new Float32Array(phi.length);
for (let k = 0; k < 260; k++) {
  for (let l = 0; l < inside.length; l++) {
    const i = inside[l];
    u[i] += 1.84 * ((1 + u[i - 1] + u[i + 1] + u[i + w] + u[i - w]) * weight[i] - u[i]);
  }
}

// Continue the square of the surface height just outside the ink using the
// boundary slope. This gives a rounded edge even at the thinnest hairlines.
const dist = new Float32Array(u.length).fill(w);
const slope = new Float32Array(u.length);
for (const i of inside) {
  dist[i] = 0;
  for (const s of step) {
    if (phi[i + s] >= 0) continue;
    const f = phi[i] / (phi[i] - phi[i + s]);
    if (1 - f < dist[i + s]) {
      dist[i + s] = 1 - f;
      slope[i + s] = u[i] / f;
    }
  }
}
for (const dir of [1, -1]) {
  for (let n = w + 1; n < u.length - w - 1; n++) {
    const i = dir === 1 ? n : u.length - 1 - n;
    if (phi[i] > 0) continue;
    for (const off of [1, w, w - 1, w + 1]) {
      const j = i - dir * off;
      const d = dist[j] + (off === w || off === 1 ? 1 : Math.SQRT2);
      if (dist[j] === 0 || dist[i] <= d) continue;
      dist[i] = d;
      slope[i] = slope[j];
    }
  }
}
const unit = (w / 1024) * 91;
const sample = (x, y) => {
  const i = Math.floor(x) + Math.floor(y) * w;
  const fx = x % 1,
    fy = y % 1;
  const h = (j) => u[j] - dist[j] * (slope[j] + dist[j]);
  return (
    ((1 - fy) * ((1 - fx) * h(i) + fx * h(i + 1)) + fy * ((1 - fx) * h(i + w) + fx * h(i + w + 1))) *
    1.24 ** 2
  );
};

export function weld({ sdf, nx, ny, nz }, n) {
  const small = n < 12;
  const thickness = small ? 1.85 : 0.31;
  const join = 0.133;
  for (let j = 0; j < ny; j++) {
    const y = (j - ny / 2) / n;
    if (Math.abs(y) > 0.51 + thickness) continue;
    for (let i = 0; i < nx; i++) {
      const x = (i - nx / 2) / n;
      if (Math.abs(x) > 5.43 + thickness) continue;
      const px = w / 2 + x * unit - 0.5,
        py = w * (163.5 / 1024) - y * unit - 0.5;
      const outside = Math.hypot(Math.max(0, Math.abs(x) - 5.4), Math.max(0, Math.abs(y) - 0.5));
      const box = px < 2 || py < 2 || px > w - 3 || py > u.length / w - 3;
      const height = box ? 0 : sample(px, py);
      const grad = box
        ? 0
        : Math.hypot(sample(px + 1, py) - sample(px - 1, py), sample(px, py + 1) - sample(px, py - 1)) * 0.5;
      for (let k = nz / 2 - Math.floor(n * thickness); k <= nz / 2 + n * thickness; k++) {
        const z = (k - nz / 2) / n;
        const q = z * unit;
        const distance =
          (box
            ? Math.hypot(outside, z)
            : (q * q - height) / (unit * Math.max(Math.sqrt(grad * grad + 4 * q * q), 4))) - 0.0115;
        const id = i + nx * (j + ny * k);
        const a = sdf[id],
          h = Math.max(0, join - Math.abs(distance - a));
        sdf[id] = Math.min(a, distance) - (0.25 * h * h) / join;
      }
    }
  }
}
