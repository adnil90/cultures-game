import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';
import { startTranslations } from './i18n/translations';

describe('App', () => {
  it('shows the working title "Cultures" as the level-one heading', () => {
    render(<App translations={startTranslations()} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Cultures' }),
    ).toBeInTheDocument();
  });

  it('fills the dynamic viewport height', () => {
    render(<App translations={startTranslations()} />);

    expect(screen.getByRole('main')).toHaveStyle({ minHeight: '100dvh' });
  });
});
