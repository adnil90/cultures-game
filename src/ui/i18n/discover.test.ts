import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import { discoverTranslations } from './discover';

describe('discoverTranslations', () => {
  it('takes the language tag from the file name and keys the texts by language and namespace', () => {
    const ui = { language: { choose: 'Choose language' } };
    const pack = { title: 'Cultures' };

    expect(
      discoverTranslations({
        ui: { '/src/ui/locales/en.json': ui },
        pack: { '/src/pack/locales/en.json': pack },
      }),
    ).toEqual({ languages: ['en'], resources: { en: { ui, pack } } });
  });

  it('accepts a regional file named by its canonical tag', () => {
    expect(
      discoverTranslations({
        ui: { '/src/ui/locales/sv-SE.json': { a: 'b' } },
        pack: {},
      }).languages,
    ).toEqual(['sv-SE']);
  });

  it('rejects a file not named by its canonical tag and names the path and the canonical tag', () => {
    expect(() =>
      discoverTranslations({
        ui: { '/src/ui/locales/sv-se.json': { a: 'b' } },
        pack: {},
      }),
    ).toThrow(
      new Error(
        '/src/ui/locales/sv-se.json must be named by its canonical language tag: sv-SE.json',
      ),
    );
  });

  it('rejects a file whose name is no language tag and keeps the reason as the cause', () => {
    const discover = () =>
      discoverTranslations({
        ui: {},
        pack: { '/src/pack/locales/sv_SE.json': { a: 'b' } },
      });

    expect(discover).toThrow(
      '/src/pack/locales/sv_SE.json is not named by a BCP 47 language tag',
    );
    expect(discover).toThrow(
      expect.objectContaining({ cause: expect.any(RangeError) as unknown }),
    );
  });

  it('counts a language as present when only its pack texts exist', () => {
    expect(
      discoverTranslations({
        ui: { '/src/ui/locales/en.json': { a: 'b' } },
        pack: { '/src/pack/locales/de.json': { title: 'Kulturen' } },
      }),
    ).toEqual({
      languages: ['de', 'en'],
      resources: {
        de: { pack: { title: 'Kulturen' } },
        en: { ui: { a: 'b' } },
      },
    });
  });

  it('lists the present languages sorted by tag', () => {
    expect(
      discoverTranslations({
        ui: {
          '/src/ui/locales/sv.json': {},
          '/src/ui/locales/de.json': {},
        },
        pack: { '/src/pack/locales/en.json': {} },
      }).languages,
    ).toEqual(['de', 'en', 'sv']);
  });

  it('finds no language in no files', () => {
    expect(discoverTranslations({ ui: {}, pack: {} })).toEqual({
      languages: [],
      resources: {},
    });
  });

  it.each([
    ['a number leaf', { count: 3 }],
    ['an array', ['a', 'b']],
    ['a null leaf', { a: null }],
    ['a nested number leaf', { a: { b: { c: 1 } } }],
    ['a string', 'text'],
  ])(
    'rejects %s, names the path and keeps the ZodError as the cause',
    (_, content) => {
      const discover = () =>
        discoverTranslations({
          ui: { '/src/ui/locales/en.json': content },
          pack: {},
        });

      expect(discover).toThrow(
        '/src/ui/locales/en.json is not a tree of translation texts',
      );
      expect(discover).toThrow(
        expect.objectContaining({ cause: expect.any(ZodError) as unknown }),
      );
    },
  );
});
