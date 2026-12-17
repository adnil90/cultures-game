import { describe, expect, it } from 'vitest';

import {
  chooseLanguage,
  fallbackLanguage,
  lookupLanguage,
} from './chooseLanguage';

const present = ['de', 'en', 'sv', 'zh-Hant'];

describe('lookupLanguage', () => {
  it.each([
    ['sv', 'sv'],
    ['sv-SE', 'sv'],
    ['sv-Latn-FI', 'sv'],
    ['zh-Hant-TW', 'zh-Hant'],
  ])('truncates %s from the end until it finds %s', (range, expected) => {
    expect(lookupLanguage(range, present)).toBe(expected);
  });

  it.each([
    ['de-u-co-phonebk', 'de'],
    ['de-DE-x-private', 'de'],
    ['de-a-bc-x-yz', 'de'],
  ])(
    'drops a singleton together with the subtag after it: %s finds %s',
    (range, expected) => {
      expect(lookupLanguage(range, present)).toBe(expected);
    },
  );

  it('does not let a singleton stand as the last subtag of a candidate', () => {
    expect(lookupLanguage('de-x-y', ['de-x'])).toBeUndefined();
  });

  it('prefers the longest present match', () => {
    expect(lookupLanguage('zh-Hant-TW', ['zh', 'zh-Hant'])).toBe('zh-Hant');
  });

  it.each([
    ['SV-se', 'sv'],
    ['ZH-hant-tw', 'zh-Hant'],
  ])(
    'matches %s case-insensitively and returns the present tag %s',
    (range, expected) => {
      expect(lookupLanguage(range, present)).toBe(expected);
    },
  );

  it('matches a range against a present tag written in another case', () => {
    expect(lookupLanguage('pt-BR', ['PT-br'])).toBe('PT-br');
  });

  it.each(['', '*', 'not a tag', 'sv_SE', 'x-private'])(
    'finds nothing for the invalid range %j',
    (range) => {
      expect(lookupLanguage(range, present)).toBeUndefined();
    },
  );

  it.each(['ja-JP', 'ja', 'svx'])(
    'finds nothing for %s when no prefix is present',
    (range) => {
      expect(lookupLanguage(range, present)).toBeUndefined();
    },
  );

  it('finds nothing when no language is present', () => {
    expect(lookupLanguage('en', [])).toBeUndefined();
  });
});

describe('chooseLanguage', () => {
  it('names English as the fallback language', () => {
    expect(fallbackLanguage).toBe('en');
  });

  it('chooses the stored pick over the device languages', () => {
    expect(chooseLanguage({ stored: 'de', device: ['sv-SE'], present })).toBe(
      'de',
    );
  });

  it('ignores a stored pick that is no longer present and follows the device', () => {
    expect(chooseLanguage({ stored: 'fi', device: ['sv-SE'], present })).toBe(
      'sv',
    );
  });

  it('ignores a stored pick that is not an exact present tag', () => {
    expect(chooseLanguage({ stored: 'sv-SE', device: ['de'], present })).toBe(
      'de',
    );
  });

  it('takes the first device language that has a match', () => {
    expect(
      chooseLanguage({
        stored: undefined,
        device: ['ja', 'de', 'sv'],
        present,
      }),
    ).toBe('de');
  });

  it('skips an invalid device tag and goes on with the next one', () => {
    expect(
      chooseLanguage({ stored: undefined, device: ['sv_SE', 'de'], present }),
    ).toBe('de');
  });

  it.each([[['ja-JP', 'ko']], [[]]])(
    'falls back to English for device languages %j',
    (device) => {
      expect(chooseLanguage({ stored: undefined, device, present })).toBe('en');
    },
  );
});
