import { createInstance, type i18n as I18n } from 'i18next';

import { chooseLanguage, fallbackLanguage } from './chooseLanguage';
import { discoverTranslations, type TranslationFiles } from './discover';
import { titleKey } from './keys';
import { readStoredLanguage, storeLanguage } from './storedLanguage';

export const bundledFiles: TranslationFiles = {
  ui: import.meta.glob('/src/ui/locales/*.json', {
    eager: true,
    import: 'default',
  }),
  pack: import.meta.glob('/src/pack/locales/*.json', {
    eager: true,
    import: 'default',
  }),
};

export interface Translations {
  readonly i18n: I18n;
  readonly languages: readonly string[];
}

function syncDocument(i18n: I18n): void {
  document.documentElement.lang = i18n.language;
  document.documentElement.dir = i18n.dir(i18n.language);
  document.title = i18n.t(titleKey);
}

export function startTranslations(
  files: TranslationFiles = bundledFiles,
): Translations {
  const { languages, resources } = discoverTranslations(files);
  const i18n = createInstance();
  void i18n.init({
    resources,
    lng: chooseLanguage({
      stored: readStoredLanguage(),
      device: navigator.languages,
      present: languages,
    }),
    fallbackLng: fallbackLanguage,
    ns: Object.keys(files),
    defaultNS: 'ui',
    interpolation: { escapeValue: false },
    saveMissing: import.meta.env.DEV,
    missingKeyHandler: (_languages, namespace, key) => {
      console.error(`No ${fallbackLanguage} text for ${namespace}:${key}`);
    },
  });
  syncDocument(i18n);
  i18n.on('languageChanged', () => {
    syncDocument(i18n);
  });
  return { i18n, languages };
}

export function pickLanguage(i18n: I18n, language: string): void {
  storeLanguage(language);
  void i18n.changeLanguage(language);
}
