// random.js — a small seeded random generator. The starfield, the crater
// patterns and every other decorative roll in Farlight Survey come from
// one of these, never from Math.random, so the chart looks identical on
// every visit and a screenshot taken today matches one taken tomorrow.

// mulberry32: a compact 32-bit generator with a respectable spread.
// The same seed always yields the same sequence, on every machine and
// every visit — that is the whole point of using it here.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A float in [min, max) from a generator made by makeRng.
export function rngRange(nextRandom, min, max) {
  return min + nextRandom() * (max - min);
}

// An integer in [min, max] inclusive.
export function rngInt(nextRandom, min, max) {
  return min + Math.floor(nextRandom() * (max - min + 1));
}

// Pick one element of a non-empty array.
export function rngPick(nextRandom, items) {
  return items[Math.floor(nextRandom() * items.length)];
}
