import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { nextFloat, shuffle, type RngState } from './rng';

const uint32 = fc.nat({ max: 0xffff_ffff });

function draws(state: RngState, count: number) {
  const values: number[] = [];
  const states: RngState[] = [];
  let current = state;
  for (let i = 0; i < count; i++) {
    const step = nextFloat(current);
    values.push(step.value);
    states.push(step.state);
    current = step.state;
  }
  return { values, states };
}

function sorted(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

describe('nextFloat', () => {
  it.each([
    {
      seed: 0,
      outputs: [0x4434b462, 0x00159c37, 0x39285b08, 0x256d8104, 0x77a2cbd4],
    },
    {
      seed: 1,
      outputs: [0xa087eaf3, 0x00b349c9, 0x8706c4eb, 0xfb2627fd, 0xf7e79d2b],
    },
    {
      seed: 0xffff_ffff,
      outputs: [0xe57bf3d3, 0x3081a5a4, 0xb7350390, 0xf1ade904, 0xd8616a2f],
    },
  ])(
    'divides the mulberry32 reference outputs from seed $seed by 2^32',
    ({ seed, outputs }) => {
      expect(draws(seed, outputs.length).values).toEqual(
        outputs.map((output) => output / 2 ** 32),
      );
    },
  );

  it.each([
    {
      seed: 0,
      states: [0x6d2b79f5, 0xda56f3ea, 0x47826ddf, 0xb4ade7d4, 0x21d961c9],
    },
    {
      seed: 0xffff_ffff,
      states: [0x6d2b79f4, 0xda56f3e9, 0x47826dde, 0xb4ade7d3, 0x21d961c8],
    },
  ])(
    'advances the state from seed $seed by 0x6d2b79f5 modulo 2^32',
    ({ seed, states }) => {
      expect(draws(seed, states.length).states).toEqual(states);
    },
  );

  it('gives the same sequence for the same seed', async () => {
    await fc.assert(
      fc.property(uint32, (seed) => {
        expect(draws(seed, 20)).toEqual(draws(seed, 20));
      }),
    );
  });

  it('returns values in [0, 1)', async () => {
    await fc.assert(
      fc.property(uint32, (state) => {
        const { value } = nextFloat(state);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }),
    );
  });

  it('returns the next state as an unsigned 32-bit integer', async () => {
    await fc.assert(
      fc.property(uint32, (state) => {
        const next = nextFloat(state).state;
        expect(Number.isInteger(next)).toBe(true);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(0xffff_ffff);
      }),
    );
  });

  it('reads an integer state modulo 2^32', async () => {
    await fc.assert(
      fc.property(
        uint32,
        fc.integer({ min: -(2 ** 20), max: 2 ** 20 }),
        (state, wraps) => {
          expect(nextFloat(state + wraps * 2 ** 32)).toEqual(nextFloat(state));
        },
      ),
    );
  });
});

describe('shuffle', () => {
  it('draws items without replacement in mulberry32 order', () => {
    expect(shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 42)).toEqual({
      value: [6, 4, 8, 5, 1, 3, 2, 7, 9, 0],
      state: 0x43b2c3bc,
    });
  });

  it('takes one draw per item and returns the state after the last draw', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), uint32, (items, state) => {
        const expected = draws(state, items.length).states.at(-1) ?? state;
        expect(shuffle(items, state).state).toBe(expected);
      }),
    );
  });

  it('returns an empty array and the unchanged state for no items', () => {
    expect(shuffle([], 7)).toEqual({ value: [], state: 7 });
  });

  it('returns a permutation of its input', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 5 })),
        uint32,
        (items, state) => {
          const { value } = shuffle(items, state);
          expect(value).toHaveLength(items.length);
          expect(sorted(value)).toEqual(sorted(items));
        },
      ),
    );
  });

  it('keeps undefined and null items', () => {
    const { value } = shuffle([undefined, null, undefined, 0], 3);

    expect(value).toHaveLength(4);
    expect(value.filter((item) => item === undefined)).toHaveLength(2);
    expect(value).toContain(null);
    expect(value).toContain(0);
  });

  it('is reproducible for the same items and state', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), uint32, (items, state) => {
        expect(shuffle(items, state)).toEqual(shuffle(items, state));
      }),
    );
  });

  it('leaves the input array unchanged and returns a new array', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), uint32, (items, state) => {
        const input = Object.freeze([...items]);

        const { value } = shuffle(input, state);

        expect(input).toEqual(items);
        expect(value).not.toBe(input);
      }),
    );
  });

  it('has no naive-swap bias: every ordering of three items comes up 950 to 1050 times over 6000 seeds', () => {
    const counts = new Map<string, number>();
    for (let seed = 0; seed < 6000; seed++) {
      const ordering = shuffle(['a', 'b', 'c'], seed).value.join('');
      counts.set(ordering, (counts.get(ordering) ?? 0) + 1);
    }

    expect([...counts.keys()].sort()).toEqual([
      'abc',
      'acb',
      'bac',
      'bca',
      'cab',
      'cba',
    ]);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThanOrEqual(950);
      expect(count).toBeLessThanOrEqual(1050);
    }
  });
});
