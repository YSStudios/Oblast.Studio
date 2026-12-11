export const HEAT_STAMPS = 18;

const RADIUS = 52;
const LIFETIME = 2500;

export function createEdgeHeat(mask: SVGMaskElement, stroke: SVGGElement) {
  const circles = Array.from(mask.querySelectorAll("circle"));
  const times: (number | undefined)[] = Array.from({ length: circles.length });
  let slot = 0;
  let last: { x: number; y: number; time: number } | undefined;
  let visible = false;

  return {
    stamp(x: number, y: number, time: number) {
      if (last && time - last.time < 120 && Math.hypot(x - last.x, y - last.y) < 11) return;
      const circle = circles[slot];
      if (!circle) return;
      circle.setAttribute("cx", x.toFixed(2));
      circle.setAttribute("cy", y.toFixed(2));
      circle.setAttribute("r", String(RADIUS));
      times[slot] = time;
      slot = (slot + 1) % circles.length;
      last = { x, y, time };
    },

    paint(now: number, amount: number) {
      let active = false;
      for (const [index, time] of times.entries()) {
        if (time === undefined) continue;
        const age = Math.max(0, (now - time) / LIFETIME);
        const circle = circles[index];
        if (age >= 1 || amount <= 0) {
          times[index] = undefined;
          circle.setAttribute("opacity", "0");
          continue;
        }
        circle.setAttribute("opacity", (.88 * (1 - age) ** 1.35 * amount).toFixed(3));
        active = true;
      }
      if (active !== visible) {
        visible = active;
        stroke.setAttribute("visibility", active ? "visible" : "hidden");
      }
    },
  };
}
