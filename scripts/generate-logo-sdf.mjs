// Offline Euclidean distance transform of the approved evenodd vector.
// Run: node scripts/generate-logo-sdf.mjs (sharp is bundled with Next).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const width = 1040, height = 492, spread = 32;
const { data } = await sharp('public/brand/ob-symbol.svg').resize(width, height).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

function edt(inside) {
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = (data[i * 4 + 3] >= 128) === inside ? 0 : 1e12;
  const n = Math.max(width, height);
  const f = new Float64Array(n), out = new Float64Array(n);
  const v = new Int32Array(n), z = new Float64Array(n + 1);
  function line(length) {
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s;
      do {
        const p = v[k];
        s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * (q - p));
        if (s > z[k]) break;
        k--;
      } while (k >= 0);
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      out[q] = (q - v[k]) ** 2 + f[v[k]];
    }
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    line(height);
    for (let y = 0; y < height; y++) grid[y * width + x] = out[y];
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x];
    line(width);
    for (let x = 0; x < width; x++) grid[y * width + x] = out[x];
  }
  return grid;
}
const toInside = edt(true), toOutside = edt(false);
const pixels = Buffer.alloc(width * height);
// Flood-fill transparent exterior; unvisited transparent pixels are counters.
const exterior = new Uint8Array(width * height);
const queue = new Int32Array(width * height);
let head = 0, tail = 0;
const visit = (i) => {
  if (!exterior[i] && data[i * 4 + 3] < 128) { exterior[i] = 1; queue[tail++] = i; }
};
for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
while (head < tail) {
  const i = queue[head++], x = i % width, y = Math.floor(i / width);
  if (x > 0) visit(i - 1);
  if (x < width - 1) visit(i + 1);
  if (y > 0) visit(i - width);
  if (y < height - 1) visit(i + width);
}
const contour = Buffer.alloc(width * height * 4);
const contourSpread = 256;
for (let i = 0; i < pixels.length; i++) {
  const d = data[i * 4 + 3] >= 128 ? -(Math.sqrt(toOutside[i]) - .5) : Math.sqrt(toInside[i]) - .5;
  pixels[i] = Math.round((Math.max(-1, Math.min(1, d / spread)) * .5 + .5) * 255);
  const encoded = Math.round((Math.max(-1, Math.min(1, d / contourSpread)) * .5 + .5) * 65535);
  contour[i * 4] = encoded >> 8;
  contour[i * 4 + 1] = encoded & 255;
  contour[i * 4 + 2] = data[i * 4 + 3] < 128 && !exterior[i] ? 255 : 0;
  contour[i * 4 + 3] = 255;
}
await sharp(pixels, { raw: { width, height, channels: 1 } }).png().toFile('public/brand/ob-symbol-sdf.png');
await sharp(contour, { raw: { width, height, channels: 4 } }).png().toFile('public/brand/ob-contour-sdf.png');
console.log(`Wrote ${width}x${height} lab SDF (+/-${spread}px) and packed contour SDF (+/-${contourSpread}px)`);
