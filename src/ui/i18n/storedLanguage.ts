const storageKey = 'cultures.language';

function localStorageIfAny(): Storage | undefined {
  const browser: { readonly localStorage?: Storage | null } = globalThis;
  return browser.localStorage ?? undefined;
}

export function readStoredLanguage(): string | undefined {
  try {
    return localStorageIfAny()?.getItem(storageKey) ?? undefined;
  } catch (error) {
    if (error instanceof DOMException) {
      return undefined;
    }
    throw error;
  }
}

export function storeLanguage(language: string): void {
  try {
    localStorageIfAny()?.setItem(storageKey, language);
  } catch (error) {
    if (!(error instanceof DOMException)) {
      throw error;
    }
  }
}
