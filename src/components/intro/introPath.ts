import * as THREE from "three";

/**
 * Scroll choreography for the intro flight. The camera glides straight
 * forward through open sky toward the logo. A neon liquid path shoots in from
 * behind it, runs ahead along a gentle forward line, and at each waypoint a
 * side branch peels off and rises into an image. The camera slows while an
 * image is in view, then the path splits into an underline beneath the logo.
 * Everything is a pure function of scroll progress (0..1) so scrolling back
 * up rewinds it exactly.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const smooth = (a: number, b: number, x: number) => { const t = span(x, a, b); return t * t * (3 - 2 * t); };

export const CAMERA_START = v(0, 2.3, 140);
export const CAMERA_END = v(0, 1.7, 14);
/** Logo look-at point once landed (matches the original hero framing). */
export const LOGO_TARGET = v(0, 0.85, 0);

// Gentle forward line below eye level, starting well behind the camera.
export const MAIN_CURVE = new THREE.CatmullRomCurve3([
  v(0, 0.3, 156),
  v(-0.6, 0.3, 138),
  v(0.6, 0.3, 120),
  v(-0.6, 0.3, 101),
  v(0.6, 0.3, 84),
  v(0.7, 0.3, 72),
  v(-0.7, 0.3, 57),
  v(0.7, 0.3, 42),
  v(-0.5, 0.28, 27),
  v(0.3, 0.25, 13),
  v(0, 0.2, 1.1),
], false, "centripetal");

const MAIN_END_Z = 1.1;

// Where the main path splits to underline the logo (stands in XY at origin).
export const UNDERLINE_CURVES = [-1, 1].map((side) => new THREE.CatmullRomCurve3([
  v(0, 0.2, 1.1), v(side * 1.6, 0.18, 1.0), v(side * 3.4, 0.2, 1.15), v(side * 4.9, 0.22, 1.5),
], false, "centripetal"));

export type Waypoint = { z: number; side: 1 | -1; image: string };

export const WAYPOINTS: Waypoint[] = [
  // The first stretch is path only; images start well down it.
  { z: 60, side: -1, image: "/media/projects/ls-graphics/mockup-01.webp" },
  { z: 49, side: 1, image: "/media/projects/ls-graphics/mockup-03.webp" },
  { z: 38, side: -1, image: "/media/projects/ls-graphics/mockup-05.webp" },
  { z: 27, side: 1, image: "/media/projects/ls-graphics/mockup-07.webp" },
];

export const CARD_W = 4.6;
export const CARD_H = 3.45;
const CARD_OUT = 3.7; // lateral distance of an image from the flight line
const CARD_AHEAD = 8; // how far past its junction an image floats
const CARD_Y = 2.7;

// MAIN_CURVE z is monotonic: map z -> arc-length t with a lookup table.
const MAIN_SAMPLES = MAIN_CURVE.getSpacedPoints(800);
function mainTAtZ(z: number) {
  const pts = MAIN_SAMPLES, n = pts.length - 1;
  if (z >= pts[0].z) return 0;
  if (z <= pts[n].z) return 1;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].z > z) lo = mid; else hi = mid; }
  const f = (pts[lo].z - z) / (pts[lo].z - pts[hi].z);
  return (lo + f) / n;
}

export type Branch = Waypoint & {
  t: number;
  junction: THREE.Vector3;
  card: THREE.Vector3;
  curve: THREE.CatmullRomCurve3;
};

/** Side branch: leaves the main path, swings out over the water, rises to the image. */
export const BRANCHES: Branch[] = WAYPOINTS.map((w) => {
  const t = mainTAtZ(w.z);
  const junction = MAIN_CURVE.getPointAt(t);
  const card = v(w.side * CARD_OUT, CARD_Y, w.z - CARD_AHEAD);
  const baseZ = card.z;
  const curve = new THREE.CatmullRomCurve3([
    junction.clone(),
    v(junction.x + w.side * 0.9, 0.3, w.z - 1.6),
    v(w.side * (CARD_OUT - 1.1), 0.32, baseZ + 0.9),
    v(w.side * CARD_OUT, 0.5, baseZ),
    v(w.side * CARD_OUT, CARD_Y - CARD_H * 0.5 + 0.05, baseZ),
  ], false, "centripetal");
  return { ...w, t, junction, card, curve };
});

// --- Pacing ---------------------------------------------------------------
// Camera travel s (0..1 from CAMERA_START to CAMERA_END) as a function of
// scroll, slowing while each image sits comfortably in view.
const PACE_N = 600;
const camZAt = (s: number) => THREE.MathUtils.lerp(CAMERA_START.z, CAMERA_END.z, s);
const paceTable = (() => {
  const time = new Float32Array(PACE_N + 1);
  for (let i = 1; i <= PACE_N; i++) {
    const s = (i - 0.5) / PACE_N;
    const z = camZAt(s);
    let dwell = 0;
    for (const b of BRANCHES) {
      const ahead = z - b.card.z;
      dwell = Math.max(dwell, smooth(27, 19, ahead) * smooth(10, 14, ahead));
    }
    const ends = (0.3 + 0.7 * smooth(0, 0.08, s)) * (0.3 + 0.7 * smooth(1, 0.88, s));
    const speed = Math.max(0.05, (1 - 0.62 * dwell) * ends);
    time[i] = time[i - 1] + 1 / speed;
  }
  for (let i = 0; i <= PACE_N; i++) time[i] /= time[PACE_N];
  return time;
})();

function travelAt(timeFraction: number) {
  const t = clamp01(timeFraction);
  let lo = 0, hi = PACE_N;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (paceTable[mid] < t) lo = mid; else hi = mid; }
  const f = (t - paceTable[lo]) / Math.max(1e-6, paceTable[hi] - paceTable[lo]);
  return (lo + f) / PACE_N;
}

/** Camera travel 0..1 (paced) for scroll progress p. */
export const cameraT = (p: number) => travelAt(span(p, 0.1, 0.84));

export type FlightState = {
  position: THREE.Vector3;
  look: THREE.Vector3;
  /** Main path growth 0..1 (arc length). */
  head: number;
  /** z of the head (drives waypoint triggers); keeps falling past the logo. */
  headZ: number;
  /** Logo underline growth 0..1. */
  underline: number;
};

export function flightAt(p: number, out: FlightState) {
  const s = cameraT(p);
  const z = camZAt(s);
  out.position.set(0, THREE.MathUtils.lerp(CAMERA_START.y, CAMERA_END.y, s), z);
  // Straight ahead, tipped slightly down so the path below reads.
  out.look.set(0, out.position.y - 1.15, z - 20).lerp(LOGO_TARGET, smooth(0.8, 1, s));
  // The path starts behind the camera, rushes past underneath as scrolling
  // begins, then holds a steady lead so each junction is seen before it's reached.
  const lead = -7 + 36 * smooth(0.1, 0.3, p);
  out.headZ = z - lead;
  out.head = mainTAtZ(out.headZ);
  out.underline = clamp01((MAIN_END_Z - out.headZ) / 4.5);
  return out;
}

/** Reveal stages for one branch given the head's z. */
export function branchReveal(b: Branch, headZ: number) {
  const past = b.junction.z - headZ;
  return {
    node: clamp01(past / 1.4),
    branch: clamp01((past - 0.4) / 6),
    card: clamp01((past - 5) / 4),
  };
}
