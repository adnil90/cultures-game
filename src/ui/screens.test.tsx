import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { discoverTranslations } from './i18n/discover';
import { bundledFiles, startTranslations } from './i18n/translations';

const keyShapedToken =
  /[a-z][a-zA-Z0-9]*[.:_][a-z][a-zA-Z0-9]*|\{\{|\}\}|\$t\(/;

function shownTexts(): string[] {
  const texts = [document.title];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    texts.push(node.textContent ?? '');
  }
  for (const element of document.body.querySelectorAll('[aria-label]')) {
    texts.push(element.getAttribute('aria-label') ?? '');
  }
  return texts;
}

describe.each(discoverTranslations(bundledFiles).languages)(
  'the title screen in %s',
  (language) => {
    it('the title screen shows no key-shaped token and no unnamed control in any discovered language', async () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language]);
      const user = userEvent.setup();
      render(<App translations={startTranslations()} />);

      expect(document.documentElement.lang).toBe(language);
      expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName();
      for (const button of screen.getAllByRole('button')) {
        expect(button).toHaveAccessibleName();
      }
      const closedTexts = shownTexts();

      await user.click(screen.getByRole('button', { expanded: false }));

      expect(screen.getByRole('menu')).toHaveAccessibleName();
      for (const item of screen.getAllByRole('menuitemradio')) {
        expect(item).toHaveAccessibleName();
      }
      expect(
        [...closedTexts, ...shownTexts()].filter((text) =>
          keyShapedToken.test(text),
        ),
      ).toEqual([]);
    });
  },
);
