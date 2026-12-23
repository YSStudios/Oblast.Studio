import { writeFileSync } from "node:fs";
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { gzipSync } from "node:zlib";

// Narrow-band distance fields. Smooth each stroke against the *other* strokes
// only, so changing the sampling density does not inflate the surface.
function field(strokes, n, blend) {
  const nx = 14 * n,
    ny = 8 * n,
    nz = 4 * n,
    size = nx * ny * nz;
  const sdf = new Float32Array(size).fill(2),
    stroke = new Float32Array(size).fill(2);
  for (const pts of strokes) {
    let lo = size,
      hi = 0;
    const curve =
      pts.length > 1 &&
      new T.CatmullRomCurve3(
        pts.map((p) => new T.Vector3(...p)),
        false,
        "centripetal",
      );
    const radii = new T.SplineCurve(pts.map((p, i) => new T.Vector2(i, p[3])));
    const steps = curve ? Math.ceil(curve.getLength() * n * 1.7) : 0;
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      const [a, b, c] = curve ? curve.getPoint(t).toArray() : pts[0];
      const radius = curve ? Math.max(0, radii.getPoint(t).y) : pts[0][3];
      const x = (a + 7) * n,
        y = (b + 4) * n,
        z = (c + 2) * n;
      const w = (radius + (n < 12 ? 1.8 : blend + 0.07)) * n;
      for (let k = Math.max(0, Math.floor(z - w)); k < Math.min(nz, z + w + 1); k++) {
        const dz = (k - z) ** 2;
        for (let j = Math.max(0, Math.floor(y - w)); j < Math.min(ny, y + w + 1); j++) {
          const dy = (j - y) ** 2 + dz;
          const o = nx * (j + k * ny);
          for (let l = Math.max(0, Math.floor(x - w)); l < Math.min(nx, x + w + 1); l++) {
            const d = Math.sqrt((l - x) ** 2 + dy) / n - radius;
            if (d < stroke[o + l]) stroke[o + l] = d;
          }
        }
      }
      lo = Math.min(lo, Math.max(0, Math.floor(z - w)) * nx * ny);
      hi = Math.max(hi, Math.min(nz, Math.ceil(z + w + 1)) * nx * ny);
    }
    for (let i = lo; i < hi; i++) {
      const b = stroke[i];
      if (b >= 2) continue;
      const a = sdf[i],
        h = Math.max(0, blend - Math.abs(a - b));
      sdf[i] = Math.min(a, b) - (0.25 * h * h) / blend;
      stroke[i] = 2;
    }
  }
  return { sdf, nx, ny, nz };
}

// Surface nets: average the zero crossings within each grid cell, then
// share a quad per crossed edge. Relax the skin to erase sampling ridges.
function sculpt(strokes, n, blend, budget, weld) {
  const grid = field(strokes, n, blend);
  if (weld) weld(grid, n);
  const { sdf, nx, ny, nz } = grid;
  const pos = [],
    indices = [],
    ids = new Uint32Array(nx * ny * nz);
  const axes = [1, nx, nx * ny],
    corners = [0, 1, nx, 1 + nx, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const i = x + nx * (y + ny * z);
        // The inflated wordmark is an implicit surface, not an exact SDF.
        // Do not reject cells in the letter band by their first sample.
        if (
          Math.abs(sdf[i]) > 2 / n &&
          !(weld && Math.abs(z - nz / 2) < 0.36 * n && Math.abs(y - ny / 2) < 0.92 * n)
        )
          continue;
        let u = 0,
          v = 0,
          w = 0,
          m = 0;
        for (let j = 0; j < 7; j++)
          for (let k = 0; k < 3; k++) {
            if (j & (1 << k)) continue;
            const p = i + corners[j],
              a = sdf[p],
              b = sdf[p + axes[k]];
            if (a < 0 === b < 0) continue;
            const f = a / (a - b);
            u += (j & 1) + (k === 0 ? f : 0);
            v += ((j >> 1) & 1) + (k === 1 ? f : 0);
            w += (j >> 2) + (k === 2 ? f : 0);
            m++;
            if (j !== 0) continue;
            const r = axes[(k + 1) % 3],
              s = axes[(k + 2) % 3];
            const A = pos.length / 3,
              B = ids[i - r],
              C = ids[i - r - s],
              D = ids[i - s];
            if (a < 0) indices.push(A, B, C, A, C, D);
            else indices.push(A, D, C, A, C, B);
          }
        if (m) {
          ids[i] = pos.length / 3;
          pos.push((x + u / m) / n - 7, (y + v / m) / n - 4, (z + w / m) / n - 2);
        }
      }
  const coords = new Float32Array(pos),
    acc = new Float32Array(pos.length),
    degree = new Uint16Array(pos.length / 3);
  for (let pass = 0; pass < (weld ? 11 : 16); pass++) {
    acc.fill(0);
    for (let j = 0; j < indices.length; j++) {
      const a = indices[j],
        b = indices[j % 3 === 2 ? j - 2 : j + 1];
      if (!pass) degree[a]++;
      for (let d = 0; d < 3; d++) acc[3 * a + d] += coords[3 * b + d];
    }
    for (let j = 0; j < coords.length; j++)
      coords[j] += 0.56 * (acc[j] / degree[Math.floor(j / 3)] - coords[j]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(coords, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const normals = geo.getAttribute("normal").array;
  // A short normal-only pass removes lattice highlights without eroding
  // the outline or closing up the two counters in the B.
  if (weld) {
    for (let pass = 0; pass < 4; pass++) {
      acc.fill(0);
      for (let j = 0; j < indices.length; j++) {
        const a = indices[j],
          b = indices[j % 3 === 2 ? j - 2 : j + 1];
        for (let c = 0; c < 3; c++) acc[3 * a + c] += normals[3 * b + c];
      }
      for (let j = 0; j < normals.length; j++)
        normals[j] = 0.58 * normals[j] + (0.42 * acc[j]) / degree[Math.floor(j / 3)];
      geo.normalizeNormals();
    }
  }
  const [tri] = MeshoptSimplifier.simplify(new Uint32Array(indices), coords, 3, budget * 3, 0.0009);
  const [remap, count] = MeshoptSimplifier.compactMesh(tri);
  const vertices = new Float32Array(count * 3),
    smooth = new Int16Array(count * 3);
  for (let i = 0; i < remap.length; i++)
    if (remap[i] < count)
      for (let c = 0; c < 3; c++) {
        vertices[3 * remap[i] + c] = coords[i * 3 + c];
        smooth[3 * remap[i] + c] = Math.round(normals[i * 3 + c] * 32767);
      }
  if (count > 65535) throw Error("Surface exceeds the 16-bit index limit");
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.BufferAttribute(vertices, 3));
  out.setAttribute("normal", new T.BufferAttribute(smooth, 3, true));
  out.setIndex(new T.BufferAttribute(new Uint16Array(tri), 1));
  console.log("surface:", count, "vertices,", tri.length / 3, "faces");
  return out;
}

export async function bake({ filename, reflections, silver, citron, weld, guide }) {
  const silverBlend = weld ? 0.22 : 0.34;
  const yellowBlend = weld ? 0.18 : 0.23;
  await MeshoptSimplifier.ready;
  const group = new T.Group();
  for (const [name, geometry] of [
    ["alloy", sculpt(silver, weld ? 64 : 32, silverBlend, weld ? 78000 : 42000, weld)],
    ["citron", sculpt(citron, weld ? 48 : 40, yellowBlend, 29500)],
  ]) {
    const mesh = new T.Mesh(geometry);
    mesh.name = name;
    guide?.(mesh);
    group.add(mesh);
  }
  // GLTFExporter uses the browser FileReader API even for a geometry-only file.
  globalThis.FileReader = class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer();
      this.onloadend();
    }
  };
  const glb = await new GLTFExporter().parseAsync(group, { binary: true });
  writeFileSync("public/media/flight/" + filename, new Uint8Array(glb));
  // Compact distance volume for real-time secondary rays (red = silver,
  // green = yellow). Its extent is 14 x 8 x 4 in the sculpture's coordinates.
  const first = field(silver, 8, silverBlend),
    second = field(citron, 8, yellowBlend);
  if (weld) weld(first, 8);
  const data = new Uint8ClampedArray(first.sdf.length * 2);
  for (let i = 0; i < first.sdf.length; i++) {
    data[i * 2] = (first.sdf[i] + 0.5) * 100;
    data[i * 2 + 1] = (second.sdf[i] + 0.5) * 100;
  }
  writeFileSync("public/media/flight/" + reflections, gzipSync(data));
}
