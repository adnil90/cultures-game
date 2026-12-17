import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';

import { startTranslations } from './translations';
import { useGameText, type Amount } from './useGameText';

function Amounts({ amounts }: { readonly amounts: readonly Amount[] }) {
  const text = useGameText();
  return <output>{text.amounts(amounts)}</output>;
}

function renderAmounts(device: string, amounts: readonly Amount[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([device]);
  render(
    <I18nextProvider i18n={startTranslations().i18n}>
      <Amounts amounts={amounts} />
    </I18nextProvider>,
  );
  return screen.getByRole('status').textContent;
}

describe('useGameText', () => {
  it.each([
    { device: 'en', shown: '1,234 money' },
    { device: 'sv', shown: '1\u00a0234 pengar' },
  ])(
    'formats the number of an amount in the $device number format',
    ({ device, shown }) => {
      expect(
        renderAmounts(device, [{ resource: 'materials', count: 1234 }]),
      ).toBe(shown);
    },
  );

  it.each([
    {
      device: 'en',
      shown: '2 money and 3 population',
      amounts: [
        { resource: 'materials', count: 2 },
        { resource: 'population', count: 3 },
      ],
    },
    {
      device: 'en',
      shown: '2 money, 3 population, and 1 trade',
      amounts: [
        { resource: 'materials', count: 2 },
        { resource: 'population', count: 3 },
        { resource: 'goods', count: 1 },
      ],
    },
    {
      device: 'sv',
      shown: '2 pengar, 3 befolkning och 1 handel',
      amounts: [
        { resource: 'materials', count: 2 },
        { resource: 'population', count: 3 },
        { resource: 'goods', count: 1 },
      ],
    },
  ] satisfies { device: string; shown: string; amounts: Amount[] }[])(
    'joins amounts with the $device list conjunction: $shown',
    ({ device, shown, amounts }) => {
      expect(renderAmounts(device, amounts)).toBe(shown);
    },
  );

  it('shows one amount without a conjunction', () => {
    expect(renderAmounts('en', [{ resource: 'progress', count: 4 }])).toBe(
      '4 technology',
    );
  });

  it('shows no amounts as no text', () => {
    expect(renderAmounts('en', [])).toBe('');
  });
});
