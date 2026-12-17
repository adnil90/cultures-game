import { describe, expect, it } from 'vitest';

import { codeNames } from './codeNames';

describe('codeNames', () => {
  it('lists the two kinds resource and state', () => {
    expect(Object.keys(codeNames)).toEqual(['resource', 'state']);
  });

  it('lists the four resources materials, population, progress and goods', () => {
    expect(codeNames.resource.options).toEqual([
      'materials',
      'population',
      'progress',
      'goods',
    ]);
  });

  it('lists the two states barbarian and empire', () => {
    expect(codeNames.state.options).toEqual(['barbarian', 'empire']);
  });

  it.each(['materials', 'population', 'progress', 'goods'])(
    'accepts the resource code name %s',
    (code) => {
      expect(codeNames.resource.safeParse(code).success).toBe(true);
    },
  );

  it.each(['barbarian', 'empire'])('accepts the state code name %s', (code) => {
    expect(codeNames.state.safeParse(code).success).toBe(true);
  });

  it.each([
    ['a display name', 'money'],
    ['a code name of another kind', 'empire'],
    ['an empty string', ''],
  ])('refuses %s as a resource', (_, value) => {
    expect(codeNames.resource.safeParse(value).success).toBe(false);
  });

  it('refuses a resource code name as a state', () => {
    expect(codeNames.state.safeParse('materials').success).toBe(false);
  });
});
