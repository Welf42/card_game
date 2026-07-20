// Deterministic PRNG (mulberry32) with explicit state in, state out — no
// module-level Math.random(). Same seed always produces the same sequence,
// which is what makes shuffling/drawing replayable alongside the rest of
// the engine's pure-function design.

export function nextRandom(state: number): [value: number, nextState: number] {
  let s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, s];
}

export function shuffle<T>(items: T[], seed: number): { shuffled: T[]; nextSeed: number } {
  const arr = [...items];
  let state = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    const [rand, nextState] = nextRandom(state);
    state = nextState;
    const j = Math.floor(rand * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { shuffled: arr, nextSeed: state };
}
