import { obSymbolPath } from "./obSymbol";

type Point = { x: number; y: number };
type CurvePoint = Point & { dx: number; dy: number; vx: number; vy: number };
type Segment = { command: string; points: CurvePoint[] };

function cubicPoint(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const s = 1 - t;
  return {
    x: s ** 3 * a.x + 3 * s * s * t * b.x + 3 * s * t * t * c.x + t ** 3 * d.x,
    y: s ** 3 * a.y + 3 * s * s * t * b.y + 3 * s * t * t * c.y + t ** 3 * d.y,
  };
}

function cubicTangent(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const s = 1 - t;
  return {
    x: s * s * (b.x - a.x) + 2 * s * t * (c.x - b.x) + t * t * (d.x - c.x),
    y: s * s * (b.y - a.y) + 2 * s * t * (c.y - b.y) + t * t * (d.y - c.y),
  };
}

// The authored path uses absolute M, C and Z commands. Split its longer cubics
// into equivalent shorter ones so a push can bend one small part of the outline.
function subdivide() {
  const segments: Segment[] = [];
  let start: Point = { x: 0, y: 0 };
  let current = start;
  const add = (command: string, points: Point[]) =>
    segments.push({ command, points: points.map((point) => ({ ...point, dx: 0, dy: 0, vx: 0, vy: 0 })) });

  for (const [, command, values] of obSymbolPath.matchAll(/([MCZ])([^MCZ]*)/g)) {
    const coordinates = values.trim().split(/\s+/).map(Number);
    if (command === "M") {
      start = current = { x: coordinates[0], y: coordinates[1] };
      add(command, [current]);
    } else if (command === "C") {
      const a = current;
      const b = { x: coordinates[0], y: coordinates[1] };
      const c = { x: coordinates[2], y: coordinates[3] };
      const d = { x: coordinates[4], y: coordinates[5] };
      const length = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(d.x - c.x, d.y - c.y);
      const count = Math.max(1, Math.ceil(length / 20));
      for (let i = 0; i < count; i++) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const from = cubicPoint(a, b, c, d, t0);
        const to = cubicPoint(a, b, c, d, t1);
        const left = cubicTangent(a, b, c, d, t0);
        const right = cubicTangent(a, b, c, d, t1);
        add(command, [
          { x: from.x + left.x / count, y: from.y + left.y / count },
          { x: to.x - right.x / count, y: to.y - right.y / count },
          to,
        ]);
      }
      current = d;
    } else {
      add(command, []);
      current = start;
    }
  }
  return segments;
}

const RADIUS = 56;
const MAX_SHIFT = 14;

export function createCutoutMorph() {
  const segments = subdivide();
  const points = segments.flatMap((segment) => segment.points);
  let active = false;

  return {
    push(x: number, y: number, dx: number, dy: number) {
      const length = Math.hypot(dx, dy);
      if (length < .1) return false;
      let touched = false;
      const strength = Math.min(8, 135 / length);
      for (const point of points) {
        const distance = Math.hypot(point.x + point.dx - x, point.y + point.dy - y);
        if (distance >= RADIUS) continue;
        const t = 1 - distance / RADIUS;
        const force = t * t * (3 - 2 * t) * strength;
        point.vx = Math.max(-200, Math.min(200, point.vx + dx * force));
        point.vy = Math.max(-200, Math.min(200, point.vy + dy * force));
        touched = true;
      }
      active ||= touched;
      return touched;
    },

    step(dt: number, amount: number): string | undefined {
      if (!active) return;
      const damping = Math.exp(-13 * dt);
      active = false;
      for (const point of points) {
        point.vx = (point.vx - point.dx * 68 * dt) * damping;
        point.vy = (point.vy - point.dy * 68 * dt) * damping;
        point.dx += point.vx * dt;
        point.dy += point.vy * dt;
        if (Math.hypot(point.dx, point.dy) > .025 || Math.hypot(point.vx, point.vy) > .15) {
          active = true;
        } else {
          point.dx = point.dy = point.vx = point.vy = 0;
        }
      }
      if (!active || amount <= 0) return obSymbolPath;

      return segments.map(({ command, points }) => command + points.map((point) => {
        const x = point.x + MAX_SHIFT * Math.tanh(point.dx / MAX_SHIFT) * amount;
        const y = point.y + MAX_SHIFT * Math.tanh(point.dy / MAX_SHIFT) * amount;
        return ` ${x.toFixed(2)} ${y.toFixed(2)}`;
      }).join("")).join(" ");
    },
  };
}
