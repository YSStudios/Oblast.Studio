import * as T from "three";

const tau = 2 * Math.PI;
const { sin, cos, pow } = Math;
const axis = new T.Vector3(0, 0, 1);
type Section = {
  center: T.Vector3;
  tangent: T.Vector3;
  across: T.Vector3;
  depth: T.Vector3;
  radius: number;
  thickness: number;
  spur: number;
  dye: T.Vector3;
  bead: number;
};

// Build both strands together. Each point on the silver surface knows where
// its yellow partner is, so its reflection follows the weave at every turn.
function cast(paths: Section[][], yellow: boolean) {
  const sides = 28;
  const centers = [],
    positions = [],
    indices = [],
    neighbour = [],
    tangentAlong = [];
  const p = new T.Vector3();
  for (const path of paths) {
    const start = positions.length / 3;
    const closed = path[0].center.equals(path[path.length - 1].center);
    const count = path.length - Number(closed);
    for (let i = 0; i < count; i++) {
      const { center, tangent, across, depth, radius, thickness, spur, dye, bead } = path[i];
      const r = yellow ? bead : radius;
      for (let j = 0; j < sides; j++) {
        const angle = (j * tau) / sides;
        const flare = (yellow ? Math.max(0, -spur) : Math.max(0, spur)) * pow(0.5 + 0.5 * cos(angle), 6);
        p.copy(yellow ? dye : center)
          .addScaledVector(across, r * cos(angle) + flare)
          .addScaledVector(depth, (yellow ? 0.84 : thickness) * r * sin(angle))
          .addScaledVector(tangent, 0.72 * flare);
        const spine = yellow ? dye : center;
        centers.push(spine.x, spine.y, spine.z);
        positions.push(p.x, p.y, p.z);
        if (!yellow) {
          neighbour.push(dye.x, dye.y, dye.z, bead);
          tangentAlong.push(tangent.x, tangent.y, tangent.z);
        }
        if (i === count - 1 && !closed) continue;
        const row = start + i * sides;
        const next = start + ((i + 1) % count) * sides;
        const k = (j + 1) % sides;
        indices.push(row + j, row + k, next + j, row + k, next + k, next + j);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("centerline", new T.Float32BufferAttribute(centers, 3));
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  if (!yellow) {
    geo.setAttribute("neighbour", new T.Float32BufferAttribute(neighbour, 4));
    geo.setAttribute("tangentAlong", new T.Float32BufferAttribute(tangentAlong, 3));
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// The outermost ring of each lenticular print is also the spine of its
// metal surround. UVs are projected in the local plane, never stretched
// to the outline. All three surfaces share the same world-space shear.
const outlines = [
  [
    [4.05, -0.18],
    [3.74, 1.32],
    [2.15, 2.67],
    [0.86, 2.48],
    [-1.05, 2.96],
    [-3.31, 2.21],
    [-3.32, 0.95],
    [-4.1, -0.4],
    [-3.49, -1.96],
    [-1.78, -2.24],
    [0.02, -2.89],
    [2.03, -2.36],
    [3.34, -1.94],
  ],
  [
    [3.94, -0.26],
    [3.41, 1.65],
    [2.17, 1.98],
    [0.18, 2.96],
    [-1.22, 2.73],
    [-2.1, 2.06],
    [-3.7, 1.42],
    [-4.1, 0.02],
    [-3.33, -1.4],
    [-2.9, -2.37],
    [-1.08, -2.9],
    [0.77, -2.12],
    [2.74, -2.58],
    [3.92, -1.39],
  ],
];
function aperture(index: number, width: number) {
  const side = index ? 1 : -1;
  const steps = 300,
    rings = 16;
  const spin = new T.Euler(-0.06, -side * 0.21, side * 0.086);
  const origin = new T.Vector3(side * 1.54 * width * width, 0.16 * width, index ? -39 : -19);
  const curve = new T.CatmullRomCurve3(
    outlines[index].map(([x, y]) => new T.Vector3(-side * x, y, 0)),
    true,
  );
  const points = [],
    uv = [],
    radial = [],
    faces = [];
  const rim: Section[] = [];
  const forward = axis.clone().applyEuler(spin);
  const perimeter = Array.from({ length: steps }, (_, i) => curve.getPointAt(i / steps));
  for (let j = 0; j <= rings; j++) {
    const r = j / rings;
    for (let i = 0; i < steps; i++) {
      const angle = (tau * i) / steps;
      const { x, y } = perimeter[i];
      const z = 0.41 * (1 - r * r) + 0.11 * r * r * sin(3 * angle + index);
      const center = new T.Vector3(x * r, y * r, z).multiplyScalar(width).applyEuler(spin).add(origin);
      points.push(center.x, center.y, center.z);
      uv.push(0.5 + (x * r) / 8.42, 0.5 + (y * r) / 6.315);
      radial.push(r);
      if (j < rings) {
        const a = j * steps + i,
          b = j * steps + ((i + 1) % steps);
        faces.push(a, a + steps, b + steps, a, b + steps, b);
        continue;
      }
      const tangent = perimeter[(i + 1) % steps]
        .clone()
        .sub(perimeter[(i + steps - 1) % steps])
        .normalize()
        .applyEuler(spin);
      const across = tangent.clone().cross(forward).multiplyScalar(-side);
      const depth = forward.clone().multiplyScalar(-side);
      const u = angle + index * 1.24;
      const lobe = pow(0.5 + 0.5 * sin(5 * u + 1.15 * sin(3 * u)), 2.65);
      const radius = width * (0.155 + 0.275 * lobe + 0.058 * cos(3 * u) ** 2);
      const bead = width * (0.058 + 0.139 * pow(0.5 + 0.5 * cos(4 * u + 0.58 * sin(3 * u)), 3));
      const wrap = 3 * u + 1.32 * sin(2 * u + 0.42);
      const dye = center
        .clone()
        .addScaledVector(across, 0.6 * radius + width * (0.36 * cos(wrap) + 0.075))
        .addScaledVector(forward, width * 0.35 * sin(wrap));
      const spur =
        width *
        (0.65 * pow(0.5 + 0.5 * sin(4 * u + 1.2), 50) - 0.51 * pow(0.5 + 0.5 * cos(3 * u - 0.65), 36));
      rim.push({ center, tangent, across, depth, radius, thickness: 0.85, spur, dye, bead });
    }
  }
  rim.push(rim[0]);
  const face = new T.BufferGeometry();
  face.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  face.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  face.setAttribute("radial", new T.Float32BufferAttribute(radial, 1));
  face.setIndex(faces);
  face.computeVertexNormals();
  return { face, rim };
}

// Follow the edge into each gallery piece and peel away from its far side.
function current(controls: T.Vector3[], width: number, from?: Section, to?: Section) {
  const curve = new T.CatmullRomCurve3(controls);
  const steps = controls.length * 30;
  const { normals, binormals, tangents } = curve.computeFrenetFrames(steps, false);
  const path: Section[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPointAt(t);
    const a = 10 * t + 1.15 * sin(6 * t);
    const across = normals[i].clone().multiplyScalar(cos(a)).addScaledVector(binormals[i], sin(a));
    const depth = binormals[i].clone().multiplyScalar(cos(a)).addScaledVector(normals[i], -sin(a));
    const lobe = pow(0.5 + 0.5 * sin(13 * t + 1.2 * cos(11 * t)), 2.25);
    const start = T.MathUtils.smoothstep(t, 0, 0.15);
    const end = T.MathUtils.smoothstep(1 - t, 0, 0.145);
    const size = Math.sqrt(width);
    const thick = !from && t < 0.44 ? 1 + 1.55 * (1 - T.MathUtils.smoothstep(t, 0.17, 0.44)) : 1;
    const radius =
      (0.112 + 0.49 * lobe + 0.093 * sin(7 * t) ** 2) * size * thick * start * end +
      (0.76 * (1 - start) * (from?.radius ?? 0) + 0.76 * (1 - end) * (to?.radius ?? 0)) *
        T.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.033);
    const bead =
      (0.085 + 0.14 * (1 - lobe) ** 3) * size * thick * start * end +
      ((1 - start) * (from?.bead ?? 0) + (1 - end) * (to?.bead ?? 0)) *
        T.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.023);
    const dye = center
      .clone()
      .addScaledVector(across, radius * 0.88 + 0.32 * size * thick * start * end)
      .addScaledVector(depth, 0.41 * sin(t * 16) * size * start * end);
    if (from) dye.addScaledVector(from.dye.clone().sub(from.center), 1 - start);
    if (to) dye.addScaledVector(to.dye.clone().sub(to.center), 1 - end);
    const spur =
      size *
      start *
      end *
      (0.54 * pow(0.5 + 0.5 * cos(17 * t - 1.28), 24) - 0.36 * pow(0.5 + 0.5 * sin(17 * t), 14));
    path.push({ center, tangent: tangents[i], across, depth, radius, thickness: 0.62, spur, dye, bead });
  }
  return path;
}

// Keep a full cross section until the molten tips meet the casting.
// Both rest endpoints coincide. The shader separates them in world space.
function lastStroke(path: Section[], width: number) {
  for (const s of path) {
    const t = T.MathUtils.smoothstep(-s.center.z, 54, 61);
    s.radius = T.MathUtils.lerp(s.radius, 0.164 * width, t);
    s.bead = T.MathUtils.lerp(s.bead, 0.125 * width, t);
    s.thickness = T.MathUtils.lerp(s.thickness, 0.96, t);
    s.dye.lerp(s.center, 0.82 * t);
  }
  return path;
}
export function trail(width: number) {
  const first = aperture(0, width),
    second = aperture(1, width);
  const a = first.rim[0],
    b = second.rim[0];
  const p = (x: number, y: number, z: number) => new T.Vector3(x * width, y * Math.sqrt(width), z);
  const paths = [
    current(
      [
        p(-6, 2, 6),
        p(-2.4, 0.03, 5.5),
        p(-0.62, -1, 5),
        p(1.21, 0.23, 4.58),
        p(2.6, 0.49, 3.3),
        p(2.74, -1.09, 1.6),
        p(0.46, -1.74, -1),
        p(-2.37, -0.33, -4),
        p(-1.72, 1.32, -6.4),
        p(1.64, 1.15, -8.8),
        p(3.72, -0.23, -11.3),
        p(3.34, -1.76, -14.25),
        p(2.43, -1.21, -17.7),
        a.center,
      ],
      width,
      undefined,
      a,
    ),
    first.rim,
    current(
      [
        a.center,
        p(2.45, 1.46, -20.5),
        p(0.87, 2.27, -22.7),
        p(-1.7, 1, -25),
        p(-2.61, -0.53, -27),
        p(-0.92, -1.82, -28.4),
        p(1.77, -1.67, -29.65),
        p(2.22, 1.25, -30.6),
        p(-0.82, 2.1, -31.8),
        p(-3.49, 1.2, -33.6),
        p(-3.44, -1.37, -36.45),
        p(-2.75, -1.07, -38.32),
        b.center,
      ],
      width,
      a,
      b,
    ),
    second.rim,
    lastStroke(
      current(
        [
          b.center,
          p(-2.42, 1.29, -40.55),
          p(0.18, 2.02, -43.6),
          p(2.88, 0.08, -46.8),
          p(1.7, -1.79, -49.5),
          p(-0.85, -1.9, -51.7),
          p(-3.6, -2.01, -55.3),
          p(-5.28, -1.06, -59),
          p(-4.49, -0.8, -61),
        ],
        width,
        b,
      ),
      width,
    ),
  ];
  return [cast(paths, false), cast(paths, true), first.face, second.face];
}
