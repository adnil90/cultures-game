import { describe, expect, it } from 'vitest';

import { codeNames } from '../../engine/codeNames';
import {
  findTranslationGaps,
  type CompletenessInput,
  type TranslationGap,
} from './completeness';
import {
  discoverTranslations,
  type TranslationResources,
  type TranslationTree,
} from './discover';
import { bundledFiles } from './translations';

const complete: TranslationResources = {
  en: {
    ui: {
      greeting: 'Hello {{name}}',
      amount:
        '{{count, number}} $t(pack:resource.{{resource}}, {"count": {{count}} })',
      apple_one: 'one apple',
      apple_other: '{{count}} apples',
    },
    pack: {
      title: 'Cultures',
      resource: { wood: 'wood', wood_one: 'wood', wood_other: 'wood' },
      card: {
        harbour: {
          name: 'Harbour',
          text: 'Gain 2 $t(pack:resource.wood, {"count": 2}).',
        },
      },
    },
  },
  sv: {
    ui: {
      greeting: 'Hej {{name}}',
      amount:
        '{{count, number}} $t(pack:resource.{{resource}}, {"count": {{count}} })',
      apple_one: 'ett äpple',
      apple_other: '{{count}} äpplen',
    },
    pack: {
      title: 'Kulturer',
      resource: { wood: 'trä', wood_one: 'trä', wood_other: 'trä' },
      card: {
        harbour: {
          name: 'Hamn',
          text: 'Få 2 $t(pack:resource.wood, {"count": 2}).',
        },
      },
    },
  },
};

const input: CompletenessInput = {
  resources: complete,
  completeLanguages: ['en', 'sv'],
  codeNames: { resource: ['wood'] },
  cards: ['harbour'],
};

function setIn(
  tree: TranslationTree,
  path: readonly string[],
  text: string | undefined,
): TranslationTree {
  const [head, ...rest] = path;
  if (head === undefined) {
    return tree;
  }
  const { [head]: current, ...others } = tree;
  if (rest.length > 0) {
    const child = typeof current === 'object' ? current : {};
    return { ...others, [head]: setIn(child, rest, text) };
  }
  return text === undefined ? others : { ...others, [head]: text };
}

type Edit = readonly [language: string, key: string, text: string | undefined];

function gapsAfter(...edits: readonly Edit[]): TranslationGap[] {
  let resources = complete;
  for (const [language, key, text] of edits) {
    const [namespace = '', path = ''] = key.split(':');
    const trees = resources[language] ?? {};
    resources = {
      ...resources,
      [language]: {
        ...trees,
        [namespace]: setIn(trees[namespace] ?? {}, path.split('.'), text),
      },
    };
  }
  return findTranslationGaps({ ...input, resources });
}

describe('the static completeness gate', () => {
  it('the shipped English and Swedish translations have no gap', () => {
    expect(
      findTranslationGaps({
        resources: discoverTranslations(bundledFiles).resources,
        completeLanguages: ['en', 'sv'],
        codeNames: Object.fromEntries(
          Object.entries(codeNames).map(([kind, schema]) => [
            kind,
            schema.options,
          ]),
        ),
        cards: [],
      }),
    ).toEqual([]);
  });

  it('finds no gap in a complete fixture', () => {
    expect(findTranslationGaps(input)).toEqual([]);
  });
});

describe('coverage', () => {
  it('reports every form of a code name with no English term, in every complete language', () => {
    expect(
      findTranslationGaps({
        ...input,
        codeNames: { resource: ['wood', 'stone'] },
      }),
    ).toEqual([
      { language: 'en', key: 'pack:resource.stone', problem: 'missing' },
      {
        language: 'en',
        key: 'pack:resource.stone_one',
        problem: 'pluralFormsMissing',
      },
      {
        language: 'en',
        key: 'pack:resource.stone_other',
        problem: 'pluralFormsMissing',
      },
      { language: 'sv', key: 'pack:resource.stone', problem: 'missing' },
      {
        language: 'sv',
        key: 'pack:resource.stone_one',
        problem: 'pluralFormsMissing',
      },
      {
        language: 'sv',
        key: 'pack:resource.stone_other',
        problem: 'pluralFormsMissing',
      },
    ]);
  });

  it('reports a card in card data that has no texts', () => {
    expect(
      findTranslationGaps({ ...input, cards: ['harbour', 'market'] }),
    ).toEqual([
      { language: 'en', key: 'pack:card.market.name', problem: 'missing' },
      { language: 'en', key: 'pack:card.market.text', problem: 'missing' },
      { language: 'sv', key: 'pack:card.market.name', problem: 'missing' },
      { language: 'sv', key: 'pack:card.market.text', problem: 'missing' },
    ]);
  });

  it('reports a card text Swedish lacks', () => {
    expect(gapsAfter(['sv', 'pack:card.harbour.text', undefined])).toEqual([
      { language: 'sv', key: 'pack:card.harbour.text', problem: 'missing' },
    ]);
  });

  it('reports an interface text Swedish lacks', () => {
    expect(gapsAfter(['sv', 'ui:greeting', undefined])).toEqual([
      { language: 'sv', key: 'ui:greeting', problem: 'missing' },
    ]);
  });

  it('reports a missing game title', () => {
    expect(gapsAfter(['en', 'pack:title', undefined])).toEqual([
      { language: 'en', key: 'pack:title', problem: 'missing' },
      { language: 'sv', key: 'pack:title', problem: 'notInEnglish' },
    ]);
  });

  it.each([
    ['an interface text', 'ui:greeting', 'missing'],
    ['a term form', 'pack:resource.wood_other', 'pluralFormsMissing'],
  ])('counts an empty Swedish text as missing: %s', (_, key, problem) => {
    expect(gapsAfter(['sv', key, ''])).toEqual([
      { language: 'sv', key, problem },
    ]);
  });

  it.each([
    [
      'Swedish filled',
      'Hej {{name}}',
      { language: 'sv', key: 'ui:greeting', problem: 'notInEnglish' },
    ],
    [
      'Swedish empty too',
      '',
      { language: 'sv', key: 'ui:greeting', problem: 'missing' },
    ],
  ])(
    'counts an empty English text as missing: %s',
    (_, swedish, swedishGap) => {
      expect(
        gapsAfter(['en', 'ui:greeting', ''], ['sv', 'ui:greeting', swedish]),
      ).toEqual([
        { language: 'en', key: 'ui:greeting', problem: 'missing' },
        swedishGap,
      ]);
    },
  );

  it('reports every key of a complete language that has no texts at all', () => {
    expect(
      findTranslationGaps({
        ...input,
        completeLanguages: ['en', 'fi'],
      }).filter((gap) => gap.language === 'fi'),
    ).toEqual(
      [
        ['pack:card.harbour.name', 'missing'],
        ['pack:card.harbour.text', 'missing'],
        ['pack:resource.wood', 'missing'],
        ['pack:resource.wood_one', 'pluralFormsMissing'],
        ['pack:resource.wood_other', 'pluralFormsMissing'],
        ['pack:title', 'missing'],
        ['ui:amount', 'missing'],
        ['ui:apple_one', 'pluralFormsMissing'],
        ['ui:apple_other', 'pluralFormsMissing'],
        ['ui:greeting', 'missing'],
      ].map(([key, problem]) => ({ language: 'fi', key, problem })),
    );
  });

  it('does not hold a language outside the complete languages to coverage', () => {
    expect(gapsAfter(['de', 'pack:title', 'Kulturen'])).toEqual([]);
  });
});

describe('entries English lacks', () => {
  it('reports a Swedish entry English lacks', () => {
    expect(gapsAfter(['sv', 'ui:farewell', 'Hej då'])).toEqual([
      { language: 'sv', key: 'ui:farewell', problem: 'notInEnglish' },
    ]);
  });

  it('reports an entry English lacks in a language outside the complete languages', () => {
    expect(gapsAfter(['de', 'pack:card.market.name', 'Markt'])).toEqual([
      { language: 'de', key: 'pack:card.market.name', problem: 'notInEnglish' },
    ]);
  });

  it('allows a variant English lacks', () => {
    expect(
      gapsAfter(
        ['sv', 'pack:resource.wood_definite', 'träet'],
        ['sv', 'pack:resource.wood_definite_one', 'träet'],
        ['sv', 'pack:resource.wood_definite_other', 'träet'],
      ),
    ).toEqual([]);
  });

  it('allows a plural category English lacks', () => {
    expect(
      gapsAfter(
        ['pl', 'pack:resource.wood_few', 'drewna'],
        ['pl', 'pack:resource.wood_many', 'drewien'],
      ),
    ).toEqual([]);
  });
});

describe('placeholders and references', () => {
  it('reports a placeholder that differs from English', () => {
    expect(gapsAfter(['sv', 'ui:greeting', 'Hej {{nam}}'])).toEqual([
      {
        language: 'sv',
        key: 'ui:greeting',
        problem: 'placeholdersDiffer',
        detail: 'expected name; found nam',
      },
    ]);
  });

  it('reports a placeholder English has and the language drops', () => {
    expect(gapsAfter(['de', 'ui:greeting', 'Hallo'])).toEqual([
      {
        language: 'de',
        key: 'ui:greeting',
        problem: 'placeholdersDiffer',
        detail: 'expected name; found (none)',
      },
    ]);
  });

  it('reads a placeholder name without its format and unescape marker', () => {
    expect(
      gapsAfter(
        ['en', 'ui:greeting', 'Hello {{- name, uppercase}}'],
        ['sv', 'ui:greeting', 'Hej {{name}}'],
      ),
    ).toEqual([]);
  });

  it('compares the placeholders of a plural entry over all its forms', () => {
    expect(
      gapsAfter(
        ['pl', 'ui:apple_one', 'jedno jabłko'],
        ['pl', 'ui:apple_few', '{{count}} jabłka'],
        ['pl', 'ui:apple_many', '{{count}} jabłek'],
        ['pl', 'ui:apple_other', '{{count}} jabłka'],
      ),
    ).toEqual([]);
  });

  it('reports a term reference that differs from English', () => {
    expect(
      gapsAfter([
        'sv',
        'pack:card.harbour.text',
        'Få 2 $t(pack:resource.stone, {"count": 2}).',
      ]),
    ).toEqual([
      {
        language: 'sv',
        key: 'pack:card.harbour.text',
        problem: 'referencesDiffer',
        detail: 'expected pack:resource.wood; found pack:resource.stone',
      },
    ]);
  });

  it('compares a reference with a placeholder in it as text', () => {
    expect(
      gapsAfter([
        'sv',
        'ui:amount',
        '{{count, number}} $t(pack:state.{{resource}}, {"count": {{count}} })',
      ]),
    ).toEqual([
      {
        language: 'sv',
        key: 'ui:amount',
        problem: 'referencesDiffer',
        detail:
          'expected pack:resource.{{resource}}; found pack:state.{{resource}}',
      },
    ]);
  });

  it('reports a reference to an entry English lacks', () => {
    const text = 'Gain 2 $t(pack:resource.stone, {"count": 2}).';

    expect(
      gapsAfter(
        ['en', 'pack:card.harbour.text', text],
        ['sv', 'pack:card.harbour.text', text],
      ),
    ).toEqual([
      {
        language: 'en',
        key: 'pack:card.harbour.text',
        problem: 'referenceUnresolved',
        detail: 'pack:resource.stone',
      },
    ]);
  });

  it.each([
    ['without a namespace', 'resource.wood'],
    ['to a namespace English lacks', 'rules:resource.wood'],
    ['with a key of the wrong shape', 'pack:resource.Wood'],
    ['with a placeholder and without a namespace', 'resource.{{resource}}'],
  ])('reports a reference %s', (_, reference) => {
    const text = `Gain 2 $t(${reference}, {"count": 2}).`;

    expect(
      gapsAfter(
        ['en', 'pack:card.harbour.text', text],
        ['sv', 'pack:card.harbour.text', text],
      ),
    ).toEqual([
      {
        language: 'en',
        key: 'pack:card.harbour.text',
        problem: 'referenceUnresolved',
        detail: reference,
      },
    ]);
  });

  it('resolves a reference to a term English has only in plural forms', () => {
    const text = 'Eat $t(ui:apple, {"count": 2}).';

    expect(
      gapsAfter(
        ['en', 'pack:card.harbour.text', text],
        ['sv', 'pack:card.harbour.text', text],
      ),
    ).toEqual([]);
  });
});

describe('plural forms', () => {
  it('reports a plural category missing from a term', () => {
    expect(gapsAfter(['sv', 'pack:resource.wood_one', undefined])).toEqual([
      {
        language: 'sv',
        key: 'pack:resource.wood_one',
        problem: 'pluralFormsMissing',
      },
    ]);
  });

  it('reports a plural category missing from an interface text English gives plural forms', () => {
    expect(gapsAfter(['sv', 'ui:apple_one', undefined])).toEqual([
      {
        language: 'sv',
        key: 'ui:apple_one',
        problem: 'pluralFormsMissing',
      },
    ]);
  });

  it('reports a plural category missing from a variant that has plural forms', () => {
    expect(
      gapsAfter(['sv', 'pack:resource.wood_definite_one', 'träet']),
    ).toEqual([
      {
        language: 'sv',
        key: 'pack:resource.wood_definite_other',
        problem: 'pluralFormsMissing',
      },
    ]);
  });

  it('asks a complete language for the plural categories it uses, not those English uses', () => {
    const japanese: TranslationResources = {
      ...complete,
      ja: {
        ui: {
          greeting: 'こんにちは {{name}}',
          amount:
            '{{count, number}} $t(pack:resource.{{resource}}, {"count": {{count}} })',
          apple_other: 'りんご {{count}} 個',
        },
        pack: {
          title: '文化',
          resource: { wood: '木材', wood_other: '木材' },
          card: {
            harbour: {
              name: '港',
              text: '$t(pack:resource.wood, {"count": 2}) を 2 得る。',
            },
          },
        },
      },
    };

    expect(
      findTranslationGaps({
        ...input,
        resources: japanese,
        completeLanguages: ['en', 'ja'],
      }),
    ).toEqual([]);
  });

  it('does not hold a language outside the complete languages to plural forms', () => {
    expect(
      gapsAfter(
        ['de', 'pack:resource.wood', 'Holz'],
        ['de', 'pack:resource.wood_one', 'Holz'],
      ),
    ).toEqual([]);
  });
});

describe('key shape', () => {
  it.each([
    ['a capital first letter', 'ui:Greeting'],
    ['a dash', 'ui:good-bye'],
    ['a leading digit', 'ui:2nd'],
    ['an empty segment', 'ui:farewell_'],
    ['a parent segment of the wrong shape', 'ui:Menu.open'],
    ['a variant that is a plural category', 'ui:apple_one_other'],
    ['a third suffix that is not a plural category', 'ui:apple_definite_big'],
    ['more than two suffixes', 'ui:apple_definite_big_one'],
  ])('reports a key with %s', (_, key) => {
    expect(
      gapsAfter(['en', key, 'text'], ['sv', key, 'text']).filter(
        (gap) => gap.problem === 'keyShape',
      ),
    ).toEqual([
      { language: 'en', key, problem: 'keyShape' },
      { language: 'sv', key, problem: 'keyShape' },
    ]);
  });

  it('reports a key of the wrong shape once and holds it to no other rule', () => {
    expect(gapsAfter(['en', 'ui:Greeting', 'Hi'])).toEqual([
      { language: 'en', key: 'ui:Greeting', problem: 'keyShape' },
    ]);
  });

  it.each([
    'ui:apple',
    'ui:apple_one',
    'ui:apple_definite',
    'ui:apple_definite_one',
    'ui:menu.open2',
    'ui:one',
  ])('accepts the key %s', (key) => {
    expect(
      gapsAfter(['en', key, 'text'], ['sv', key, 'text']).filter(
        (gap) => gap.problem === 'keyShape',
      ),
    ).toEqual([]);
  });
});
