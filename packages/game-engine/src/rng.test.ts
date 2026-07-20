import { describe, expect, it } from "vitest";
import { nextRandom, shuffle } from "./rng";

describe("nextRandom", () => {
  it("is deterministic: same seed produces the same sequence", () => {
    const seq1 = [];
    const seq2 = [];
    let s1 = 42;
    let s2 = 42;
    for (let i = 0; i < 5; i++) {
      const [v1, n1] = nextRandom(s1);
      seq1.push(v1);
      s1 = n1;
      const [v2, n2] = nextRandom(s2);
      seq2.push(v2);
      s2 = n2;
    }
    expect(seq1).toEqual(seq2);
  });

  it("produces values in [0, 1)", () => {
    let state = 12345;
    for (let i = 0; i < 100; i++) {
      const [value, next] = nextRandom(state);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      state = next;
    }
  });

  it("different seeds produce different sequences", () => {
    const [a] = nextRandom(1);
    const [b] = nextRandom(2);
    expect(a).not.toBe(b);
  });
});

describe("shuffle", () => {
  it("is deterministic: same seed produces the same order", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const result1 = shuffle(items, 7);
    const result2 = shuffle(items, 7);
    expect(result1.shuffled).toEqual(result2.shuffled);
  });

  it("produces a permutation — same elements, no duplicates or losses", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const { shuffled } = shuffle(items, 99);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
  });

  it("does not mutate the input array", () => {
    const items = [1, 2, 3];
    shuffle(items, 1);
    expect(items).toEqual([1, 2, 3]);
  });
});
