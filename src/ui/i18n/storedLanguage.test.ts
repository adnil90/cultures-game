import { afterEach, describe, expect, it, vi } from 'vitest';

import { readStoredLanguage, storeLanguage } from './storedLanguage';

const withoutLocalStorage = [
  [
    'exposes local storage as null',
    () => {
      vi.stubGlobal('localStorage', null);
    },
  ],
  [
    'has no local storage',
    () => {
      vi.stubGlobal('localStorage', undefined);
      Reflect.deleteProperty(globalThis, 'localStorage');
    },
  ],
] as const;

describe('the stored language pick', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads nothing when no pick was stored', () => {
    expect(readStoredLanguage()).toBeUndefined();
  });

  it('reads back the stored pick from one local storage entry', () => {
    storeLanguage('sv');

    expect(readStoredLanguage()).toBe('sv');
    expect(localStorage.length).toBe(1);
  });

  it('replaces the stored pick with a later one', () => {
    storeLanguage('sv');
    storeLanguage('de');

    expect(readStoredLanguage()).toBe('de');
    expect(localStorage.length).toBe(1);
  });

  it('reads nothing when the browser denies storage', () => {
    storeLanguage('sv');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(readStoredLanguage()).toBeUndefined();
  });

  it('gives up a write that storage refuses without throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => {
      storeLanguage('sv');
    }).not.toThrow();
  });

  it.each(withoutLocalStorage)(
    'reads nothing when the browser %s',
    (_, removeLocalStorage) => {
      removeLocalStorage();

      expect(readStoredLanguage()).toBeUndefined();
    },
  );

  it.each(withoutLocalStorage)(
    'gives up a write without throwing when the browser %s',
    (_, removeLocalStorage) => {
      removeLocalStorage();

      expect(() => {
        storeLanguage('sv');
      }).not.toThrow();
    },
  );

  it('lets an error other than a storage refusal through', () => {
    const failure = new TypeError('broken');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw failure;
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw failure;
    });

    expect(readStoredLanguage).toThrow(failure);
    expect(() => {
      storeLanguage('sv');
    }).toThrow(failure);
  });
});
