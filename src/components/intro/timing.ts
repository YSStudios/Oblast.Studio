// Distances are in stage heights. The cover and both gallery stops keep the
// original five-screen camera speed. Spend the extra distance on the finale.
const start = 3.55;
const formed = 4.73;
const work = 5.25;
export const introDistance = work + 1;
export const departure = 0.927;

export function flightTime(distance: number) {
  if (distance <= start) return distance / 5;
  if (distance < formed) {
    const t = (distance - start) / (formed - start);
    // Match the incoming camera speed, then gently ease into the hold.
    return 0.71 + 0.172 * t + 0.064 * t * (1 - t);
  }
  if (distance < work) return 0.882 + (departure - 0.882) * (distance - formed) / (work - formed);
  return departure + (1 - departure) * Math.min(1, distance - work);
}
