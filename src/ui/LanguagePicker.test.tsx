import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { App } from './App';
import { startTranslations } from './i18n/translations';

function menuItems() {
  return screen
    .getAllByRole('menuitemradio')
    .map((item) => [
      item.textContent,
      item.getAttribute('lang'),
      item.getAttribute('aria-checked'),
    ]);
}

describe('LanguagePicker', () => {
  it('the first screen has a language button with the globe icon that lists languages under their own names and applies a pick at once', async () => {
    const user = userEvent.setup();
    render(<App translations={startTranslations()} />);
    const button = screen.getByRole('button', { name: 'Choose language' });

    expect(within(button).getByTestId('LanguageIcon')).toBeInTheDocument();

    await user.click(button);

    expect(
      screen.getByRole('menu', { name: 'Choose language' }),
    ).toBeInTheDocument();
    expect(menuItems()).toEqual([
      ['English', 'en', 'true'],
      ['Svenska', 'sv', 'false'],
    ]);

    await user.click(screen.getByRole('menuitemradio', { name: 'Svenska' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Kulturer', hidden: true }),
    ).toBeInTheDocument();
    expect(localStorage.getItem('cultures.language')).toBe('sv');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Välj språk' }));

    expect(
      screen.getByRole('menu', { name: 'Välj språk' }),
    ).toBeInTheDocument();
    expect(menuItems()).toEqual([
      ['English', 'en', 'false'],
      ['Svenska', 'sv', 'true'],
    ]);
  });

  it('closing the menu without a pick keeps the language and stores nothing', async () => {
    const user = userEvent.setup();
    render(<App translations={startTranslations()} />);

    await user.click(screen.getByRole('button', { name: 'Choose language' }));
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Cultures' }),
    ).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it('marks the button as opening a menu and as expanded while the menu is open', async () => {
    const user = userEvent.setup();
    render(<App translations={startTranslations()} />);
    const button = screen.getByRole('button', { name: 'Choose language' });

    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);

    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute(
      'aria-controls',
      screen.getByRole('menu').id,
    );
  });
});
