export const fallbackLanguage = 'en';

function canonicalRange(range: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(range)[0];
  } catch (error) {
    if (error instanceof RangeError) {
      return undefined;
    }
    throw error;
  }
}

function isSingleton(subtag: string | undefined): boolean {
  return subtag?.length === 1;
}

// RFC 4647 §3.4, pinned in chooseLanguage.test.ts
export function lookupLanguage(
  range: string,
  present: readonly string[],
): string | undefined {
  const canonical = canonicalRange(range);
  if (canonical === undefined) {
    return undefined;
  }
  const subtags = canonical.toLowerCase().split('-');
  while (subtags.length > 0) {
    const candidate = subtags.join('-');
    const match = present.find((tag) => tag.toLowerCase() === candidate);
    if (match !== undefined) {
      return match;
    }
    subtags.pop();
    if (isSingleton(subtags.at(-1))) {
      subtags.pop();
    }
  }
  return undefined;
}

export function chooseLanguage({
  stored,
  device,
  present,
}: {
  readonly stored: string | undefined;
  readonly device: readonly string[];
  readonly present: readonly string[];
}): string {
  if (stored !== undefined && present.includes(stored)) {
    return stored;
  }
  for (const range of device) {
    const match = lookupLanguage(range, present);
    if (match !== undefined) {
      return match;
    }
  }
  return fallbackLanguage;
}
