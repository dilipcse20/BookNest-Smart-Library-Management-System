export const STEP = 30 * 60 * 1000;
export function blocks(start, end, now = Date.now()) {
  const a = +new Date(start), b = +new Date(end);
  if (!(a % STEP === 0 && b % STEP === 0 && b > a && b - a <= 48 * STEP && a >= now - STEP)) return null;
  return Array.from({ length: (b - a) / STEP }, (_, i) => a / STEP + i);
}
// Accessible and EV bays go only to drivers who need them; then nearest to the entrance.
export const rank = (slots, need) => slots
  .filter((s) => s.type === need.type && !!s.accessible === !!need.accessible && !!s.ev === !!need.ev)
  .sort((x, y) => x.distance - y.distance);
