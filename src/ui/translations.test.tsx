import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { codeNames } from '../engine/codeNames';
import { App } from './App';
import {
  translationTree,
  type Namespace,
  type TranslationFiles,
  type TranslationTree,
} from './i18n/discover';
import {
  bundledFiles,
  startTranslations,
  type Translations,
} from './i18n/translations';
import { useGameText } from './i18n/useGameText';

type Additions = Readonly<
  Partial<Record<Namespace, Readonly<Record<string, TranslationTree>>>>
>;

const harbour: Additions = {
  pack: {
    en: {
      card: {
        harbour: {
          name: 'Harbour',
          text: 'Gain 2 $t(pack:resource.materials, {"count": 2}).',
        },
      },
    },
    sv: {
      card: {
        harbour: {
          name: 'Hamn',
          text: 'Få 2 $t(pack:resource.materials, {"count": 2}).',
        },
      },
    },
  },
};

function merge(
  base: TranslationTree,
  override: TranslationTree,
): TranslationTree {
  const merged: Record<string, string | TranslationTree> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = merged[key];
    merged[key] =
      typeof value === 'string' || typeof current !== 'object'
        ? value
        : merge(current, value);
  }
  return merged;
}

function localePath(namespace: Namespace, language: string): string {
  const [shipped = ''] = Object.keys(bundledFiles[namespace]);
  return `${shipped.slice(0, shipped.lastIndexOf('/'))}/${language}.json`;
}

function filesWith(...additions: readonly Additions[]): TranslationFiles {
  const files = { ui: { ...bundledFiles.ui }, pack: { ...bundledFiles.pack } };
  for (const addition of additions) {
    for (const namespace of ['ui', 'pack'] satisfies Namespace[]) {
      for (const [language, tree] of Object.entries(
        addition[namespace] ?? {},
      )) {
        const path = localePath(namespace, language);
        const shipped = files[namespace][path];
        files[namespace][path] =
          shipped === undefined
            ? tree
            : merge(translationTree.parse(shipped), tree);
      }
    }
  }
  return files;
}

const amountCounts = [1, 2, 3];

function Showcase({ cards }: { readonly cards: readonly string[] }) {
  const text = useGameText();
  return (
    <ul>
      {codeNames.resource.options.map((code) => (
        <li key={code}>{text.term('resource', code)}</li>
      ))}
      {codeNames.state.options.map((code) => (
        <li key={code}>{text.term('state', code)}</li>
      ))}
      {amountCounts.map((count) => (
        <li key={count}>{text.amount({ resource: 'materials', count })}</li>
      ))}
      {cards.flatMap((card) => [
        <li key={`${card}.name`}>{text.cardName(card)}</li>,
        <li key={`${card}.text`}>{text.cardText(card)}</li>,
      ])}
    </ul>
  );
}

function renderGame(
  translations: Translations,
  cards: readonly string[] = ['harbour'],
) {
  return render(
    <>
      <App translations={translations} />
      <I18nextProvider i18n={translations.i18n}>
        <Showcase cards={cards} />
      </I18nextProvider>
    </>,
  );
}

function shownTexts(): Set<string> {
  const texts = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? '';
    if (text !== '') {
      texts.add(text);
    }
  }
  for (const element of document.body.querySelectorAll('[aria-label]')) {
    texts.add(element.getAttribute('aria-label') ?? '');
  }
  return texts;
}

function heading() {
  return screen.getByRole('heading', { level: 1 });
}

async function waitForMenuToClose() {
  await waitFor(() => {
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
}

async function pickFromEnglish(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await user.click(screen.getByRole('button', { name: 'Choose language' }));
  await user.click(screen.getByRole('menuitemradio', { name }));
  await waitForMenuToClose();
}

describe('first run', () => {
  it('first run on a Swedish device renders the title screen in Swedish, sets <html lang> to sv and stores nothing', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['sv-SE']);

    render(<App translations={startTranslations()} />);

    expect(heading()).toHaveAccessibleName('Kulturer');
    expect(
      screen.getByRole('button', { name: 'Välj språk' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('sv');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.title).toBe('Kulturer');
    expect(localStorage.length).toBe(0);
  });

  it.each([
    { device: ['sv-FI'], language: 'sv', title: 'Kulturer' },
    { device: ['ja-JP'], language: 'en', title: 'Cultures' },
    { device: ['ja', 'sv'], language: 'sv', title: 'Kulturer' },
  ])(
    'first run chooses $language for device languages $device',
    ({ device, language, title }) => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(device);

      render(<App translations={startTranslations()} />);

      expect(heading()).toHaveAccessibleName(title);
      expect(document.documentElement.lang).toBe(language);
      expect(localStorage.length).toBe(0);
    },
  );
});

describe('picking a language', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('picking Swedish replaces every English text on screen, sets <html lang> to sv and keeps Swedish on a fresh start from an English device', async () => {
    const user = userEvent.setup();
    const files = filesWith(harbour);
    renderGame(startTranslations(files));
    const english = shownTexts();

    await pickFromEnglish(user, 'Svenska');

    const swedish = shownTexts();
    expect(english).toEqual(
      new Set([
        'Cultures',
        'Choose language',
        'money',
        'population',
        'technology',
        'trade',
        'rising',
        'golden age',
        '1 money',
        '2 money',
        '3 money',
        'Harbour',
        'Gain 2 money.',
      ]),
    );
    expect(swedish).toEqual(
      new Set([
        'Kulturer',
        'Välj språk',
        'pengar',
        'befolkning',
        'teknik',
        'handel',
        'uppgång',
        'guldålder',
        '1 pengar',
        '2 pengar',
        '3 pengar',
        'Hamn',
        'Få 2 pengar.',
      ]),
    );
    expect([...english].filter((text) => swedish.has(text))).toEqual([]);
    expect(document.documentElement.lang).toBe('sv');
    expect(document.title).toBe('Kulturer');

    cleanup();
    render(<App translations={startTranslations(files)} />);

    expect(heading()).toHaveAccessibleName('Kulturer');
    expect(document.documentElement.lang).toBe('sv');
  });

  it('a pick that cannot be stored still applies for the session and is gone on a fresh start', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const user = userEvent.setup();
    render(<App translations={startTranslations()} />);

    await pickFromEnglish(user, 'Svenska');

    expect(heading()).toHaveAccessibleName('Kulturer');
    expect(document.documentElement.lang).toBe('sv');

    cleanup();
    render(<App translations={startTranslations()} />);

    expect(heading()).toHaveAccessibleName('Cultures');
  });

  it('a storage that throws on read leaves the device language in charge', () => {
    localStorage.setItem('cultures.language', 'en');
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['sv-SE']);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    render(<App translations={startTranslations()} />);

    expect(heading()).toHaveAccessibleName('Kulturer');
  });

  it('a browser that exposes local storage as null leaves the device language in charge', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['sv-SE']);
    vi.stubGlobal('localStorage', null);

    render(<App translations={startTranslations()} />);

    expect(heading()).toHaveAccessibleName('Kulturer');
  });

  it('a pick on a browser that exposes local storage as null still applies for the session', async () => {
    vi.stubGlobal('localStorage', null);
    const user = userEvent.setup();
    render(<App translations={startTranslations()} />);

    await pickFromEnglish(user, 'Svenska');

    expect(heading()).toHaveAccessibleName('Kulturer');
    expect(document.documentElement.lang).toBe('sv');
  });
});

describe('fallback', () => {
  it('a fixture language shows English for a missing and an empty text and its own base form for a missing plural form or variant', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE']);
    const logged = vi.spyOn(console, 'error');
    const files = filesWith(harbour, {
      ui: {
        de: {
          language: { choose: '' },
          amount:
            '{{count, number}} $t(pack:resource.{{resource}}, {"count": {{count}}, "context": "definite" })',
        },
      },
      pack: {
        de: { resource: { materials: 'Geld', materials_one: 'Geldstück' } },
      },
    });

    renderGame(startTranslations(files));

    expect(document.documentElement.lang).toBe('de');
    expect(heading()).toHaveAccessibleName('Cultures');
    expect(
      screen.getByRole('button', { name: 'Choose language' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Geld')).toBeInTheDocument();
    expect(screen.getByText('1 Geldstück')).toBeInTheDocument();
    expect(screen.getByText('2 Geld')).toBeInTheDocument();
    expect(logged).not.toHaveBeenCalled();
  });

  it('a text missing in English is logged in development', () => {
    const logged = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    renderGame(startTranslations(), ['nowhere']);

    expect(logged).toHaveBeenCalledWith(
      'No en text for pack:card.nowhere.name',
    );
    expect(logged).toHaveBeenCalledWith(
      'No en text for pack:card.nowhere.text',
    );
  });
});

describe('renaming a term', () => {
  it('renaming an English term changes its label, an interface sentence and a card text, and the old name shows nowhere', () => {
    const files = filesWith(harbour, {
      pack: {
        en: {
          resource: {
            materials: 'coin',
            materials_one: 'coin',
            materials_other: 'coins',
          },
        },
      },
    });

    renderGame(startTranslations(files));

    expect(screen.getByText('coin')).toBeInTheDocument();
    expect(screen.getByText('1 coin')).toBeInTheDocument();
    expect(screen.getByText('3 coins')).toBeInTheDocument();
    expect(screen.getByText('Gain 2 coins.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/money/);
  });
});

describe('adding a language', () => {
  it('a language added as files appears in the picker under its own name, renders with English in its gaps and sets <html lang>', async () => {
    const user = userEvent.setup();
    const translations = startTranslations(
      filesWith({
        ui: {
          de: {
            amount:
              '{{count, number}} $t(pack:resource.{{resource}}, {"count": {{count}} })',
          },
        },
        pack: { de: { title: 'Kulturen' } },
      }),
    );
    render(<App translations={translations} />);

    await user.click(screen.getByRole('button', { name: 'Choose language' }));
    const items = screen.getAllByRole('menuitemradio');

    expect(translations.languages).toEqual(['de', 'en', 'sv']);
    expect(items.map((item) => item.textContent)).toEqual([
      'Deutsch',
      'English',
      'Svenska',
    ]);
    expect(items.map((item) => item.getAttribute('lang'))).toEqual(
      translations.languages,
    );

    await user.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
    await waitForMenuToClose();

    expect(heading()).toHaveAccessibleName('Kulturen');
    expect(
      screen.getByRole('button', { name: 'Choose language' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('de');
    expect(document.title).toBe('Kulturen');
  });
});
