export type RngState = number;

export interface RngStep<T> {
  readonly value: T;
  readonly state: RngState;
}

// mulberry32: https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
export function nextFloat(state: RngState): RngStep<number> {
  const next = (state + 0x6d2b79f5) >>> 0;
  let z = Math.imul(next ^ (next >>> 15), next | 1);
  z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
  return { value: ((z ^ (z >>> 14)) >>> 0) / 2 ** 32, state: next };
}

export function shuffle<T>(items: readonly T[], state: RngState): RngStep<T[]> {
  const remaining = [...items];
  const shuffled: T[] = [];
  let current = state;
  while (remaining.length > 0) {
    const draw = nextFloat(current);
    current = draw.state;
    const index = Math.floor(draw.value * remaining.length);
    shuffled.push(...remaining.splice(index, 1));
  }
  return { value: shuffled, state: current };
}
