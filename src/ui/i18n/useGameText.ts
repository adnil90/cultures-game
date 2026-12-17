import { useTranslation } from 'react-i18next';

import type { CodeName, CodeNameKind } from '../../engine/codeNames';
import { cardNameKey, cardTextKey, termKey, titleKey } from './keys';

export interface Amount {
  readonly resource: CodeName<'resource'>;
  readonly count: number;
}

export interface GameText {
  title(): string;
  term<K extends CodeNameKind>(kind: K, code: CodeName<K>): string;
  amount(amount: Amount): string;
  amounts(amounts: readonly Amount[]): string;
  cardName(card: string): string;
  cardText(card: string): string;
}

export function useGameText(): GameText {
  const { t, i18n } = useTranslation();
  const amount = ({ resource, count }: Amount) =>
    t('ui:amount', { count, resource });
  return {
    title: () => t(titleKey),
    term: (kind, code) => t(termKey(kind, code)),
    amount,
    amounts: (amounts) =>
      new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(
        amounts.map(amount),
      ),
    cardName: (card) => t(cardNameKey(card)),
    cardText: (card) => t(cardTextKey(card)),
  };
}
