import { z } from 'zod';

export type Namespace = 'ui' | 'pack';

export interface TranslationTree {
  readonly [key: string]: string | TranslationTree;
}

export const translationTree: z.ZodType<TranslationTree> = z.record(
  z.string(),
  z.union([z.string(), z.lazy(() => translationTree)]),
);

export type TranslationFiles = Readonly<
  Record<Namespace, Readonly<Record<string, unknown>>>
>;

export type TranslationResources = Readonly<
  Record<string, Readonly<Record<string, TranslationTree>>>
>;

export interface DiscoveredTranslations {
  readonly languages: readonly string[];
  readonly resources: TranslationResources;
}

function canonicalLocales(path: string, tag: string): readonly string[] {
  try {
    return Intl.getCanonicalLocales(tag);
  } catch (error) {
    throw new Error(`${path} is not named by a BCP 47 language tag`, {
      cause: error,
    });
  }
}

function languageOfFile(path: string): string {
  const tag = path.slice(path.lastIndexOf('/') + 1).replace(/\.json$/, '');
  const [canonical = tag] = canonicalLocales(path, tag);
  if (canonical !== tag) {
    throw new Error(
      `${path} must be named by its canonical language tag: ${canonical}.json`,
    );
  }
  return tag;
}

export function discoverTranslations(
  files: TranslationFiles,
): DiscoveredTranslations {
  const resources: Record<string, Record<string, TranslationTree>> = {};
  for (const [namespace, byPath] of Object.entries(files)) {
    for (const [path, content] of Object.entries(byPath)) {
      const language = languageOfFile(path);
      const tree = translationTree.safeParse(content);
      if (!tree.success) {
        throw new Error(`${path} is not a tree of translation texts`, {
          cause: tree.error,
        });
      }
      resources[language] = { ...resources[language], [namespace]: tree.data };
    }
  }
  return { languages: Object.keys(resources).sort(), resources };
}
