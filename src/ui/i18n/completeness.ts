import { fallbackLanguage } from './chooseLanguage';
import type { TranslationResources, TranslationTree } from './discover';
import { cardNameKey, cardTextKey, termKey, titleKey } from './keys';

export type GapProblem =
  | 'missing'
  | 'notInEnglish'
  | 'placeholdersDiffer'
  | 'referencesDiffer'
  | 'referenceUnresolved'
  | 'pluralFormsMissing'
  | 'keyShape';

export interface TranslationGap {
  readonly language: string;
  readonly key: string;
  readonly problem: GapProblem;
  readonly detail?: string;
}

export interface CompletenessInput {
  readonly resources: TranslationResources;
  readonly completeLanguages: readonly string[];
  readonly codeNames: Readonly<Record<string, readonly string[]>>;
  readonly cards: readonly string[];
}

const pluralCategories: ReadonlySet<string> = new Set([
  'zero',
  'one',
  'two',
  'few',
  'many',
  'other',
]);
const segmentShape = /^[a-z][a-zA-Z0-9]*$/;
const placeholderPattern = /\{\{-?([^,}]*)/g;
const referencePattern = /\$t\(([^,)]*)/g;

interface Leaf {
  readonly name: string;
  readonly variant: string | undefined;
  readonly category: string | undefined;
}

interface Entry {
  readonly key: string;
  readonly nameKey: string;
  readonly groupKey: string;
  readonly category: string | undefined;
  readonly text: string;
}

interface Index {
  readonly declared: readonly Entry[];
  readonly entries: readonly Entry[];
  readonly keys: ReadonlySet<string>;
  readonly byName: ReadonlyMap<string, readonly Entry[]>;
  readonly byGroup: ReadonlyMap<string, readonly Entry[]>;
}

function isPluralCategory(segment: string | undefined): boolean {
  return segment !== undefined && pluralCategories.has(segment);
}

function parseLeaf(leaf: string): Leaf | undefined {
  const parts = leaf.split('_');
  if (!parts.every((part) => segmentShape.test(part))) {
    return undefined;
  }
  const category =
    parts.length > 1 && isPluralCategory(parts.at(-1))
      ? parts.pop()
      : undefined;
  const [name = '', variant, ...rest] = parts;
  if (rest.length > 0 || isPluralCategory(variant)) {
    return undefined;
  }
  return { name, variant, category };
}

function parseKey(
  namespace: string,
  path: readonly string[],
): Omit<Entry, 'text'> | undefined {
  const leaf = parseLeaf(path.at(-1) ?? '');
  const parents = path.slice(0, -1);
  if (leaf === undefined || !parents.every((part) => segmentShape.test(part))) {
    return undefined;
  }
  const nameKey = `${namespace}:${[...parents, leaf.name].join('.')}`;
  return {
    key: `${namespace}:${path.join('.')}`,
    nameKey,
    groupKey:
      leaf.variant === undefined ? nameKey : `${nameKey}_${leaf.variant}`,
    category: leaf.category,
  };
}

function entriesOf(
  language: string,
  namespaces: Readonly<Record<string, TranslationTree>>,
  gaps: TranslationGap[],
): Entry[] {
  const entries: Entry[] = [];
  const visit = (
    namespace: string,
    path: readonly string[],
    node: string | TranslationTree,
  ) => {
    if (typeof node !== 'string') {
      for (const [segment, child] of Object.entries(node)) {
        visit(namespace, [...path, segment], child);
      }
      return;
    }
    const parsed = parseKey(namespace, path);
    if (parsed === undefined) {
      gaps.push({
        language,
        key: `${namespace}:${path.join('.')}`,
        problem: 'keyShape',
      });
    } else {
      entries.push({ ...parsed, text: node });
    }
  };
  for (const [namespace, tree] of Object.entries(namespaces)) {
    visit(namespace, [], tree);
  }
  return entries;
}

function groupBy(
  entries: readonly Entry[],
  keyOf: (entry: Entry) => string,
): Map<string, Entry[]> {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return groups;
}

function indexEntries(declared: readonly Entry[]): Index {
  const entries = declared.filter((entry) => entry.text !== '');
  return {
    declared,
    entries,
    keys: new Set(entries.map((entry) => entry.key)),
    byName: groupBy(entries, (entry) => entry.nameKey),
    byGroup: groupBy(entries, (entry) => entry.groupKey),
  };
}

function captures(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((match) => (match[1] ?? '').trim());
}

function namesIn(entries: readonly Entry[], pattern: RegExp): string {
  const names = new Set(
    entries.flatMap((entry) => captures(entry.text, pattern)),
  );
  return [...names].sort().join(', ');
}

const sharedWithEnglish: readonly {
  readonly problem: GapProblem;
  readonly pattern: RegExp;
}[] = [
  { problem: 'placeholdersDiffer', pattern: placeholderPattern },
  { problem: 'referencesDiffer', pattern: referencePattern },
];

function isUnresolved(
  reference: string,
  english: Index,
  namespaces: ReadonlySet<string>,
): boolean {
  const separator = reference.indexOf(':');
  const namespace = reference.slice(0, separator);
  if (separator === -1 || !namespaces.has(namespace)) {
    return true;
  }
  if (reference.includes('{{')) {
    return false;
  }
  const parsed = parseKey(namespace, reference.slice(separator + 1).split('.'));
  return parsed === undefined || !english.byName.has(parsed.nameKey);
}

function unresolvedReferences(
  english: Index,
  namespaces: ReadonlySet<string>,
): TranslationGap[] {
  return english.entries.flatMap((entry) =>
    captures(entry.text, referencePattern)
      .filter((reference) => isUnresolved(reference, english, namespaces))
      .map((reference): TranslationGap => ({
        language: fallbackLanguage,
        key: entry.key,
        problem: 'referenceUnresolved',
        detail: reference,
      })),
  );
}

function disagreementsWithEnglish(
  language: string,
  index: Index,
  english: Index,
): TranslationGap[] {
  const gaps: TranslationGap[] = index.entries
    .filter((entry) => !english.byName.has(entry.nameKey))
    .map((entry) => ({ language, key: entry.key, problem: 'notInEnglish' }));
  for (const [groupKey, group] of index.byGroup) {
    const nameKey = group[0]?.nameKey ?? groupKey;
    const reference =
      english.byGroup.get(groupKey) ?? english.byName.get(nameKey);
    if (reference === undefined) {
      continue;
    }
    for (const { problem, pattern } of sharedWithEnglish) {
      const expected = namesIn(reference, pattern);
      const found = namesIn(group, pattern);
      if (found !== expected) {
        gaps.push({
          language,
          key: groupKey,
          problem,
          detail: `expected ${expected || '(none)'}; found ${found || '(none)'}`,
        });
      }
    }
  }
  return gaps;
}

function coverageGaps(
  language: string,
  index: Index,
  requiredKeys: ReadonlySet<string>,
  requiredPluralGroups: readonly string[],
): TranslationGap[] {
  const gaps: TranslationGap[] = [...requiredKeys]
    .filter((key) => !index.keys.has(key))
    .map((key) => ({ language, key, problem: 'missing' }));
  const pluralGroups = new Set([
    ...requiredPluralGroups,
    ...index.entries
      .filter((entry) => entry.category !== undefined)
      .map((entry) => entry.groupKey),
  ]);
  const categories = new Intl.PluralRules(language).resolvedOptions()
    .pluralCategories;
  for (const group of pluralGroups) {
    for (const category of categories) {
      const key = `${group}_${category}`;
      if (!index.keys.has(key)) {
        gaps.push({ language, key, problem: 'pluralFormsMissing' });
      }
    }
  }
  return gaps;
}

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

export function findTranslationGaps(
  input: CompletenessInput,
): TranslationGap[] {
  const gaps: TranslationGap[] = [];
  const indexes = new Map(
    Object.entries(input.resources).map(([language, namespaces]) => [
      language,
      indexEntries(entriesOf(language, namespaces, gaps)),
    ]),
  );
  const english = indexes.get(fallbackLanguage) ?? indexEntries([]);
  gaps.push(
    ...unresolvedReferences(
      english,
      new Set(Object.keys(input.resources[fallbackLanguage] ?? {})),
    ),
  );
  for (const [language, index] of indexes) {
    if (language !== fallbackLanguage) {
      gaps.push(...disagreementsWithEnglish(language, index, english));
    }
  }

  const termKeys = Object.entries(input.codeNames).flatMap(([kind, codes]) =>
    codes.map((code) => termKey(kind, code)),
  );
  const plainEnglish = english.declared.filter(
    (entry) => entry.groupKey === entry.nameKey,
  );
  const requiredKeys = new Set([
    titleKey,
    ...termKeys,
    ...input.cards.flatMap((card) => [cardNameKey(card), cardTextKey(card)]),
    ...plainEnglish
      .filter((entry) => entry.category === undefined)
      .map((entry) => entry.key),
  ]);
  const requiredPluralGroups = [
    ...termKeys,
    ...plainEnglish
      .filter((entry) => entry.category !== undefined)
      .map((entry) => entry.groupKey),
  ];
  for (const language of input.completeLanguages) {
    gaps.push(
      ...coverageGaps(
        language,
        indexes.get(language) ?? indexEntries([]),
        requiredKeys,
        requiredPluralGroups,
      ),
    );
  }

  return gaps.sort(
    (a, b) =>
      compareText(a.language, b.language) ||
      compareText(a.key, b.key) ||
      compareText(a.problem, b.problem),
  );
}
