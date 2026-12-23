import * as T from "three";

const { smoothstep, lerp, clamp } = T.MathUtils;

// Mounts are in the local coordinates of the wet strokes in scripts/fused.mjs.
// Each branch has its own origin on the lettering. In particular, the lower
// curl of the OB bridge grows back towards the left, against the flow of type.
function mount(x: number, y: number) {
  if (x < -5.38 && y > 0) return [-5.22, -0.32, 0.02];
  if (x < -4.86 && y > -1) return [-5.23, -0.35, 0.02];
  if (y > 0) {
    if (x < 0.4) return [-3.11, 0.31, 0];
    if (x < 3.55) return [1.23, 0.4, 0];
    return [4.68, 0.4, 0];
  }
  if (x < -2.6) return [-3.27, -0.29, -0.03];
  if (x < 1.35) return [-1.04, -0.36, 0];
  if (x < 4.02 || (x < 4.55 && y < -0.9)) return [2.18, -0.36, 0];
  return [4.22, -0.37, 0.01];
}

// Bind once at load. Unlike an X clip plane, a delayed tip can unfold out of
// a stroke even if it ends up to the left of the point it sprouted from.
export function bindCasting(geo: T.BufferGeometry) {
  const points = geo.getAttribute("position");
  const origins = new Float32Array(points.count * 4);
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const [a, b, c] = mount(x, y);
    // Draw the two outermost terminal strokes directly along the stream.
    const tip = Math.max(smoothstep(-x, 5.22, 5.6), smoothstep(x, 4.43, 5.08) * smoothstep(-y, 0.08, 0.26));
    const amount =
      (1 - tip) *
      Math.max(
        smoothstep(Math.abs(y), 0.403, 0.69),
        smoothstep(Math.abs(z), 0.182, 0.34),
        smoothstep(Math.abs(x), 5.05, 5.45),
        // Bind the T's long terminal to its foot, including the underside.
        smoothstep(x, 4.25, 4.5) * smoothstep(-y, 0.07, 0.3),
      );
    const at = i * 4;
    origins[at] = lerp(x, a, amount);
    origins[at + 1] = lerp(y, b, amount);
    origins[at + 2] = lerp(z, c, amount);
    origins[at + 3] = Math.hypot(x - a, y - b, z - c) * amount;
  }
  geo.setAttribute("mount", new T.BufferAttribute(origins, 4));
}

// The enamel follows the exact arc used to sculpt it, even when the curve
// doubles back. Its surface carries the matching arc coordinates in _course.
export function ribbonGuide(mesh: T.Mesh) {
  const path = (mesh.userData.guide as number[][]).map((p) => new T.Vector3().fromArray(p));
  return (out: T.Vector3, progress: number) => {
    const at = clamp(progress, 0, 1) * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(at));
    out.lerpVectors(path[i], path[i + 1], at - i);
  };
}

// The silver stream follows the main stroke of the lettering. Each of
// the branches above and below the text grows from its individual mount.
export function contact(out: T.Vector3, front: number) {
  const x = clamp(front, -6.32, 6.34);
  const y =
    -0.69 +
    0.34 * smoothstep(x, -5.97, -5.23) +
    0.56 * smoothstep(x, -5.23, -3.72) -
    0.51 * smoothstep(x, -3.72, -3.08) +
    0.54 * smoothstep(x, -3.08, -2.23) -
    0.59 * smoothstep(x, -2.23, -1.15) +
    0.73 * smoothstep(x, -0.48, 1.24) -
    0.73 * smoothstep(x, 1.24, 2.26) +
    0.5 * smoothstep(x, 2.26, 3.28) +
    0.23 * smoothstep(x, 3.28, 4.08) -
    0.77 * smoothstep(x, 4.08, 4.48) -
    0.12 * smoothstep(x, 5.62, 6.34);
  return out.set(x, y, 0.04 + 0.26 * smoothstep(x, 5.17, 5.84));
}
