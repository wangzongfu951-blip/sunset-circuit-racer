// Small deterministic random source (mulberry32). The same seed always
// produces the same scenery scatter, rival skills and screenshot scenes,
// so a captured frame is reproducible from its ?seed= value.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(next, lo, hi) {
  return lo + next() * (hi - lo);
}

export function pick(next, list) {
  return list[Math.floor(next() * list.length) % list.length];
}
